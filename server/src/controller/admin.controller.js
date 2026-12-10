import jwt from 'jsonwebtoken';
import Admin from '../model/Admin.js';
import { getAccessSecret, getRefreshSecret } from '../config/secrets.js';
import { hashPassword, safeEqual, verifyPassword } from '../service/passwordService.js';
import { HttpError, asyncHandler } from '../utils/http.js';

const MIN_PASSWORD_LENGTH = 8;

const configuredEmail = () => process.env.ADMIN_EMAIL?.trim().toLowerCase();

/**
 * Checks credentials. A stored (hashed) password takes precedence; otherwise the
 * ADMIN_EMAIL / ADMIN_PASSWORD environment values are used.
 */
const checkCredentials = async (email, password) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) return null;

    const admin = await Admin.findOne({ email: normalizedEmail });
    if (admin?.password) {
        return (await verifyPassword(password, admin.password)) ? admin : null;
    }

    const envEmail = configuredEmail();
    const envPassword = process.env.ADMIN_PASSWORD;
    if (!envEmail || !envPassword) return null;
    if (normalizedEmail === envEmail && safeEqual(password, envPassword)) {
        return admin || { email: normalizedEmail, tokenVersion: 0 };
    }
    return null;
};

const issueTokens = (admin) => {
    const payload = { email: admin.email, role: 'admin', tv: admin.tokenVersion || 0 };
    return {
        accessToken: jwt.sign(payload, getAccessSecret(), { expiresIn: '15m' }),
        refreshToken: jwt.sign(payload, getRefreshSecret(), { expiresIn: '7d' })
    };
};

export const login = async (req, res) => {
    const { email, password } = req.body || {};
    const admin = await checkCredentials(email, password?.trim());

    if (!admin) {
        return res.status(401).json({
            success: false,
            message: "Invalid email or password"
        });
    }

    const { accessToken, refreshToken } = issueTokens(admin);
    return res.status(200).json({
        success: true,
        data: accessToken, // backward compatibility
        accessToken,
        refreshToken
    });
};

export const refreshAccessToken = async (req, res) => {
    try {
        const refreshToken = req.body?.refreshToken || req.headers['x-refresh-token'];

        if (!refreshToken) {
            return res.status(401).json({
                success: false,
                code: "NO_REFRESH_TOKEN",
                message: "Refresh token is required"
            });
        }

        const decoded = jwt.verify(refreshToken, getRefreshSecret());
        const admin = await Admin.findOne({ email: decoded.email }).lean();

        // A bumped tokenVersion means "sign out all sessions" was used
        if ((admin?.tokenVersion || 0) !== (decoded.tv || 0)) {
            throw new Error('Session revoked');
        }

        const payload = { email: decoded.email, role: 'admin', tv: decoded.tv || 0 };
        const newAccessToken = jwt.sign(payload, getAccessSecret(), { expiresIn: '15m' });

        return res.status(200).json({
            success: true,
            accessToken: newAccessToken,
            data: newAccessToken
        });
    } catch (error) {
        return res.status(403).json({
            success: false,
            code: "INVALID_REFRESH_TOKEN",
            message: "Refresh token expired or invalid. Please sign in again."
        });
    }
};

export const getAdminProfile = async (req, res) => {
    return res.status(200).json({
        success: true,
        admin: { email: req.admin.email, role: req.admin.role }
    });
};

// PUT /api/admin/account/password  { currentPassword, newPassword }
// Changing the password also signs out every other session.
export const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < MIN_PASSWORD_LENGTH) {
        throw new HttpError(400, `New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }

    const admin = await checkCredentials(req.admin.email, currentPassword);
    if (!admin) throw new HttpError(400, "Current password is incorrect");

    const updated = await Admin.findOneAndUpdate(
        { email: req.admin.email },
        { $set: { password: await hashPassword(newPassword) }, $inc: { tokenVersion: 1 } },
        { returnDocument: "after", upsert: true }
    );

    res.json({ success: true, message: "Password updated. Other sessions have been signed out.", ...issueTokens(updated) });
});

// POST /api/admin/account/logout-all
export const signOutAllSessions = asyncHandler(async (req, res) => {
    await Admin.findOneAndUpdate({ email: req.admin.email }, { $inc: { tokenVersion: 1 } }, { upsert: true });
    res.json({ success: true, message: "All sessions have been signed out" });
});
