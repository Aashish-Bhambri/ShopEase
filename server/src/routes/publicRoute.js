import { Router } from "express";
import { createOrder, quoteOrder } from "../controller/order.controller.js";
import { getPublicBanners, subscribe } from "../controller/marketing.controller.js";
import { getStoreSettings } from "../controller/settings.controller.js";
import { cacheMiddleware } from "../middleware/cache.js";

// Storefront endpoints that need no login.
const router = Router();

router.post("/orders/quote", quoteOrder);
router.post("/orders", createOrder);

router.get("/banners", cacheMiddleware(300), getPublicBanners);
router.get("/settings", cacheMiddleware(300), getStoreSettings);
router.post("/subscribe", subscribe);

export default router;
