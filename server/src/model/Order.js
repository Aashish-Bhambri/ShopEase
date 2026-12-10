import mongoose from "mongoose";

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"];
export const PAYMENT_METHODS = ["card", "applepay", "cod"];
export const PAYMENT_STATUSES = ["pending", "paid", "refunded"];

// Which status may follow which. Anything not listed is rejected.
export const STATUS_TRANSITIONS = {
    pending: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: ["refunded"],
    cancelled: [],
    refunded: []
};

// Orders in these states do not count towards revenue.
export const NON_REVENUE_STATUSES = ["cancelled", "refunded"];

const orderItemSchema = new mongoose.Schema(
    {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        slug: String,
        image: String,
        category: String,
        brand: String,
        price: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1 },
        lineTotal: { type: Number, required: true, min: 0 }
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderNumber: { type: String, required: true, unique: true, index: true },
        customer: {
            firstName: { type: String, required: true, trim: true },
            lastName: { type: String, required: true, trim: true },
            email: { type: String, required: true, trim: true, lowercase: true, index: true },
            phone: { type: String, trim: true }
        },
        shippingAddress: {
            address: { type: String, required: true, trim: true },
            city: { type: String, required: true, trim: true },
            state: { type: String, trim: true },
            zip: { type: String, trim: true },
            country: { type: String, trim: true, default: "United States" }
        },
        items: {
            type: [orderItemSchema],
            validate: [(items) => items.length > 0, "An order needs at least one item"]
        },
        shippingMethod: { type: String, enum: ["standard", "express"], default: "standard" },
        subtotal: { type: Number, required: true, min: 0 },
        discount: { type: Number, default: 0, min: 0 },
        shipping: { type: Number, default: 0, min: 0 },
        tax: { type: Number, default: 0, min: 0 },
        total: { type: Number, required: true, min: 0 },
        currency: { type: String, default: "USD" },
        couponCode: { type: String, uppercase: true, trim: true, default: null },
        paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
        paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
        status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
        statusHistory: [
            {
                _id: false,
                status: { type: String, enum: ORDER_STATUSES },
                note: String,
                at: { type: Date, default: Date.now }
            }
        ],
        stockRestored: { type: Boolean, default: false },
        notes: { type: String, trim: true }
    },
    { timestamps: true }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.Order || mongoose.model("Order", orderSchema);
