import express from "express";

import schedulerRoutes from "./routes/scheduele.route.js";
import { loggerMiddleware } from "./middlewares/logger.middleware.js";

const app = express();

app.use(express.json());
app.use(loggerMiddleware);

app.use("/api", schedulerRoutes);


app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  res.status(500).json({ success: false, message: "Internal Server Error" });
});

export default app;
