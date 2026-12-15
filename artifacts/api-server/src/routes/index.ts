import { Router, type IRouter } from "express";
import healthRouter from "./health";
import { createContactRouter } from "./contact";
import { createAdminAuthRouter } from "./admin-auth";
import { createAdminInquiriesRouter } from "./admin-inquiries";
import { createAdminActivityRouter } from "./admin-activity";
import { createAdminContentRouter } from "./admin-content";
import { createPublicContentRouter } from "./public-content";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/admin/auth", createAdminAuthRouter());
router.use("/admin/inquiries", createAdminInquiriesRouter());
router.use("/admin/activity", createAdminActivityRouter());
router.use("/admin", createAdminContentRouter());
router.use(createPublicContentRouter());
router.use(createContactRouter());

export default router;
