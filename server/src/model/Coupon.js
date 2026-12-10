import mongoose from "mongoose";

export const COUPON_TYPES = ["percent", "fixed", "free_shipping"];

const couponSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: [true, "Coupon code is required"],
            unique: true,
            uppercase: true,
            trim: true,
            match: [/^[A-Z0-9_-]{3,30}$/, "Code must be 3-30 letters, numbers, dashes or underscores"]
        },
        description: { type: String, trim: true },
        type: { type: String, enum: COUPON_TYPES, required: true },
        // Percent (1-100) for "percent", currency amount for "fixed", ignored for "free_shipping"
        value: { type: Number, default: 0, min: 0 },
        minOrderValue: { type: Number, default: 0, min: 0 },
        maxDiscount: { type: Number, default: null, min: 0 },
        startsAt: { type: Date, default: null },
        endsAt: { type: Date, default: null },
        usageLimit: { type: Number, default: null, min: 1 },
        perCustomerLimit: { type: Number, default: null, min: 1 },
        usedCount: { type: Number, default: 0, min: 0 },
        appliesTo: { type: String, enum: ["all", "categories", "products"], default: "all" },
        categories: { type: [String], default: [] },
        products: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
        active: { type: Boolean, default: true }
    },
    { timestamps: true }
);

couponSchema.pre("validate", function () {
    if (this.type === "percent" && (this.value <= 0 || this.value > 100)) {
        this.invalidate("value", "Percent discounts must be between 1 and 100");
    }
    if (this.type === "fixed" && this.value <= 0) {
        this.invalidate("value", "Fixed discounts need an amount above 0");
    }
    if (this.startsAt && this.endsAt && this.endsAt < this.startsAt) {
        this.invalidate("endsAt", "End date must be after the start date");
    }
});

export default mongoose.models.Coupon || mongoose.model("Coupon", couponSchema);
