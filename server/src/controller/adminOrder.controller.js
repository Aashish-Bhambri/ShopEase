import mongoose from "mongoose";
import Order, { ORDER_STATUSES, STATUS_TRANSITIONS } from "../model/Order.js";
import Product from "../model/Product.js";
import Coupon from "../model/Coupon.js";
import { invalidateProductCache } from "../service/cacheService.js";
import { HttpError, asyncHandler, escapeRegex, parsePagination } from "../utils/http.js";

const SORTS = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    total_desc: { total: -1 },
    total_asc: { total: 1 }
};

const buildOrderFilter = (query) => {
    const filter = {};
    if (query.status && ORDER_STATUSES.includes(query.status)) filter.status = query.status;
    if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
    if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;
    if (query.email) filter["customer.email"] = String(query.email).toLowerCase();

    if (query.from || query.to) {
        filter.createdAt = {};
        if (query.from) filter.createdAt.$gte = new Date(query.from);
        if (query.to) filter.createdAt.$lte = new Date(new Date(query.to).getTime() + 86400000 - 1);
    }

    if (query.search) {
        const rx = new RegExp(escapeRegex(query.search.trim()), "i");
        filter.$or = [
            { orderNumber: rx },
            { "customer.email": rx },
            { "customer.firstName": rx },
            { "customer.lastName": rx }
        ];
    }
    return filter;
};

// GET /api/admin/orders
export const listOrders = asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const filter = buildOrderFilter(req.query);
    const sort = SORTS[req.query.sort] || SORTS.newest;

    // Tab counts ignore the status filter itself so every tab shows its own total
    const { status, ...countFilter } = filter;

    const [orders, total, counts] = await Promise.all([
        Order.find(filter)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .select("orderNumber customer total currency status paymentStatus paymentMethod items.quantity createdAt couponCode")
            .lean(),
        Order.countDocuments(filter),
        Order.aggregate([{ $match: countFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }])
    ]);

    res.json({
        success: true,
        data: orders.map((o) => ({ ...o, itemCount: o.items.reduce((s, i) => s + i.quantity, 0), items: undefined })),
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        counts: Object.fromEntries(counts.map((c) => [c._id, c.count]))
    });
});

// GET /api/admin/orders/:id   (accepts a Mongo id or an order number like SE-100245)
export const getOrder = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const filter = mongoose.isValidObjectId(id) ? { _id: id } : { orderNumber: id.toUpperCase() };
    const order = await Order.findOne(filter).lean();
    if (!order) throw new HttpError(404, "Order not found");

    res.json({ success: true, data: order, allowedTransitions: STATUS_TRANSITIONS[order.status] || [] });
});

// PATCH /api/admin/orders/:id/status   { status, note?, restock? }
export const updateOrderStatus = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, note, restock = true } = req.body || {};
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid order id");
    if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, "Unknown status");

    const session = await mongoose.startSession();
    let order;
    let stockChanged = false;
    try {
        await session.withTransaction(async () => {
            order = await Order.findById(id).session(session);
            if (!order) throw new HttpError(404, "Order not found");

            const allowed = STATUS_TRANSITIONS[order.status] || [];
            if (!allowed.includes(status)) {
                throw new HttpError(400, `An order that is ${order.status} cannot be marked ${status}`);
            }

            const closing = status === "cancelled" || status === "refunded";

            if (closing && restock && !order.stockRestored) {
                for (const item of order.items) {
                    await Product.updateOne(
                        { _id: item.product },
                        { $inc: { stock: item.quantity }, $set: { inStock: true } },
                        { session }
                    );
                }
                order.stockRestored = true;
                stockChanged = true;
            }

            if (closing && order.couponCode) {
                await Coupon.updateOne(
                    { code: order.couponCode, usedCount: { $gt: 0 } },
                    { $inc: { usedCount: -1 } },
                    { session }
                );
            }

            if (status === "delivered" && order.paymentMethod === "cod") order.paymentStatus = "paid";
            if (closing && order.paymentStatus === "paid") order.paymentStatus = "refunded";

            order.status = status;
            order.statusHistory.push({ status, note: note?.trim() || undefined });
            await order.save({ session });
        });
    } finally {
        await session.endSession();
    }

    if (stockChanged) await invalidateProductCache();

    res.json({
        success: true,
        message: `Order marked ${status}`,
        data: order.toObject(),
        allowedTransitions: STATUS_TRANSITIONS[order.status] || []
    });
});

// PATCH /api/admin/orders/:id/notes   { notes }
export const updateOrderNotes = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid order id");
    const order = await Order.findByIdAndUpdate(
        id,
        { $set: { notes: String(req.body?.notes ?? "").slice(0, 2000) } },
        { returnDocument: "after" }
    ).lean();
    if (!order) throw new HttpError(404, "Order not found");
    res.json({ success: true, data: order });
});
