import Order, { NON_REVENUE_STATUSES } from "../model/Order.js";
import Product from "../model/Product.js";
import { asyncHandler, resolveDateRange, roundMoney } from "../utils/http.js";

const LOW_STOCK = 5;
const revenueMatch = (from, to) => ({ createdAt: { $gte: from, $lte: to }, status: { $nin: NON_REVENUE_STATUSES } });

const safeTimezone = (tz) => {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return tz;
    } catch {
        return "UTC";
    }
};

// ---- time buckets -------------------------------------------------------------------------

const dayKey = (date, timezone) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

const bucketKey = (dayString, interval) => {
    if (interval === "month") return dayString.slice(0, 7);
    if (interval === "week") {
        const d = new Date(`${dayString}T00:00:00Z`);
        const offset = (d.getUTCDay() + 6) % 7; // days since Monday
        d.setUTCDate(d.getUTCDate() - offset);
        return d.toISOString().slice(0, 10);
    }
    return dayString;
};

const allBucketKeys = (from, to, interval, timezone) => {
    const keys = new Set();
    for (let t = from.getTime(); t <= to.getTime(); t += 3600000 * 6) {
        keys.add(bucketKey(dayKey(new Date(t), timezone), interval));
    }
    keys.add(bucketKey(dayKey(to, timezone), interval));
    return [...keys].sort();
};

const bucketExpression = (interval, timezone) => {
    if (interval === "month") return { $dateToString: { date: "$createdAt", format: "%Y-%m", timezone } };
    if (interval === "week") {
        return {
            $dateToString: {
                date: { $dateTrunc: { date: "$createdAt", unit: "week", timezone, startOfWeek: "monday" } },
                format: "%Y-%m-%d",
                timezone
            }
        };
    }
    return { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone } };
};

const salesSeries = async (from, to, interval, timezone) => {
    const rows = await Order.aggregate([
        { $match: revenueMatch(from, to) },
        {
            $group: {
                _id: bucketExpression(interval, timezone),
                revenue: { $sum: "$total" },
                orders: { $sum: 1 },
                units: { $sum: { $sum: "$items.quantity" } }
            }
        }
    ]);
    const byKey = new Map(rows.map((r) => [r._id, r]));
    return allBucketKeys(from, to, interval, timezone).map((key) => {
        const row = byKey.get(key);
        return {
            date: key,
            revenue: roundMoney(row?.revenue || 0),
            orders: row?.orders || 0,
            units: row?.units || 0,
            aov: row?.orders ? roundMoney(row.revenue / row.orders) : 0
        };
    });
};

// ---- KPI helpers --------------------------------------------------------------------------

const periodTotals = async (from, to) => {
    const [row] = await Order.aggregate([
        { $match: revenueMatch(from, to) },
        {
            $group: {
                _id: null,
                revenue: { $sum: "$total" },
                orders: { $sum: 1 },
                units: { $sum: { $sum: "$items.quantity" } },
                discounts: { $sum: "$discount" }
            }
        }
    ]);
    const revenue = roundMoney(row?.revenue || 0);
    const orders = row?.orders || 0;
    return { revenue, orders, units: row?.units || 0, discounts: roundMoney(row?.discounts || 0), aov: orders ? roundMoney(revenue / orders) : 0 };
};

// Customers whose first-ever order falls inside the window, and repeat buyers in the window.
const customerMix = async (from, to) => {
    const [row] = await Order.aggregate([
        { $match: { status: { $nin: NON_REVENUE_STATUSES }, createdAt: { $lte: to } } },
        {
            $group: {
                _id: "$customer.email",
                firstOrderAt: { $min: "$createdAt" },
                inWindow: { $sum: { $cond: [{ $gte: ["$createdAt", from] }, 1, 0] } }
            }
        },
        { $match: { inWindow: { $gt: 0 } } },
        {
            $group: {
                _id: null,
                newCustomers: { $sum: { $cond: [{ $gte: ["$firstOrderAt", from] }, 1, 0] } },
                returningCustomers: { $sum: { $cond: [{ $lt: ["$firstOrderAt", from] }, 1, 0] } }
            }
        }
    ]);
    return { newCustomers: row?.newCustomers || 0, returningCustomers: row?.returningCustomers || 0 };
};

const changePct = (current, previous) => {
    if (!previous) return current ? null : 0; // null = "new" (no baseline)
    return Math.round(((current - previous) / previous) * 1000) / 10;
};

const productSales = (from, to, sortDir, limit) =>
    Order.aggregate([
        { $match: revenueMatch(from, to) },
        { $unwind: "$items" },
        {
            $group: {
                _id: "$items.product",
                name: { $last: "$items.name" },
                image: { $last: "$items.image" },
                category: { $last: "$items.category" },
                units: { $sum: "$items.quantity" },
                revenue: { $sum: "$items.lineTotal" }
            }
        },
        { $sort: { revenue: sortDir } },
        { $limit: limit }
    ]);

// GET /api/admin/dashboard/summary?range=30d&tz=Asia/Kolkata
export const getDashboardSummary = asyncHandler(async (req, res) => {
    const timezone = safeTimezone(req.query.tz || "UTC");
    const { from, to, prevFrom, prevTo } = resolveDateRange(req.query, 30);

    const [current, previous, mix, prevMix, series, recentOrders, lowStock, topProducts, actionCounts, productCounts] =
        await Promise.all([
            periodTotals(from, to),
            periodTotals(prevFrom, prevTo),
            customerMix(from, to),
            customerMix(prevFrom, prevTo),
            salesSeries(from, to, "day", timezone),
            Order.find()
                .sort({ createdAt: -1 })
                .limit(6)
                .select("orderNumber customer.firstName customer.lastName customer.email total status createdAt")
                .lean(),
            Product.find({ stock: { $lte: LOW_STOCK } })
                .sort({ stock: 1 })
                .limit(8)
                .select("name image stock slug category")
                .lean(),
            productSales(from, to, -1, 5),
            Order.aggregate([
                { $match: { status: { $in: ["pending", "processing"] } } },
                { $group: { _id: "$status", count: { $sum: 1 } } }
            ]),
            Promise.all([
                Product.countDocuments(),
                Product.countDocuments({ stock: { $lte: 0 } }),
                Product.countDocuments({ stock: { $gt: 0, $lte: LOW_STOCK } })
            ])
        ]);

    res.json({
        success: true,
        range: { from, to },
        kpis: {
            revenue: { value: current.revenue, change: changePct(current.revenue, previous.revenue) },
            orders: { value: current.orders, change: changePct(current.orders, previous.orders) },
            aov: { value: current.aov, change: changePct(current.aov, previous.aov) },
            newCustomers: { value: mix.newCustomers, change: changePct(mix.newCustomers, prevMix.newCustomers) }
        },
        series,
        recentOrders,
        lowStock,
        topProducts,
        toFulfil: Object.fromEntries(actionCounts.map((r) => [r._id, r.count])),
        inventory: { total: productCounts[0], outOfStock: productCounts[1], lowStock: productCounts[2] }
    });
});

// GET /api/admin/analytics?from=&to=|range=&interval=day|week|month&tz=
export const getAnalytics = asyncHandler(async (req, res) => {
    const timezone = safeTimezone(req.query.tz || "UTC");
    const interval = ["day", "week", "month"].includes(req.query.interval) ? req.query.interval : "day";
    const { from, to, prevFrom, prevTo } = resolveDateRange(req.query, 30);

    const [current, previous, mix, prevMix, series, previousSeries, byCategory, topProducts, soldIds, catalog, payments, coupons, statuses] =
        await Promise.all([
            periodTotals(from, to),
            periodTotals(prevFrom, prevTo),
            customerMix(from, to),
            customerMix(prevFrom, prevTo),
            salesSeries(from, to, interval, timezone),
            salesSeries(prevFrom, prevTo, interval, timezone),
            Order.aggregate([
                { $match: revenueMatch(from, to) },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: "$items.category",
                        revenue: { $sum: "$items.lineTotal" },
                        units: { $sum: "$items.quantity" },
                        orders: { $addToSet: "$_id" }
                    }
                },
                { $project: { category: "$_id", revenue: { $round: ["$revenue", 2] }, units: 1, orders: { $size: "$orders" } } },
                { $sort: { revenue: -1 } }
            ]),
            productSales(from, to, -1, 10),
            productSales(from, to, 1, 500),
            Product.find().select("name image category stock").lean(),
            Order.aggregate([
                { $match: revenueMatch(from, to) },
                { $group: { _id: "$paymentMethod", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
                { $project: { method: "$_id", orders: 1, revenue: { $round: ["$revenue", 2] } } }
            ]),
            Order.aggregate([
                { $match: { ...revenueMatch(from, to), couponCode: { $ne: null } } },
                {
                    $group: {
                        _id: "$couponCode",
                        uses: { $sum: 1 },
                        discount: { $sum: "$discount" },
                        revenue: { $sum: "$total" }
                    }
                },
                { $project: { code: "$_id", uses: 1, discount: { $round: ["$discount", 2] }, revenue: { $round: ["$revenue", 2] } } },
                { $sort: { uses: -1 } }
            ]),
            Order.aggregate([
                { $match: { createdAt: { $gte: from, $lte: to } } },
                { $group: { _id: "$status", count: { $sum: 1 } } }
            ])
        ]);

    // Slowest movers: include products with zero sales in the window
    const soldMap = new Map(soldIds.map((p) => [String(p._id), p]));
    const bottomProducts = catalog
        .map((p) => {
            const sold = soldMap.get(String(p._id));
            return {
                _id: p._id,
                name: p.name,
                image: p.image,
                category: p.category,
                stock: p.stock,
                units: sold?.units || 0,
                revenue: roundMoney(sold?.revenue || 0)
            };
        })
        .sort((a, b) => a.units - b.units || a.revenue - b.revenue)
        .slice(0, 10);

    res.json({
        success: true,
        range: { from, to, prevFrom, prevTo, interval, timezone },
        kpis: {
            revenue: { value: current.revenue, previous: previous.revenue, change: changePct(current.revenue, previous.revenue) },
            orders: { value: current.orders, previous: previous.orders, change: changePct(current.orders, previous.orders) },
            aov: { value: current.aov, previous: previous.aov, change: changePct(current.aov, previous.aov) },
            units: { value: current.units, previous: previous.units, change: changePct(current.units, previous.units) },
            discounts: { value: current.discounts, previous: previous.discounts, change: changePct(current.discounts, previous.discounts) },
            newCustomers: { value: mix.newCustomers, previous: prevMix.newCustomers, change: changePct(mix.newCustomers, prevMix.newCustomers) },
            returningCustomers: {
                value: mix.returningCustomers,
                previous: prevMix.returningCustomers,
                change: changePct(mix.returningCustomers, prevMix.returningCustomers)
            }
        },
        series,
        previousSeries,
        byCategory,
        topProducts: topProducts.map((p) => ({ ...p, revenue: roundMoney(p.revenue) })),
        bottomProducts,
        payments,
        coupons,
        statuses: Object.fromEntries(statuses.map((s) => [s._id, s.count]))
    });
});
