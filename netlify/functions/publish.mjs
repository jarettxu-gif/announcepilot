// POST /api/publish  { post, channel, confirmed: true, allowPings: boolean } -> { ok, messages }
// Posts the announcement to the chosen Discord webhook, split into 2,000-character pieces.
import { json, checkPasscode, readJson, webhookChannels } from "../lib/shared.mjs";

const DISCORD_LIMIT = 2000;
const WEBHOOK_PREFIX = "https://discord.com/api/webhooks/";
// Name shown on the post. Discord rejects webhook names that contain "discord" or "clyde".
const BOT_NAME = "AnnouncePilot";

// Split text into pieces of at most `limit` characters, breaking on line breaks where possible.
export function splitMessage(text, limit = DISCORD_LIMIT) {
  if (text.length <= limit) return [text];
  const chunks = [];
  let current = "";
  for (const line of text.split("\n")) {
    const candidate = current ? current + "\n" + line : line;
    if (candidate.length <= limit) {
      current = candidate;
      continue;
    }
    if (current) chunks.push(current);
    // A single line longer than the limit is cut into hard pieces.
    let rest = line;
    while (rest.length > limit) {
      chunks.push(rest.slice(0, limit));
      rest = rest.slice(limit);
    }
    current = rest;
  }
  if (current) chunks.push(current);
  return chunks.filter((c) => c.trim().length > 0);
}

async function sendChunk(url, payload) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url + (url.includes("?") ? "&" : "?") + "wait=true", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 429 && attempt === 0) {
      const body = await res.json().catch(() => ({}));
      const wait = Math.min(Number(body.retry_after) || 1, 5);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    return res;
  }
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const denied = checkPasscode(req);
  if (denied) return denied;

  const input = await readJson(req);
  if (!input) return json({ error: "Request body must be JSON." }, 400);
  if (input.confirmed !== true) return json({ error: "Publishing needs explicit confirmation." }, 400);

  const post = typeof input.post === "string" ? input.post.trim() : "";
  if (!post) return json({ error: "There is nothing to publish." }, 400);
  if (post.length > 20000) return json({ error: "The post is too long." }, 400);

  const channel = typeof input.channel === "string" ? input.channel.toLowerCase() : "";
  const url = webhookChannels()[channel];
  if (!url) return json({ error: "Unknown destination channel." }, 400);
  if (!url.startsWith(WEBHOOK_PREFIX)) {
    return json({ error: `The webhook for "${channel}" is not a valid Discord webhook URL.` }, 500);
  }

  const allowPings = input.allowPings === true;
  const chunks = splitMessage(post);
  let sent = 0;
  for (const content of chunks) {
    const payload = { content, username: BOT_NAME };
    if (!allowPings) payload.allowed_mentions = { parse: [] };
    let res;
    try {
      res = await sendChunk(url, payload);
    } catch (err) {
      console.error("Discord request failed:", err?.message);
      return json({ error: "Could not reach Discord.", sent, total: chunks.length }, 502);
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("Discord error", res.status, errText.slice(0, 300));
      let reason = "";
      try { reason = JSON.parse(errText).message || ""; } catch {}
      return json({ error: `Discord rejected the message (HTTP ${res.status})${reason ? ": " + reason : "."}`, sent, total: chunks.length }, 502);
    }
    sent++;
  }
  return json({ ok: true, messages: sent });
};

export const config = { path: "/api/publish" };
