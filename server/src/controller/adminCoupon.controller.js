import mongoose from "mongoose";
import Coupon from "../model/Coupon.js";
import Product from "../model/Product.js";
import { invalidateProductCache } from "../service/cacheService.js";
import { HttpError, asyncHandler, escapeRegex, parsePagination } from "../utils/http.js";

const EDITABLE = [
    "code", "description", "type", "value", "minOrderValue", "maxDiscount", "startsAt", "endsAt",
    "usageLimit", "perCustomerLimit", "appliesTo", "categories", "products", "active"
];

const NULLABLE = new Set(["maxDiscount", "startsAt", "endsAt", "usageLimit", "perCustomerLimit"]);

const pickCouponFields = (body = {}) => {
    const data = {};
    for (const field of EDITABLE) {
        if (body[field] === undefined) continue;
        // Empty form inputs mean "no limit"
        data[field] = NULLABLE.has(field) && (body[field] === "" || body[field] === 0) ? null : body[field];
    }
    return data;
};

export const couponState = (coupon, now = new Date()) => {
    if (!coupon.active) return "disabled";
    if (coupon.endsAt && coupon.endsAt < now) return "expired";
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return "used_up";
    if (coupon.startsAt && coupon.startsAt > now) return "scheduled";
    return "active";
};

const stateFilter = (state, now = new Date()) => {
    switch (state) {
        case "disabled":
            return { active: false };
        case "expired":
            return { active: true, endsAt: { $lt: now } };
        case "scheduled":
            return { active: true, startsAt: { $gt: now } };
        case "active":
            return {
                active: true,
                $and: [
                    { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
                    { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
                    { $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] }
                ]
            };
        default:
            return {};
    }
};

// GET /api/admin/coupons
export const listCoupons = asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 20);
    const filter = stateFilter(req.query.state);
    if (req.query.search) filter.code = new RegExp(escapeRegex(req.query.search.trim()), "i");

    const [coupons, total] = await Promise.all([
        Coupon.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Coupon.countDocuments(filter)
    ]);
    const now = new Date();
    res.json({
        success: true,
        data: coupons.map((c) => ({ ...c, state: couponState(c, now) })),
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit))
    });
});

// GET /api/admin/coupons/:id
export const getCoupon = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid coupon id");
    const coupon = await Coupon.findById(req.params.id).populate("products", "name image").lean();
    if (!coupon) throw new HttpError(404, "Coupon not found");
    res.json({ success: true, data: { ...coupon, state: couponState(coupon) } });
});

// POST /api/admin/coupons
export const createCoupon = asyncHandler(async (req, res) => {
    const data = pickCouponFields(req.body);
    if (await Coupon.exists({ code: String(data.code || "").trim().toUpperCase() })) {
        throw new HttpError(409, "A coupon with this code already exists");
    }
    const coupon = await Coupon.create(data);
    res.status(201).json({ success: true, message: "Coupon created", data: coupon });
});

// PUT /api/admin/coupons/:id
export const updateCoupon = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid coupon id");
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) throw new HttpError(404, "Coupon not found");

    const data = pickCouponFields(req.body);
    if (data.code && data.code.toUpperCase() !== coupon.code && (await Coupon.exists({ code: data.code.toUpperCase() }))) {
        throw new HttpError(409, "A coupon with this code already exists");
    }
    coupon.set(data);
    await coupon.save();
    res.json({ success: true, message: "Coupon updated", data: coupon });
});

// DELETE /api/admin/coupons/:id
export const deleteCoupon = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid coupon id");
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) throw new HttpError(404, "Coupon not found");
    res.json({ success: true, message: "Coupon deleted" });
});

// POST /api/admin/products/bulk-discount  { category, discountPercentage }  (0 removes the sale)
export const applyCategoryDiscount = asyncHandler(async (req, res) => {
    const { category } = req.body || {};
    const pct = Number(req.body?.discountPercentage);
    if (!category) throw new HttpError(400, "Choose a category");
    if (!Number.isFinite(pct) || pct < 0 || pct > 90) throw new HttpError(400, "Discount must be between 0 and 90%");

    const products = await Product.find({ category });
    for (const product of products) {
        const base = product.originalPrice || product.price;
        product.originalPrice = base;
        if (pct === 0) {
            product.price = base;
            product.discountPercentage = 0;
        } else {
            product.discountPercentage = pct;
            product.markModified("discountPercentage"); // make the save hook recompute price
        }
        await product.save();
    }

    await invalidateProductCache();
    res.json({
        success: true,
        message: pct === 0 ? `Removed sale prices from ${products.length} products` : `Applied ${pct}% off to ${products.length} products`,
        updated: products.length
    });
});
