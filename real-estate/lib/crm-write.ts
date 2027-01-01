import "server-only";

/**
 * Saves changes into the "Customers" Google Sheet through the small Apps Script web app
 * in the sheet (google-apps-script/crm-save.gs). Vercel holds its URL and key:
 * CRM_SCRIPT_URL and CRM_SCRIPT_KEY.
 */

export type SheetChange = {
  row: number; // the row the dashboard read; the script checks name + phone before writing
  name: string;
  phone: string;
  fields: Partial<Record<EditableColumn, string>>;
  note?: string; // added after the existing notes, never replacing them
  by: string; // who made the change, for the "Last updated" column
};

export type EditableColumn =
  | "Status"
  | "Call type"
  | "Site visit"
  | "Site visit date"
  | "Visit feedback"
  | "Follow-up date"
  | "Follow-up time"
  | "Handled by";

export function sheetWritable() {
  return Boolean(process.env.CRM_SCRIPT_URL && process.env.CRM_SCRIPT_KEY);
}

export async function saveToSheet(change: SheetChange): Promise<{ ok: true } | { ok: false; error: string }> {
  const url = process.env.CRM_SCRIPT_URL;
  const key = process.env.CRM_SCRIPT_KEY;
  if (!url || !key) {
    return { ok: false, error: "Saving to the Google Sheet isn't switched on yet. Ask the owner to finish the one-time setup." };
  }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
    return { ok: false, error: "CRM_SCRIPT_URL must be the script's web app link, ending in /exec." };
  }
  let res: Response;
  try {
    // Apps Script answers a POST with a redirect to the result; fetch follows it.
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ key, action: "update", ...change }),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return { ok: false, error: "Could not reach Google. Check the connection and try again." };
  }
  const text = await res.text();
  let body: { ok?: boolean; error?: string };
  try {
    body = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: text.includes("accounts.google.com")
        ? "The sheet's script needs access set to “Anyone”. Ask the owner to redeploy it."
        : `Google answered ${res.status} instead of saving.`,
    };
  }
  return body.ok ? { ok: true } : { ok: false, error: body.error || "The sheet did not save the change." };
}
