import { getSettings, invalidateSettingsCache } from "../service/settingsService.js";
import { HttpError, asyncHandler } from "../utils/http.js";

const serialize = (settings) => {
    const { store, shipping, taxRate, announcement, updatedAt } = settings.toObject();
    return { store, shipping, taxRate, announcement, updatedAt };
};

// GET /api/settings (public) and GET /api/admin/settings
export const getStoreSettings = asyncHandler(async (req, res) => {
    res.json({ success: true, data: serialize(await getSettings()) });
});

const SECTIONS = {
    store: ["name", "logoUrl", "email", "phone", "address", "currency"],
    shipping: ["standardRate", "expressRate", "freeShippingThreshold"],
    announcement: ["enabled", "text", "link"]
};

// PUT /api/admin/settings   (partial updates: { store: {...}, shipping: {...}, taxRate, announcement: {...} })
export const updateStoreSettings = asyncHandler(async (req, res) => {
    const body = req.body || {};
    const settings = await getSettings();

    for (const [section, fields] of Object.entries(SECTIONS)) {
        if (!body[section]) continue;
        for (const field of fields) {
            if (body[section][field] !== undefined) settings.set(`${section}.${field}`, body[section][field]);
        }
    }
    if (body.taxRate !== undefined) settings.taxRate = body.taxRate;

    const currency = settings.store.currency;
    try {
        new Intl.NumberFormat("en-US", { style: "currency", currency });
    } catch {
        throw new HttpError(400, `${currency} is not a valid currency code`);
    }

    await settings.save();
    await invalidateSettingsCache();
    res.json({ success: true, message: "Settings saved", data: serialize(settings) });
});
