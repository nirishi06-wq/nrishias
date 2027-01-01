/**
 * 5 Star Real Estate CRM — lets the employee dashboard save site visits and follow-ups
 * into the "Customers" sheet.
 *
 * Set up once, from the Google Sheet (signed in as the sheet's owner):
 *   1. Extensions → Apps Script. Delete what is there, paste this whole file, click Save.
 *   2. Deploy → New deployment → gear icon → Web app.
 *      Execute as: Me.  Who has access: Anyone.  Click Deploy, then Authorize access.
 *      (Google shows "Google hasn't verified this app": click Advanced → Go to … (unsafe).
 *       It is your own script; it only touches this spreadsheet.)
 *   3. Copy the Web app URL (it ends in /exec) and send it over.
 *
 * Only requests carrying KEY below are accepted. The dashboard keeps the same key in
 * Vercel (CRM_SCRIPT_KEY). Never post this file with the real key in it.
 */
const KEY = "PASTE-THE-KEY-HERE";
const SHEET = "Customers";
const TZ = "Asia/Kolkata";

// Columns the dashboard may change, by header. Everything else is left alone.
const TEXT = ["Status", "Call type", "Site visit", "Visit feedback", "Handled by"];
const DATES = ["Follow-up date", "Site visit date"]; // sent as yyyy-mm-dd, or "" to clear
const TIMES = ["Follow-up time"]; // sent as HH:MM (24-hour), or "" to clear

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: "Bad request." });
  }
  if (!body || KEY === "PASTE-THE-KEY-HERE" || body.key !== KEY) return reply({ ok: false, error: "Not allowed." });
  if (body.action === "ping") return reply({ ok: true, sheet: SpreadsheetApp.getActive().getName() });
  if (body.action !== "update") return reply({ ok: false, error: "Unknown action." });

  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: "The sheet is busy. Try again in a moment." });
  try {
    return reply(update(body));
  } catch (err) {
    return reply({ ok: false, error: "The sheet refused the change: " + err.message });
  } finally {
    lock.releaseLock();
  }
}

function update(body) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
  if (!sh) return { ok: false, error: 'There is no "' + SHEET + '" tab.' };
  const width = sh.getLastColumn();
  const head = sh.getRange(1, 1, 1, width).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  const col = function (name) { return head.indexOf(name) + 1; };
  const nameCol = col("Customer name");
  const phoneCol = col("Phone");
  if (!nameCol || !phoneCol) return { ok: false, error: 'The sheet needs "Customer name" and "Phone" columns.' };

  // The dashboard sends the row it read; check it is still the same customer.
  const last = sh.getLastRow();
  const same = function (r) {
    return r >= 2 && r <= last &&
      norm(sh.getRange(r, nameCol).getDisplayValue()) === norm(body.name) &&
      digits(sh.getRange(r, phoneCol).getDisplayValue()) === digits(body.phone);
  };
  let row = Number(body.row);
  if (!same(row)) {
    // Rows were sorted or inserted since the dashboard read them: find the customer again.
    const data = sh.getRange(2, 1, Math.max(last - 1, 1), width).getDisplayValues();
    const hits = [];
    data.forEach(function (r, i) {
      if (norm(r[nameCol - 1]) === norm(body.name) && digits(r[phoneCol - 1]) === digits(body.phone)) hits.push(i + 2);
    });
    if (hits.length !== 1) {
      return { ok: false, error: hits.length ? "Two rows have this name and phone. Update this one in the sheet." : "This customer is no longer in the sheet (deleted or renamed)." };
    }
    row = hits[0];
  }

  const f = body.fields || {};
  const missing = Object.keys(f).filter(function (k) { return !col(k); });
  if (missing.length) return { ok: false, error: "The sheet has no column called " + missing.join(", ") + "." };

  // Check every field before writing any, so a bad one never leaves a half-saved row.
  const writes = Object.keys(f).map(function (k) {
    const v = String(f[k] == null ? "" : f[k]).trim();
    if (TEXT.indexOf(k) >= 0) return { k: k, value: v, format: null };
    if (DATES.indexOf(k) >= 0) {
      const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (v && !m) throw new Error(k + " must be a date.");
      // A sheet date is days since 30 Dec 1899; writing the number avoids any time-zone shift.
      return { k: k, value: m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000 : "", format: m ? "dd-mmm-yy" : null };
    }
    if (TIMES.indexOf(k) >= 0) {
      const t = v.match(/^(\d{2}):(\d{2})$/);
      if (v && !t) throw new Error(k + " must be a time.");
      return { k: k, value: t ? (+t[1] * 60 + +t[2]) / 1440 : "", format: t ? "h:mm am/pm" : null };
    }
    throw new Error(k + " can't be changed from the dashboard.");
  });
  writes.forEach(function (w) {
    sh.getRange(row, col(w.k)).setValue(w.value);
  });
  // Format dates and times where the sheet allows it. Typed columns of a Google Sheets
  // Table format themselves and refuse a format from a script, so skip those.
  writes.forEach(function (w) {
    if (!w.format) return;
    try {
      sh.getRange(row, col(w.k)).setNumberFormat(w.format);
    } catch (err) {}
  });

  if (body.note) {
    const notes = col("Notes");
    if (!notes) return { ok: false, error: 'The sheet has no "Notes" column.' };
    const cell = sh.getRange(row, notes);
    const old = String(cell.getDisplayValue()).trim();
    cell.setValue(old ? old + " / " + body.note : body.note);
  }

  const stamp = col("Last updated");
  if (stamp) {
    sh.getRange(row, stamp).setValue(Utilities.formatDate(new Date(), TZ, "dd-MMM-yy h:mm a") + " · " + String(body.by || "Dashboard"));
  }
  return { ok: true, row: row };
}

function norm(s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); }
function digits(s) { return String(s || "").replace(/\D/g, "").slice(-10); }
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
