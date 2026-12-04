// Helpers shared by the API functions (kept outside the functions folder so it is not an endpoint).
import { createHash, timingSafeEqual } from "node:crypto";

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

// If APP_PASSCODE is set, the request must carry a matching x-app-passcode header.
// Returns a Response to send back when access is denied, or null when the request may continue.
export function checkPasscode(req) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return null;
  const given = req.headers.get("x-app-passcode") || "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) return json({ error: "Access code is missing or incorrect." }, 401);
  return null;
}

// Every environment variable named DISCORD_WEBHOOK_<NAME> is one channel.
const PREFIX = "DISCORD_WEBHOOK_";
export function webhookChannels() {
  const channels = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith(PREFIX) && key.length > PREFIX.length && value) {
      channels[key.slice(PREFIX.length).toLowerCase()] = value;
    }
  }
  return channels;
}

export async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
