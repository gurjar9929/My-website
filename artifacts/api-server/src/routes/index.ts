import { Router, type IRouter } from "express";
import healthRouter from "./health.ts";
import { createContactRouter } from "./contact.ts";
import { createAdminAuthRouter } from "./admin-auth.ts";
import { createAdminInquiriesRouter } from "./admin-inquiries.ts";
import { createAdminActivityRouter } from "./admin-activity.ts";
import { createAdminContentRouter } from "./admin-content.ts";
import { createPublicContentRouter } from "./public-content.ts";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/admin/auth", createAdminAuthRouter());
router.use("/admin/inquiries", createAdminInquiriesRouter());
router.use("/admin/activity", createAdminActivityRouter());
router.use("/admin", createAdminContentRouter());
router.use(createPublicContentRouter());
router.use(createContactRouter());

export default router;
