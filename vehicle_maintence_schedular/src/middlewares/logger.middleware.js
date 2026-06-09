import { Log } from "../service/logService.js";
export const loggerMiddleware = (req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - start;
    const { method, originalUrl } = req;
    const { statusCode } = res;

  
    let level = "info";
    if (statusCode >= 500) level = "error";
    else if (statusCode >= 400) level = "warn";

    const message = `${method} ${originalUrl} → ${statusCode} (${duration}ms)`;

   
    const color =
      level === "error" ? "\x1b[31m" : level === "warn" ? "\x1b[33m" : "\x1b[32m";
    const reset = "\x1b[0m";
    console.log(`${new Date().toISOString()} ${color}[${level.toUpperCase()}]${reset} ${message}`);

  
    Log("backend", level, "middleware", message);
  });

  next();
};
