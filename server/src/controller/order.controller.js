import mongoose from "mongoose";
import Product from "../model/Product.js";
import Coupon from "../model/Coupon.js";
import Order, { PAYMENT_METHODS } from "../model/Order.js";
import { nextSequence } from "../model/Counter.js";
import { getSettings } from "../service/settingsService.js";
import { computeTotals, describeCoupon, evaluateCoupon } from "../service/pricingService.js";
import { invalidateProductCache } from "../service/cacheService.js";
import { HttpError, asyncHandler, roundMoney } from "../utils/http.js";

const MAX_LINE_QTY = 20;

/** Prices cart items from the database; the client's prices are never trusted. */
const priceCart = async (rawItems, session) => {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        throw new HttpError(400, "Your cart is empty");
    }

    // Merge duplicate lines and validate input
    const quantities = new Map();
    for (const item of rawItems) {
        const id = String(item?.productId ?? item?._id ?? "");
        const qty = Number.parseInt(item?.quantity, 10);
        if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Cart contains an invalid product");
        if (!Number.isInteger(qty) || qty < 1) throw new HttpError(400, "Quantities must be at least 1");
        quantities.set(id, (quantities.get(id) || 0) + qty);
    }

    const products = await Product.find({ _id: { $in: [...quantities.keys()] } }).session(session || null);
    const byId = new Map(products.map((p) => [String(p._id), p]));

    const lines = [...quantities.entries()].map(([id, quantity]) => {
        const product = byId.get(id);
        if (!product) throw new HttpError(409, "A product in your cart is no longer available. Please remove it and try again.");
        if (quantity > MAX_LINE_QTY) throw new HttpError(400, `You can order at most ${MAX_LINE_QTY} of ${product.name}`);
        if (product.stock < quantity) {
            throw new HttpError(
                409,
                product.stock > 0
                    ? `Only ${product.stock} of ${product.name} left in stock`
                    : `${product.name} is out of stock`
            );
        }
        return {
            product: product._id,
            productId: product._id,
            name: product.name,
            slug: product.slug,
            image: product.image,
            category: product.category,
            brand: product.brand,
            price: product.price,
            quantity,
            lineTotal: roundMoney(product.price * quantity)
        };
    });

    const subtotal = roundMoney(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    return { lines, subtotal, currency: products[0]?.currency || "USD" };
};

const buildQuote = async ({ items, couponCode, shippingMethod, email }, session) => {
    const { lines, subtotal, currency } = await priceCart(items, session);
    const settings = await getSettings(session);

    let couponResult = null;
    if (couponCode) {
        couponResult = await evaluateCoupon({ code: couponCode, lines, subtotal, email, session });
    }

    const totals = computeTotals({
        subtotal,
        discount: couponResult?.discount || 0,
        freeShipping: couponResult?.freeShipping || false,
        shippingMethod,
        settings
    });

    return { lines, totals, currency, settings, couponResult };
};

// POST /api/orders/quote  -> totals for the current cart (used by checkout to display prices)
export const quoteOrder = asyncHandler(async (req, res) => {
    const { items, couponCode, shippingMethod = "standard", email } = req.body || {};
    const { lines, totals, currency, settings, couponResult } = await buildQuote({
        items,
        couponCode,
        shippingMethod,
        email
    });

    res.json({
        success: true,
        currency,
        items: lines.map(({ product, ...line }) => line),
        totals,
        taxRate: settings.taxRate,
        shippingRates: settings.shipping,
        coupon: couponResult
            ? { code: couponResult.coupon.code, label: describeCoupon(couponResult.coupon), type: couponResult.coupon.type }
            : null
    });
});

// POST /api/orders  -> place an order
export const createOrder = asyncHandler(async (req, res) => {
    const { customer = {}, shippingAddress = {}, items, shippingMethod = "standard", paymentMethod, couponCode, notes } =
        req.body || {};

    if (!PAYMENT_METHODS.includes(paymentMethod)) throw new HttpError(400, "Choose a payment method");
    if (!["standard", "express"].includes(shippingMethod)) throw new HttpError(400, "Choose a delivery method");
    for (const field of ["firstName", "lastName", "email"]) {
        if (!String(customer[field] || "").trim()) throw new HttpError(400, "Name and email are required");
    }
    for (const field of ["address", "city"]) {
        if (!String(shippingAddress[field] || "").trim()) throw new HttpError(400, "A shipping address is required");
    }

    const session = await mongoose.startSession();
    let order;
    try {
        await session.withTransaction(async () => {
            const { lines, totals, currency, couponResult } = await buildQuote(
                { items, couponCode, shippingMethod, email: customer.email },
                session
            );

            // Reserve stock atomically; fails if someone else bought the last units meanwhile
            for (const line of lines) {
                const result = await Product.updateOne(
                    { _id: line.product, stock: { $gte: line.quantity } },
                    { $inc: { stock: -line.quantity } },
                    { session }
                );
                if (result.modifiedCount !== 1) {
                    throw new HttpError(409, `${line.name} just sold out. Please update your cart.`);
                }
            }
            await Product.updateMany(
                { _id: { $in: lines.map((l) => l.product) }, stock: { $lte: 0 } },
                { $set: { inStock: false } },
                { session }
            );

            if (couponResult) {
                const claimed = await Coupon.updateOne(
                    {
                        _id: couponResult.coupon._id,
                        $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }]
                    },
                    { $inc: { usedCount: 1 } },
                    { session }
                );
                if (claimed.modifiedCount !== 1) throw new HttpError(400, "This coupon has reached its usage limit");
            }

            const seq = await nextSequence("orderNumber", session);
            const paid = paymentMethod !== "cod";

            [order] = await Order.create(
                [
                    {
                        orderNumber: `SE-${seq}`,
                        customer: {
                            firstName: customer.firstName,
                            lastName: customer.lastName,
                            email: customer.email,
                            phone: customer.phone
                        },
                        shippingAddress: {
                            address: shippingAddress.address,
                            city: shippingAddress.city,
                            state: shippingAddress.state,
                            zip: shippingAddress.zip,
                            country: shippingAddress.country
                        },
                        items: lines.map(({ productId, ...line }) => line),
                        shippingMethod,
                        ...totals,
                        currency,
                        couponCode: couponResult?.coupon.code || null,
                        paymentMethod,
                        paymentStatus: paid ? "paid" : "pending",
                        status: "pending",
                        statusHistory: [{ status: "pending", note: "Order placed" }],
                        notes
                    }
                ],
                { session }
            );
        });
    } finally {
        await session.endSession();
    }

    await invalidateProductCache();

    res.status(201).json({
        success: true,
        order: {
            orderNumber: order.orderNumber,
            total: order.total,
            currency: order.currency,
            status: order.status,
            email: order.customer.email,
            createdAt: order.createdAt
        }
    });
});
