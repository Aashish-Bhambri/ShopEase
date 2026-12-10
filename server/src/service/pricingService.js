import Coupon from "../model/Coupon.js";
import Order, { NON_REVENUE_STATUSES } from "../model/Order.js";
import { HttpError, roundMoney } from "../utils/http.js";

/**
 * Checks a coupon against a cart. Throws HttpError(400) with a shopper-friendly message when
 * it cannot be used. `lines` are priced cart lines: { productId, category, lineTotal }.
 */
export const evaluateCoupon = async ({ code, lines, subtotal, email, session }) => {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) throw new HttpError(400, "Enter a coupon code");

    const coupon = await Coupon.findOne({ code: normalized }).session(session || null);
    const now = new Date();

    if (!coupon || !coupon.active) throw new HttpError(400, "This coupon code is not valid");
    if (coupon.startsAt && coupon.startsAt > now) throw new HttpError(400, "This coupon is not active yet");
    if (coupon.endsAt && coupon.endsAt < now) throw new HttpError(400, "This coupon has expired");
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
        throw new HttpError(400, "This coupon has reached its usage limit");
    }
    if (coupon.minOrderValue && subtotal < coupon.minOrderValue) {
        throw new HttpError(400, `Spend at least $${coupon.minOrderValue.toFixed(2)} to use this coupon`);
    }

    if (coupon.perCustomerLimit && email) {
        const used = await Order.countDocuments({
            couponCode: coupon.code,
            "customer.email": String(email).trim().toLowerCase(),
            status: { $nin: NON_REVENUE_STATUSES }
        }).session(session || null);
        if (used >= coupon.perCustomerLimit) {
            throw new HttpError(400, "You have already used this coupon");
        }
    }

    // Work out which part of the cart the coupon applies to
    let eligibleSubtotal = subtotal;
    if (coupon.appliesTo === "categories") {
        const categories = new Set(coupon.categories);
        eligibleSubtotal = lines.filter((l) => categories.has(l.category)).reduce((s, l) => s + l.lineTotal, 0);
    } else if (coupon.appliesTo === "products") {
        const ids = new Set(coupon.products.map(String));
        eligibleSubtotal = lines.filter((l) => ids.has(String(l.productId))).reduce((s, l) => s + l.lineTotal, 0);
    }

    if (coupon.type !== "free_shipping" && eligibleSubtotal <= 0) {
        throw new HttpError(400, "This coupon does not apply to the items in your cart");
    }

    let discount = 0;
    if (coupon.type === "percent") discount = (eligibleSubtotal * coupon.value) / 100;
    if (coupon.type === "fixed") discount = Math.min(coupon.value, eligibleSubtotal);
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);

    return { coupon, discount: roundMoney(discount), freeShipping: coupon.type === "free_shipping" };
};

/** Shipping and tax from store settings. */
export const computeTotals = ({ subtotal, discount = 0, freeShipping = false, shippingMethod, settings }) => {
    const { standardRate, expressRate, freeShippingThreshold } = settings.shipping;
    let shipping = shippingMethod === "express" ? expressRate : standardRate;

    if (freeShipping) {
        shipping = 0;
    } else if (shippingMethod !== "express" && freeShippingThreshold > 0 && subtotal >= freeShippingThreshold) {
        shipping = 0;
    }

    const taxable = Math.max(0, subtotal - discount);
    const tax = roundMoney((taxable * settings.taxRate) / 100);
    const total = roundMoney(taxable + shipping + tax);

    return { subtotal: roundMoney(subtotal), discount: roundMoney(discount), shipping: roundMoney(shipping), tax, total };
};

export const describeCoupon = (coupon) => {
    if (coupon.type === "percent") return `${coupon.value}% off`;
    if (coupon.type === "fixed") return `$${coupon.value.toFixed(2)} off`;
    return "Free shipping";
};
