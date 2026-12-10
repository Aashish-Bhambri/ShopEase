import mongoose from "mongoose";

// An Admin document is created the first time the admin changes their password in
// Settings. Until then, login uses ADMIN_EMAIL / ADMIN_PASSWORD from the environment.
const AdminSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    // scrypt hash, see service/passwordService.js
    password: {
        type: String
    },
    // Bumped to invalidate every refresh token ("sign out all sessions")
    tokenVersion: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

export default mongoose.models.Admin || mongoose.model("Admin", AdminSchema);
