import mongoose from "mongoose";
import Product from "../model/Product.js";
import { invalidateProductCache } from "../service/cacheService.js";
import { HttpError, asyncHandler, escapeRegex, parsePagination } from "../utils/http.js";

const LOW_STOCK = 5;

const EDITABLE_FIELDS = [
    "name", "brand", "category", "subcategory", "description", "price", "originalPrice",
    "discountPercentage", "currency", "image", "images", "colors", "sizes", "features",
    "specifications", "stock", "freeShipping", "featured", "isNewArrival", "tags", "rating", "reviewCount"
];

const SORTS = {
    newest: { createdAt: -1 },
    name: { name: 1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    stock_asc: { stock: 1 },
    stock_desc: { stock: -1 }
};

const slugify = (value) =>
    String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const uniqueSlug = async (name, excludeId) => {
    const base = slugify(name) || "product";
    let slug = base;
    let n = 2;
    while (await Product.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
        slug = `${base}-${n++}`;
    }
    return slug;
};

const pickFields = (body = {}) => {
    const data = {};
    for (const field of EDITABLE_FIELDS) {
        if (body[field] !== undefined) data[field] = body[field];
    }
    if (Array.isArray(data.specifications)) {
        data.specifications = data.specifications.filter((s) => s?.label?.trim() && s?.value?.trim());
    }
    for (const listField of ["images", "colors", "sizes", "features", "tags"]) {
        if (Array.isArray(data[listField])) {
            data[listField] = data[listField].map((v) => String(v).trim()).filter(Boolean);
        }
    }
    return data;
};

// GET /api/admin/products
export const getAdminProducts = asyncHandler(async (req, res) => {
    const { search, category, stockStatus, featured, isNewArrival, sort } = req.query;
    const { page, limit, skip } = parsePagination(req.query, 10, 100);
    const query = {};

    if (search) {
        const rx = new RegExp(escapeRegex(search.trim()), "i");
        query.$or = [{ name: rx }, { brand: rx }, { slug: rx }];
    }
    if (category) query.category = category;
    if (featured !== undefined && featured !== "") query.featured = featured === "true";
    if (isNewArrival !== undefined && isNewArrival !== "") query.isNewArrival = isNewArrival === "true";

    if (stockStatus === "out_of_stock") query.stock = { $lte: 0 };
    else if (stockStatus === "low_stock") query.stock = { $gt: 0, $lte: LOW_STOCK };
    else if (stockStatus === "in_stock") query.stock = { $gt: LOW_STOCK };

    const [products, total] = await Promise.all([
        Product.find(query).sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit).lean(),
        Product.countDocuments(query)
    ]);

    res.json({
        success: true,
        data: products,
        products, // backward compatibility
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit))
    });
});

// GET /api/admin/products/categories  -> distinct categories and brands for form dropdowns
export const getProductFacets = asyncHandler(async (req, res) => {
    const [categories, brands] = await Promise.all([Product.distinct("category"), Product.distinct("brand")]);
    res.json({ success: true, categories: categories.sort(), brands: brands.sort() });
});

// GET /api/admin/products/:id
export const getAdminProductById = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid product ID format");

    const product = await Product.findById(id).lean();
    if (!product) throw new HttpError(404, "Product not found");

    res.json({ success: true, data: product, product });
});

// POST /api/admin/products
export const createAdminProduct = asyncHandler(async (req, res) => {
    const data = pickFields(req.body);
    if (!data.name) throw new HttpError(400, "Product name is required");

    data.slug = await uniqueSlug(data.name);
    if (!data.images?.length && data.image) data.images = [data.image];
    if (!data.image && data.images?.length) data.image = data.images[0];

    const product = new Product(data);
    await product.save(); // pre-save hook works out discount % and inStock
    await invalidateProductCache(product.slug, product._id);

    res.status(201).json({ success: true, message: "Product created", data: product, product });
});

// PUT /api/admin/products/:id   (partial updates allowed)
export const updateAdminProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid product ID");

    const product = await Product.findById(id);
    if (!product) throw new HttpError(404, "Product not found");

    const oldSlug = product.slug;
    const data = pickFields(req.body);
    product.set(data);

    // Slugs stay stable (they are product URLs) unless the admin asks for a new one
    if (data.name && req.body.regenerateSlug) {
        product.slug = await uniqueSlug(data.name, product._id);
    }
    if (data.images && !data.image && data.images.length) product.image = data.images[0];

    // A price edit without an explicit discount means "this is the full price now"
    if (data.price !== undefined && data.originalPrice === undefined && data.discountPercentage === undefined) {
        if (!product.originalPrice || Number(data.price) > product.originalPrice) product.originalPrice = Number(data.price);
    }

    await product.save();
    await invalidateProductCache(oldSlug, product._id);
    if (product.slug !== oldSlug) await invalidateProductCache(product.slug);

    res.json({ success: true, message: "Product updated", data: product, product });
});

// PATCH /api/admin/products/:id/stock  { stock }
export const updateProductStock = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const stock = Number(req.body?.stock);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid product ID");
    if (!Number.isInteger(stock) || stock < 0) throw new HttpError(400, "Stock must be a whole number of 0 or more");

    const product = await Product.findById(id);
    if (!product) throw new HttpError(404, "Product not found");

    product.stock = stock;
    await product.save();
    await invalidateProductCache(product.slug, product._id);

    res.json({ success: true, message: "Stock updated", stock: product.stock, inStock: product.inStock });
});

// DELETE /api/admin/products/:id
export const deleteAdminProduct = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid product ID");

    const deletedProduct = await Product.findByIdAndDelete(id);
    if (!deletedProduct) throw new HttpError(404, "Product not found");
    await invalidateProductCache(deletedProduct.slug, deletedProduct._id);

    res.json({ success: true, message: "Product deleted" });
});

// POST /api/admin/products/bulk  { ids: [...], action: "delete"|"feature"|"unfeature"|"new"|"not_new" }
export const bulkProductAction = asyncHandler(async (req, res) => {
    const { ids, action } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => mongoose.isValidObjectId(id))) {
        throw new HttpError(400, "Select at least one product");
    }

    const updates = {
        feature: { featured: true },
        unfeature: { featured: false },
        new: { isNewArrival: true },
        not_new: { isNewArrival: false }
    };

    let affected;
    if (action === "delete") {
        affected = (await Product.deleteMany({ _id: { $in: ids } })).deletedCount;
    } else if (updates[action]) {
        affected = (await Product.updateMany({ _id: { $in: ids } }, { $set: updates[action] })).modifiedCount;
    } else {
        throw new HttpError(400, "Unknown bulk action");
    }

    await invalidateProductCache();
    res.json({ success: true, message: `${affected} product${affected === 1 ? "" : "s"} updated`, affected });
});

// GET /api/admin/products/stats
export const getProductStats = asyncHandler(async (req, res) => {
    const [total, outOfStock, lowStock, featured] = await Promise.all([
        Product.countDocuments(),
        Product.countDocuments({ stock: { $lte: 0 } }),
        Product.countDocuments({ stock: { $gt: 0, $lte: LOW_STOCK } }),
        Product.countDocuments({ featured: true })
    ]);

    res.json({
        success: true,
        stats: { totalProducts: total, outOfStock, lowStock, featuredProducts: featured }
    });
});
