import { timingSafeEqual } from "node:crypto";

import { loadCustomers } from "@/lib/customer-sheet";
import { morningDigest, sendWhatsApp } from "@/lib/follow-up-digest";

/**
 * Runs every morning at 8:00 IST (Vercel Cron, see vercel.json) and sends the
 * master admin a WhatsApp list of overdue, today's and tomorrow's follow-ups.
 * Vercel calls it with "Authorization: Bearer $CRON_SECRET"; anyone else gets 401.
 * Add ?dry=1 to get the message back without sending it.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  const sheet = await loadCustomers();
  if (!sheet.ok) {
    const msg = `*5 Star – morning reminder failed*\nCould not read the Google Sheet: ${sheet.message}`;
    await sendWhatsApp(msg).catch(() => {});
    return json({ ok: false, error: sheet.message }, 502);
  }

  const digest = morningDigest(sheet.customers);
  if (new URL(request.url).searchParams.get("dry") === "1") return json({ ok: true, sent: false, text: digest.text });

  try {
    await sendWhatsApp(digest.text);
    return json({ ok: true, sent: true, ...digest.counts });
  } catch (e) {
    console.error("[follow-ups cron]", e);
    return json({ ok: false, error: e instanceof Error ? e.message : "send failed" }, 502);
  }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
