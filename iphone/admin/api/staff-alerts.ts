import { createHash, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import * as webPush from "web-push";
import { classifyWebPush, validWebSubscription, type WebSubscription } from "../server/webPush.js";

type Alert = { id: number; kind: string; title: string; body: string; page: string; subscriptions: WebSubscription[] };

// GET ?key: the public VAPID key so staff browsers can subscribe (public by design).
// Cron (Bearer CRON_SECRET): queue the daily summary / AI-spend alert and deliver
// pending staff alerts. Payloads hold a title, a line of text and an admin page:
// never member names, message text, IDs or tokens.
export default async function staffAlerts(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const env = process.env;
  if (req.method === "GET" && "key" in (req.query ?? {})) {
    return env.WEB_PUSH_VAPID_PUBLIC_KEY ? res.status(200).json({ key: env.WEB_PUSH_VAPID_PUBLIC_KEY }) : res.status(503).json({ error: "push_not_configured" });
  }
  if (!["GET", "POST"].includes(req.method ?? "")) return res.status(405).json({ error: "method_not_allowed" });
  if (!env.CRON_SECRET || typeof req.headers.authorization !== "string" || !timingSafeEqual(
    createHash("sha256").update(req.headers.authorization).digest(), createHash("sha256").update("Bearer " + env.CRON_SECRET).digest(),
  )) return res.status(401).json({ error: "unauthorized" });
  const url = env.NISFAYN_SUPABASE_URL, key = env.NISFAYN_SERVICE_ROLE_KEY;
  if (env.VERCEL_ENV !== "production" || !key || url !== "https://wupkifqbwhhebwrgvwai.supabase.co") return res.status(503).json({ error: "alerts_not_configured" });
  const headers = { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}), "Content-Type": "application/json" };
  const rpc = async (name: string, body: unknown) => {
    const reply = await fetch(url + "/rest/v1/rpc/" + name, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    if (!reply.ok) throw new Error("alerts_unavailable");
    return reply.json();
  };
  try {
    const alerts = await rpc("wudayn_staff_alert_batch", {}) as Alert[];
    if (!Array.isArray(alerts)) throw new Error("invalid_batch");
    const pushReady = Boolean(env.WEB_PUSH_VAPID_PUBLIC_KEY && env.WEB_PUSH_VAPID_PRIVATE_KEY && env.WEB_PUSH_VAPID_SUBJECT);
    const delivered: number[] = [], retry: number[] = [], invalid = new Set<string>();
    for (const alert of alerts) {
      if (!Number.isSafeInteger(alert.id)) continue;
      // With nobody subscribed (or push unconfigured) the alert still lives in the admin inbox.
      const targets = pushReady && Array.isArray(alert.subscriptions) ? alert.subscriptions.filter(validWebSubscription) : [];
      let failed = false;
      for (const subscription of targets) {
        let status: number | undefined;
        try {
          const result = await webPush.sendNotification(subscription, JSON.stringify({ title: alert.title, body: alert.body, page: alert.page, kind: alert.kind }), {
            vapidDetails: { subject: env.WEB_PUSH_VAPID_SUBJECT!, publicKey: env.WEB_PUSH_VAPID_PUBLIC_KEY!, privateKey: env.WEB_PUSH_VAPID_PRIVATE_KEY! },
            TTL: 3600, timeout: 8000, contentEncoding: "aes128gcm", urgency: alert.kind === "digest" ? "normal" : "high",
          });
          status = result.statusCode;
        } catch (error) { status = (error as { statusCode?: number })?.statusCode; }
        const outcome = typeof status === "number" ? classifyWebPush(status) : "retry";
        if (outcome === "invalid") invalid.add(subscription.endpoint);
        if (outcome === "retry") failed = true;
      }
      (failed ? retry : delivered).push(alert.id);
    }
    await rpc("wudayn_staff_alert_done", { delivered, retry, invalid: [...invalid] });
    console.info(JSON.stringify({ event: "wudayn_staff_alerts", delivered: delivered.length, retry: retry.length, invalid: invalid.size }));
    return res.status(200).json({ delivered: delivered.length, retry: retry.length });
  } catch {
    console.error(JSON.stringify({ event: "wudayn_staff_alerts_failed" }));
    return res.status(503).json({ error: "alerts_unavailable" });
  }
}
