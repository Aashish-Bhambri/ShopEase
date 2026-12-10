import mongoose from "mongoose";
import Banner from "../model/Banner.js";
import Subscriber from "../model/Subscriber.js";
import { deleteCache } from "../service/redis.js";
import { HttpError, asyncHandler, escapeRegex, parsePagination } from "../utils/http.js";

export const PUBLIC_BANNERS_CACHE_KEY = "cache:/api/banners";
const BANNER_FIELDS = ["title", "subtitle", "tag", "image", "ctaText", "ctaLink", "sortOrder", "active", "startsAt", "endsAt"];

const pickBanner = (body = {}) => {
    const data = {};
    for (const f of BANNER_FIELDS) {
        if (body[f] === undefined) continue;
        data[f] = (f === "startsAt" || f === "endsAt") && !body[f] ? null : body[f];
    }
    return data;
};

const invalidateBanners = () => deleteCache([PUBLIC_BANNERS_CACHE_KEY]);

// ---- public ---------------------------------------------------------------------------------

// GET /api/banners  -> live hero slides for the storefront
export const getPublicBanners = asyncHandler(async (req, res) => {
    const now = new Date();
    const banners = await Banner.find({
        active: true,
        $and: [
            { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
            { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] }
        ]
    })
        .sort({ sortOrder: 1, createdAt: 1 })
        .select("title subtitle tag image ctaText ctaLink")
        .lean();
    res.json({ success: true, data: banners });
});

// POST /api/subscribe  { email }
export const subscribe = asyncHandler(async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address");
    await Subscriber.updateOne(
        { email },
        { $setOnInsert: { email, source: req.body?.source || "footer" } },
        { upsert: true }
    );
    res.status(201).json({ success: true, message: "You're subscribed!" });
});

// ---- admin: banners -------------------------------------------------------------------------

export const listBanners = asyncHandler(async (req, res) => {
    const banners = await Banner.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
    res.json({ success: true, data: banners });
});

export const createBanner = asyncHandler(async (req, res) => {
    const last = await Banner.findOne().sort({ sortOrder: -1 }).select("sortOrder").lean();
    const banner = await Banner.create({ sortOrder: (last?.sortOrder ?? -1) + 1, ...pickBanner(req.body) });
    await invalidateBanners();
    res.status(201).json({ success: true, message: "Banner created", data: banner });
});

export const updateBanner = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid banner id");
    const banner = await Banner.findById(req.params.id);
    if (!banner) throw new HttpError(404, "Banner not found");
    banner.set(pickBanner(req.body));
    await banner.save();
    await invalidateBanners();
    res.json({ success: true, message: "Banner updated", data: banner });
});

export const deleteBanner = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid banner id");
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) throw new HttpError(404, "Banner not found");
    await invalidateBanners();
    res.json({ success: true, message: "Banner deleted" });
});

// PUT /api/admin/banners/reorder  { ids: [...] }  -> sortOrder follows the array order
export const reorderBanners = asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) throw new HttpError(400, "Invalid banner ids");
    await Banner.bulkWrite(ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: index } } } })));
    await invalidateBanners();
    res.json({ success: true, message: "Banner order saved" });
});

// ---- admin: subscribers ---------------------------------------------------------------------

export const listSubscribers = asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, 20, 5000);
    const filter = {};
    if (req.query.search) filter.email = new RegExp(escapeRegex(req.query.search.trim()), "i");

    const since = new Date(Date.now() - 30 * 86400000);
    const [data, total, last30] = await Promise.all([
        Subscriber.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Subscriber.countDocuments(filter),
        Subscriber.countDocuments({ createdAt: { $gte: since } })
    ]);
    res.json({ success: true, data, total, page, totalPages: Math.max(1, Math.ceil(total / limit)), last30 });
});

export const deleteSubscriber = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid subscriber id");
    const deleted = await Subscriber.findByIdAndDelete(req.params.id);
    if (!deleted) throw new HttpError(404, "Subscriber not found");
    res.json({ success: true, message: "Subscriber removed" });
});
