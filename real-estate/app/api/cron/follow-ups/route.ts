import { timingSafeEqual } from "node:crypto";

import { loadCustomers } from "@/lib/customer-sheet";
import { morningDigest, reminderChannel, sendReminder } from "@/lib/follow-up-digest";

/**
 * Runs every morning at 8:00 IST (Vercel Cron, see vercel.json) and sends the
 * master admin a list of overdue, today's and tomorrow's follow-ups by email
 * (or WhatsApp; see lib/follow-up-digest.ts).
 * Vercel calls it with "Authorization: Bearer $CRON_SECRET"; anyone else gets 401.
 * Add ?dry=1 to get the message back without sending it (?dry=html for the email page).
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
    const text = `5 Star morning reminder failed: could not read the Google Sheet. ${sheet.message}`;
    await sendReminder({ subject: "5 Star morning reminder failed", text, html: `<p>${text}</p>` }).catch(() => {});
    return json({ ok: false, error: sheet.message }, 502);
  }

  const digest = morningDigest(sheet.customers);
  const dry = new URL(request.url).searchParams.get("dry");
  if (dry === "html") return new Response(digest.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  if (dry) return json({ ok: true, sent: false, channel: reminderChannel(), subject: digest.subject, text: digest.text });

  try {
    await sendReminder(digest);
    return json({ ok: true, sent: true, channel: reminderChannel(), ...digest.counts });
  } catch (e) {
    console.error("[follow-ups cron]", e);
    return json({ ok: false, error: e instanceof Error ? e.message : "send failed" }, 502);
  }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
