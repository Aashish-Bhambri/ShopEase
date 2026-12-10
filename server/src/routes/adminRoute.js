import { Router } from "express";
import {
    login,
    refreshAccessToken,
    getAdminProfile,
    changePassword,
    signOutAllSessions
} from "../controller/admin.controller.js";
import {
    getAdminProducts,
    getAdminProductById,
    getProductFacets,
    createAdminProduct,
    updateAdminProduct,
    updateProductStock,
    deleteAdminProduct,
    bulkProductAction,
    getProductStats
} from "../controller/adminProduct.controller.js";
import { listOrders, getOrder, updateOrderStatus, updateOrderNotes } from "../controller/adminOrder.controller.js";
import { listCustomers, getCustomer } from "../controller/adminCustomer.controller.js";
import { getDashboardSummary, getAnalytics } from "../controller/analytics.controller.js";
import {
    listCoupons,
    getCoupon,
    createCoupon,
    updateCoupon,
    deleteCoupon,
    applyCategoryDiscount
} from "../controller/adminCoupon.controller.js";
import {
    listBanners,
    createBanner,
    updateBanner,
    deleteBanner,
    reorderBanners,
    listSubscribers,
    deleteSubscriber
} from "../controller/marketing.controller.js";
import { getStoreSettings, updateStoreSettings } from "../controller/settings.controller.js";
import adminAuth from "../middleware/adminAuth.js";

const router = Router();

// ---- public auth endpoints ----
router.post("/admin/login", login);
router.post("/admin/refresh-token", refreshAccessToken);

// ---- everything below requires a valid admin access token ----
const admin = Router();
router.use("/admin", adminAuth, admin);

admin.get("/me", getAdminProfile);
admin.put("/account/password", changePassword);
admin.post("/account/logout-all", signOutAllSessions);

// Dashboard & analytics
admin.get("/dashboard/summary", getDashboardSummary);
admin.get("/analytics", getAnalytics);

// Products (static paths before /:id)
admin.get("/products", getAdminProducts);
admin.get("/products/stats", getProductStats);
admin.get("/products/categories", getProductFacets);
admin.post("/products", createAdminProduct);
admin.post("/products/bulk", bulkProductAction);
admin.post("/products/bulk-discount", applyCategoryDiscount);
admin.get("/products/:id", getAdminProductById);
admin.put("/products/:id", updateAdminProduct);
admin.patch("/products/:id/stock", updateProductStock);
admin.delete("/products/:id", deleteAdminProduct);

// Orders
admin.get("/orders", listOrders);
admin.get("/orders/:id", getOrder);
admin.patch("/orders/:id/status", updateOrderStatus);
admin.patch("/orders/:id/notes", updateOrderNotes);

// Customers
admin.get("/customers", listCustomers);
admin.get("/customers/:email", getCustomer);

// Discounts
admin.get("/coupons", listCoupons);
admin.post("/coupons", createCoupon);
admin.get("/coupons/:id", getCoupon);
admin.put("/coupons/:id", updateCoupon);
admin.delete("/coupons/:id", deleteCoupon);

// Marketing
admin.get("/banners", listBanners);
admin.post("/banners", createBanner);
admin.put("/banners/reorder", reorderBanners);
admin.put("/banners/:id", updateBanner);
admin.delete("/banners/:id", deleteBanner);
admin.get("/subscribers", listSubscribers);
admin.delete("/subscribers/:id", deleteSubscriber);

// Settings
admin.get("/settings", getStoreSettings);
admin.put("/settings", updateStoreSettings);

export default router;
