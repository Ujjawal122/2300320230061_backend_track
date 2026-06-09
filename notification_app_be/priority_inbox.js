

import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, ".env") });

import axios from "axios";

const BASE_URL =
  process.env.BASE_URL || "http://4.224.186.213/evaluation-service";

const LAMBDA = 0.05;

const TYPE_WEIGHT = {
  Placement: 3,
  Result: 2,
  Event: 1,
};

let _cachedToken = null;
let _tokenExpiry = null;

async function getAccessToken() {
  if (_cachedToken && _tokenExpiry && Date.now() < _tokenExpiry) {
    return _cachedToken;
  }

  const response = await axios.post(
    `${BASE_URL}/auth`,
    {
      email: process.env.EMAIL,
      name: process.env.NAME,
      rollNo: process.env.ROLL_NO,
      accessCode: process.env.ACCESS_CODE,
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
    },
    { proxy: false }
  );

  const data = response.data;
  _cachedToken = data.access_token || data.accessToken || data.token;

  if (!_cachedToken) throw new Error("Auth response missing access_token");

  const expiresIn = data.expires_in || data.expiresIn;
  _tokenExpiry =
    expiresIn && expiresIn > 1_000_000_000
      ? expiresIn * 1000
      : Date.now() + (expiresIn || 3600) * 1000;

  return _cachedToken;
}

async function fetchNotifications() {
  const token = await getAccessToken();

  const response = await axios.get(`${BASE_URL}/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
    proxy: false,
  });

  const data = response.data;
  return data.notifications || data.data || data;
}


function computeScore(notification) {
  const type = notification.Type || notification.type || "Event";
  const timestamp =
    notification.Timestamp || notification.timestamp || notification.createdAt;

  const typeWeight = TYPE_WEIGHT[type] ?? 1;

  const createdAt = timestamp ? new Date(timestamp) : new Date();
  const hoursElapsed = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);

  const recencyFactor = Math.exp(-LAMBDA * hoursElapsed);

  return typeWeight * recencyFactor;
}

async function getPriorityInbox(n = 10) {
  const notifications = await fetchNotifications();

  if (!Array.isArray(notifications)) {
    throw new Error("Unexpected response shape from notifications API");
  }

  const scored = notifications.map((notif) => ({
    ...notif,
    _score: computeScore(notif),
  }));

  scored.sort((a, b) => b._score - a._score);

  return scored.slice(0, n);
}

function printInbox(notifications, n) {
  console.log("\n");
  console.log(`  PRIORITY INBOX — TOP ${String(n).padEnd(2)} NOTIFICATIONS`);
  console.log(
    `  Ranking: Placement (×3) > Result (×2) > Event (×1) × Recency\n`
  );

  notifications.forEach((notif, idx) => {
    const rank = String(idx + 1).padStart(2, " ");
    const type = (notif.Type || notif.type || "Unknown").padEnd(10);
    const score = notif._score.toFixed(4);
    const msg = (notif.Message || notif.message || "").substring(0, 45);
    const ts = notif.Timestamp || notif.timestamp || notif.createdAt || "";

    const typeIcon =
      (notif.Type || notif.type) === "Placement"
        ? "🏢"
        : (notif.Type || notif.type) === "Result"
        ? "📊"
        : "📅";

    console.log(`  ${rank}. ${typeIcon} [${type}] score=${score}`);
    console.log(`      Message  : ${msg}`);
    console.log(`      Timestamp: ${ts}`);
    console.log(`      ID       : ${notif.ID || notif.id || "N/A"}`);
    console.log();
  });

  console.log("─".repeat(66));
  console.log(`  Total fetched: ${notifications.length} | Showing: top ${n}`);
  console.log("─".repeat(66));
  console.log();
}

const topN = parseInt(process.argv[2], 10) || 10;

console.log(`\n[Priority Inbox] Fetching notifications from evaluation service...`);
console.log(`[Priority Inbox] Target: top ${topN} notifications\n`);

getPriorityInbox(topN)
  .then((inbox) => {
    printInbox(inbox, topN);

    console.log("Raw JSON output:");
    console.log(
      JSON.stringify(
        {
          success: true,
          topN,
          data: inbox.map((n) => ({
            id: n.ID || n.id,
            type: n.Type || n.type,
            message: n.Message || n.message,
            timestamp: n.Timestamp || n.timestamp || n.createdAt,
            priorityScore: parseFloat(n._score.toFixed(6)),
          })),
        },
        null,
        2
      )
    );
  })
  .catch((err) => {
    console.error("[Priority Inbox] Error:", err.response?.data || err.message);
    process.exit(1);
  });
