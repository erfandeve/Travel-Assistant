import type { ItineraryBlock } from "@/lib/chat/types";
import { formatToman, toFaDigits } from "@/lib/format";

import { KIND_LABELS } from "./itinerary-kinds";

/** Plain-text version for sharing/copying. */
export function itineraryToText(block: ItineraryBlock): string {
  const lines = [`🗺️ ${block.title}`, ""];
  for (const day of block.days) {
    lines.push(`— روز ${toFaDigits(day.day_number)}: ${day.title}`);
    for (const item of day.items) {
      const place = item.place ? ` (${item.place.name})` : "";
      const cost = item.estimated_cost ? ` — ${formatToman(item.estimated_cost)}` : "";
      lines.push(`  ${toFaDigits(item.time)} ${item.title}${place}${cost}`);
    }
    lines.push("");
  }
  const b = block.budget;
  lines.push(`جمع هزینه‌ی تخمینی: ${formatToman(b.total_cost)}`);
  if (b.total_budget) lines.push(`بودجه: ${formatToman(b.total_budget)}`);
  return lines.join("\n");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Opens a clean, printable page (the browser's "Save as PDF" covers PDF export). */
export function printItinerary(block: ItineraryBlock, appName: string) {
  const days = block.days
    .map(
      (day) => `
      <section>
        <h2>روز ${toFaDigits(day.day_number)} — ${escapeHtml(day.title)}
          <small>${formatToman(day.day_total)}</small></h2>
        <table>
          ${day.items
            .map(
              (i) => `<tr>
                <td class="t">${toFaDigits(i.time)}${i.end_time ? ` تا ${toFaDigits(i.end_time)}` : ""}</td>
                <td><b>${escapeHtml(i.title)}</b> <span class="k">${KIND_LABELS[i.kind]}</span>
                  ${i.place ? `<div>${escapeHtml(i.place.name)} — ${escapeHtml(i.place.address)}</div>` : ""}
                  ${[...i.menu_items, ...i.activities].length ? `<div class="m">${[...i.menu_items, ...i.activities].map((x) => escapeHtml(x.name)).join("، ")}</div>` : ""}
                  ${i.note ? `<div class="m">${escapeHtml(i.note)}</div>` : ""}
                </td>
                <td class="c">${i.estimated_cost ? formatToman(i.estimated_cost) : "—"}</td>
              </tr>`,
            )
            .join("")}
        </table>
      </section>`,
    )
    .join("");
  const b = block.budget;
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
    <title>${escapeHtml(block.title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700&display=swap" rel="stylesheet">
    <style>
      body{font-family:Vazirmatn,Tahoma,sans-serif;color:#1d2731;margin:32px;line-height:1.8}
      h1{margin:0 0 4px} .sub{color:#667;margin-bottom:24px}
      h2{font-size:17px;border-bottom:2px solid #2a7f86;padding-bottom:6px;display:flex;justify-content:space-between}
      h2 small{font-weight:400;color:#667} table{width:100%;border-collapse:collapse;margin-bottom:20px}
      td{border-bottom:1px solid #e5e5e5;padding:8px 6px;vertical-align:top;font-size:13px}
      td.t{white-space:nowrap;width:110px;color:#2a7f86;font-weight:600} td.c{white-space:nowrap;text-align:left}
      .k{font-size:11px;color:#888;margin-inline-start:6px} .m{color:#667;font-size:12px}
      .total{background:#f4f1ea;border-radius:10px;padding:12px 16px;font-weight:600}
      @media print{body{margin:12mm}}
    </style></head><body>
    <h1>${escapeHtml(block.title)}</h1>
    <div class="sub">${escapeHtml(block.city.name)} · ${toFaDigits(block.days_count)} روز · ${toFaDigits(block.party_size)} نفر — ${escapeHtml(appName)}</div>
    ${days}
    <div class="total">جمع هزینه‌ی تخمینی: ${formatToman(b.total_cost)}${b.total_budget ? ` از بودجه‌ی ${formatToman(b.total_budget)}` : ""}</div>
    <script>window.addEventListener('load',()=>setTimeout(()=>window.print(),400))</script>
    </body></html>`;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.opener = null;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
