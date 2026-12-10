import mongoose from "mongoose";

// A single document holding store-wide configuration. Every field here is safe to expose
// publicly (the storefront reads it for shipping/tax and the announcement bar).
const settingsSchema = new mongoose.Schema(
    {
        _id: { type: String, default: "store" },
        store: {
            name: { type: String, default: "ShopEase", trim: true },
            logoUrl: { type: String, default: "", trim: true },
            email: { type: String, default: "support@shopease.com", trim: true },
            phone: { type: String, default: "", trim: true },
            address: { type: String, default: "", trim: true },
            currency: { type: String, default: "USD", uppercase: true, trim: true }
        },
        shipping: {
            standardRate: { type: Number, default: 0, min: 0 },
            expressRate: { type: Number, default: 15, min: 0 },
            freeShippingThreshold: { type: Number, default: 0, min: 0 } // 0 = disabled
        },
        taxRate: { type: Number, default: 8, min: 0, max: 50 }, // percent
        announcement: {
            enabled: { type: Boolean, default: false },
            text: { type: String, default: "", trim: true, maxlength: 160 },
            link: { type: String, default: "", trim: true }
        }
    },
    { timestamps: true }
);

export default mongoose.models.Settings || mongoose.model("Settings", settingsSchema);
