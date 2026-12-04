// GET /api/channels -> { channels: ["announcements", ...], passcodeRequired: true|false }
// Only the lowercase channel names are returned, never the webhook URLs.
import { json, webhookChannels } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const channels = Object.keys(webhookChannels()).sort();
  return json({ channels, passcodeRequired: Boolean(process.env.APP_PASSCODE) });
};

export const config = { path: "/api/channels" };
