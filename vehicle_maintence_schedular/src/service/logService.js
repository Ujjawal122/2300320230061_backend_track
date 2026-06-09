import axios from "axios";
import { getAccessToken } from "./authServices.js";

const BASE_URL =
  process.env.BASE_URL || "http://4.224.186.213/evaluation-service";

const VALID_STACKS = new Set(["backend", "frontend"]);

const VALID_LEVELS = new Set(["debug", "info", "warn", "error", "fatal"]);

const VALID_PACKAGES = new Set([
  "cache",
  "controller",
  "cron_job",
  "db",
  "domain",
  "handler",
  "middleware",
  "repository",
  "service",
  "util",
]);

export const Log = async (stack, level, pkg, message) => {
  const stackVal = String(stack).toLowerCase();
  const levelVal = String(level).toLowerCase();
  const pkgVal = String(pkg).toLowerCase();

  if (!VALID_STACKS.has(stackVal)) {
    console.warn(`[LogService] Invalid stack "${stackVal}", skipping log.`);
    return;
  }
  if (!VALID_LEVELS.has(levelVal)) {
    console.warn(`[LogService] Invalid level "${levelVal}", skipping log.`);
    return;
  }
  if (!VALID_PACKAGES.has(pkgVal)) {
    console.warn(`[LogService] Invalid package "${pkgVal}", skipping log.`);
    return;
  }

  try {
    const token = await getAccessToken();

    await axios.post(
      `${BASE_URL}/logs`,
      {
        stack: stackVal,
        level: levelVal,
        package: pkgVal,
        message: String(message),
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        proxy: false,
      }
    );
  } catch (error) {
    console.error(
      "[LogService] Failed to send log:",
      error.response?.data || error.message
    );
  }
};
