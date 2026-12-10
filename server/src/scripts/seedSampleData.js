// Seeds sample orders, coupons and newsletter subscribers so the admin Dashboard and
// Analysis pages have data to show.
//
//   node src/scripts/seedSampleData.js          add sample data (replaces earlier sample data)
//   node src/scripts/seedSampleData.js --clear  remove sample data only
//
// Sample customers use @example.com addresses; only those orders/subscribers are touched.
// Product stock is not changed (these are historical orders).
import mongoose from "mongoose";
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Product from "../model/Product.js";
import Order, { NON_REVENUE_STATUSES } from "../model/Order.js";
import Coupon from "../model/Coupon.js";
import Subscriber from "../model/Subscriber.js";
import { nextSequence } from "../model/Counter.js";
import { getSettings } from "../service/settingsService.js";
import { computeTotals } from "../service/pricingService.js";
import { roundMoney } from "../utils/http.js";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(scriptDirectory, "../../.env"), quiet: true });

const SAMPLE_EMAIL = /@example\.com$/;
const SAMPLE_COUPONS = [
    { code: "WELCOME10", description: "Sample: 10% off first orders", type: "percent", value: 10, maxDiscount: 50 },
    { code: "SAVE20", description: "Sample: $20 off orders over $150", type: "fixed", value: 20, minOrderValue: 150 },
    { code: "FREESHIP", description: "Sample: free express shipping", type: "free_shipping", value: 0 }
];

// Deterministic pseudo-random numbers so reruns produce the same shape of data
let seed = 42;
const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];

const FIRST = ["Ava", "Liam", "Maya", "Noah", "Zara", "Ethan", "Priya", "Lucas", "Sofia", "Omar", "Chloe", "Arjun", "Emma", "Kai", "Leah", "Mateo", "Nina", "Ravi", "Isla", "Theo"];
const LAST = ["Patel", "Smith", "Garcia", "Chen", "Khan", "Brown", "Singh", "Lopez", "Kim", "Nguyen", "Davis", "Shah", "Wilson", "Martin", "Ali"];
const CITIES = [
    ["Austin", "TX"], ["Seattle", "WA"], ["Denver", "CO"], ["Chicago", "IL"], ["Boston", "MA"],
    ["Portland", "OR"], ["Miami", "FL"], ["Atlanta", "GA"], ["San Diego", "CA"], ["Brooklyn", "NY"]
];

const statusFor = (ageDays) => {
    const r = rand();
    if (ageDays < 2) return r < 0.6 ? "pending" : "processing";
    if (ageDays < 5) return r < 0.25 ? "processing" : r < 0.85 ? "shipped" : "delivered";
    if (r < 0.06) return "cancelled";
    if (r < 0.09) return "refunded";
    return "delivered";
};

const history = (status, placedAt) => {
    const path = {
        pending: ["pending"],
        processing: ["pending", "processing"],
        shipped: ["pending", "processing", "shipped"],
        delivered: ["pending", "processing", "shipped", "delivered"],
        cancelled: ["pending", "cancelled"],
        refunded: ["pending", "processing", "shipped", "delivered", "refunded"]
    }[status];
    return path.map((s, i) => ({ status: s, note: i === 0 ? "Order placed" : undefined, at: new Date(placedAt.getTime() + i * 26 * 3600000) }));
};

const clearSampleData = async () => {
    const [orders, subs] = await Promise.all([
        Order.deleteMany({ "customer.email": SAMPLE_EMAIL }),
        Subscriber.deleteMany({ email: SAMPLE_EMAIL })
    ]);
    const coupons = await Coupon.deleteMany({ code: { $in: SAMPLE_COUPONS.map((c) => c.code) }, description: /^Sample:/ });
    console.log(`Removed ${orders.deletedCount} sample orders, ${coupons.deletedCount} sample coupons, ${subs.deletedCount} sample subscribers`);
};

const run = async () => {
    const mongoUri = process.env.MONGO_URI?.trim();
    if (!mongoUri) throw new Error("MONGO_URI is not set. Add it to server/.env first.");
    await mongoose.connect(mongoUri);

    await clearSampleData();
    if (process.argv.includes("--clear")) return;

    const products = await Product.find().select("name slug image category brand price currency").lean();
    if (products.length === 0) throw new Error("No products found. Run `node src/scripts/seed.js` first.");
    const settings = await getSettings();

    for (const c of SAMPLE_COUPONS) {
        await Coupon.updateOne({ code: c.code }, { $setOnInsert: { ...c, active: true } }, { upsert: true });
    }

    const customers = Array.from({ length: 70 }, (_, i) => {
        const firstName = FIRST[i % FIRST.length];
        const lastName = LAST[(i * 7) % LAST.length];
        const [city, state] = pick(CITIES);
        return {
            firstName,
            lastName,
            email: `${firstName}.${lastName}${i}@example.com`.toLowerCase(),
            phone: `+1 555 01${String(i).padStart(2, "0")}`,
            city,
            state
        };
    });
    // A few loyal customers order much more often
    const weighted = [...customers, ...customers.slice(0, 8), ...customers.slice(0, 8), ...customers.slice(0, 4)];

    const DAYS = 180;
    const now = Date.now();
    const orders = [];
    const couponUses = {};

    for (let day = DAYS; day >= 0; day--) {
        // Gentle growth over time, busier weekends
        const date = new Date(now - day * 86400000);
        const weekend = [0, 6].includes(date.getDay()) ? 1.4 : 1;
        const expected = (0.6 + ((DAYS - day) / DAYS) * 1.8) * weekend;
        const count = Math.floor(expected + rand() * 1.5);

        for (let n = 0; n < count; n++) {
            const customer = pick(weighted);
            const placedAt = new Date(date.getTime() - Math.floor(rand() * 20) * 3600000);
            if (placedAt.getTime() > now) continue;

            const lineCount = 1 + Math.floor(rand() * 3);
            const chosen = new Map();
            for (let l = 0; l < lineCount; l++) {
                const p = pick(products);
                chosen.set(String(p._id), { p, quantity: (chosen.get(String(p._id))?.quantity || 0) + (rand() < 0.8 ? 1 : 2) });
            }
            const items = [...chosen.values()].map(({ p, quantity }) => ({
                product: p._id,
                name: p.name,
                slug: p.slug,
                image: p.image,
                category: p.category,
                brand: p.brand,
                price: p.price,
                quantity,
                lineTotal: roundMoney(p.price * quantity)
            }));
            const subtotal = roundMoney(items.reduce((s, i) => s + i.lineTotal, 0));

            const shippingMethod = rand() < 0.2 ? "express" : "standard";
            let coupon = null;
            if (rand() < 0.16) {
                coupon = pick(SAMPLE_COUPONS);
                if (coupon.minOrderValue && subtotal < coupon.minOrderValue) coupon = null;
            }
            let discount = 0;
            if (coupon?.type === "percent") discount = Math.min((subtotal * coupon.value) / 100, coupon.maxDiscount || Infinity);
            if (coupon?.type === "fixed") discount = Math.min(coupon.value, subtotal);

            const totals = computeTotals({ subtotal, discount, freeShipping: coupon?.type === "free_shipping", shippingMethod, settings });
            const ageDays = (now - placedAt.getTime()) / 86400000;
            const status = statusFor(ageDays);
            const paymentMethod = rand() < 0.6 ? "card" : rand() < 0.6 ? "applepay" : "cod";
            let paymentStatus = paymentMethod === "cod" ? (status === "delivered" ? "paid" : "pending") : "paid";
            if (NON_REVENUE_STATUSES.includes(status) && paymentStatus === "paid") paymentStatus = "refunded";

            if (coupon && !NON_REVENUE_STATUSES.includes(status)) couponUses[coupon.code] = (couponUses[coupon.code] || 0) + 1;

            orders.push({
                orderNumber: `SE-${await nextSequence("orderNumber")}`,
                customer: { firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone },
                shippingAddress: { address: `${100 + Math.floor(rand() * 900)} Market St`, city: customer.city, state: customer.state, zip: String(10000 + Math.floor(rand() * 89999)), country: "United States" },
                items,
                shippingMethod,
                ...totals,
                currency: items[0] ? products[0].currency || "USD" : "USD",
                couponCode: coupon?.code || null,
                paymentMethod,
                paymentStatus,
                status,
                statusHistory: history(status, placedAt),
                stockRestored: NON_REVENUE_STATUSES.includes(status),
                createdAt: placedAt,
                updatedAt: placedAt
            });
        }
    }

    // Keep the sample timestamps (insertMany would otherwise overwrite them)
    await Order.insertMany(orders, { timestamps: false });
    for (const [code, uses] of Object.entries(couponUses)) {
        await Coupon.updateOne({ code }, { $set: { usedCount: uses } });
    }

    const subscribers = customers.slice(0, 40).map((c, i) => ({
        email: c.email,
        source: i % 5 === 0 ? "checkout" : "footer",
        createdAt: new Date(now - Math.floor(rand() * DAYS) * 86400000)
    }));
    await Subscriber.insertMany(subscribers, { timestamps: false });

    console.log(`Seeded ${orders.length} sample orders from ${customers.length} customers, ${SAMPLE_COUPONS.length} coupons and ${subscribers.length} subscribers.`);
};

run()
    .catch((error) => {
        console.error("Sample data seeding failed:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
