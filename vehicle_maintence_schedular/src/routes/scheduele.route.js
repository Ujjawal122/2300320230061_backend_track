
import express from "express";

import { scheduleMaintenance } from "../controllers/scheduler.controller.js";

const router = express.Router();

router.get("/schedule", scheduleMaintenance);

export default router;
