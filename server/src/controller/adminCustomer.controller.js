import Order, { NON_REVENUE_STATUSES } from "../model/Order.js";
import { HttpError, asyncHandler, escapeRegex, parsePagination } from "../utils/http.js";

// Customers are derived from orders (checkout is guest-only), grouped by email.
const VIP_SPEND = 1000;
const VIP_ORDERS = 5;

const segmentExpression = {
    $switch: {
        branches: [
            {
                case: { $or: [{ $gte: ["$totalSpent", VIP_SPEND] }, { $gte: ["$orderCount", VIP_ORDERS] }] },
                then: "vip"
            },
            { case: { $gte: ["$orderCount", 2] }, then: "repeat" }
        ],
        default: "new"
    }
};

const customerGroupStages = [
    { $sort: { createdAt: 1 } },
    {
        $group: {
            _id: "$customer.email",
            firstName: { $last: "$customer.firstName" },
            lastName: { $last: "$customer.lastName" },
            phone: { $last: "$customer.phone" },
            city: { $last: "$shippingAddress.city" },
            country: { $last: "$shippingAddress.country" },
            orderCount: { $sum: 1 },
            totalSpent: {
                $sum: { $cond: [{ $in: ["$status", NON_REVENUE_STATUSES] }, 0, "$total"] }
            },
            firstOrderAt: { $first: "$createdAt" },
            lastOrderAt: { $last: "$createdAt" }
        }
    },
    { $addFields: { email: "$_id", totalSpent: { $round: ["$totalSpent", 2] }, segment: segmentExpression } }
];

const SORTS = {
    recent: { lastOrderAt: -1 },
    spent: { totalSpent: -1 },
    orders: { orderCount: -1 },
    name: { firstName: 1, lastName: 1 }
};

// GET /api/admin/customers?search=&segment=&sort=&page=&limit=
export const listCustomers = asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const match = {};
    if (req.query.search) {
        const rx = new RegExp(escapeRegex(req.query.search.trim()), "i");
        match.$or = [{ email: rx }, { firstName: rx }, { lastName: rx }];
    }

    const segmentMatch = req.query.segment ? [{ $match: { segment: req.query.segment } }] : [];
    const [result] = await Order.aggregate([
        ...customerGroupStages,
        { $match: match },
        {
            $facet: {
                segments: [{ $group: { _id: "$segment", count: { $sum: 1 } } }],
                total: [...segmentMatch, { $count: "n" }],
                data: [...segmentMatch, { $sort: SORTS[req.query.sort] || SORTS.recent }, { $skip: skip }, { $limit: limit }]
            }
        }
    ]);

    const total = result.total[0]?.n || 0;
    res.json({
        success: true,
        data: result.data,
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        segments: Object.fromEntries(result.segments.map((s) => [s._id, s.count]))
    });
});

// GET /api/admin/customers/:email
export const getCustomer = asyncHandler(async (req, res) => {
    const email = decodeURIComponent(req.params.email).trim().toLowerCase();
    const [summary] = await Order.aggregate([{ $match: { "customer.email": email } }, ...customerGroupStages]);
    if (!summary) throw new HttpError(404, "Customer not found");

    const orders = await Order.find({ "customer.email": email })
        .sort({ createdAt: -1 })
        .select("orderNumber total status paymentStatus createdAt items.quantity items.name")
        .lean();

    const counted = orders.filter((o) => !NON_REVENUE_STATUSES.includes(o.status));
    const topCategories = await Order.aggregate([
        { $match: { "customer.email": email, status: { $nin: NON_REVENUE_STATUSES } } },
        { $unwind: "$items" },
        { $group: { _id: "$items.category", units: { $sum: "$items.quantity" }, revenue: { $sum: "$items.lineTotal" } } },
        { $sort: { revenue: -1 } },
        { $limit: 5 }
    ]);

    res.json({
        success: true,
        data: {
            ...summary,
            averageOrderValue: counted.length ? Math.round((summary.totalSpent / counted.length) * 100) / 100 : 0,
            orders: orders.map((o) => ({ ...o, itemCount: o.items.reduce((s, i) => s + i.quantity, 0) })),
            topCategories
        }
    });
});
