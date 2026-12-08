const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Numbers and IDs read left to right even inside an RTL page. */
const ltr = (value) => `<span class="ltr" dir="ltr">${escapeHtml(value)}</span>`;

/** Everything from the invoice file is user text and gets escaped. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

function partyBlock(title, party) {
  const lines = [
    `<p class="name">${escapeHtml(party.name)}</p>`,
    party.address ? `<p>${escapeHtml(party.address)}</p>` : "",
    party.taxId ? `<p>الرقم الضريبي: ${ltr(party.taxId)}</p>` : "",
    party.phone ? `<p>هاتف: ${ltr(party.phone)}</p>` : "",
  ];
  return `<section class="party"><h2>${title}</h2>${lines.filter(Boolean).join("")}</section>`;
}

const STYLE = `
  :root { --ink: #1b1b1b; --muted: #5d5d5d; --line: #d8d3c8; --accent: #0f5f57; --wash: #f6f4ee; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0; padding: 24px; background: var(--wash); color: var(--ink);
    font-family: "Segoe UI", "Noto Naskh Arabic", Tahoma, system-ui, sans-serif; font-size: 14px; line-height: 1.7;
  }
  .sheet { max-width: 190mm; margin: 0 auto; background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 26px 28px 22px; }
  header { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; border-bottom: 2px solid var(--accent); padding-bottom: 16px; }
  .brand h1 { margin: 0 0 6px; font-size: 22px; color: var(--accent); }
  .brand p { margin: 0; color: var(--muted); font-size: 13px; }
  .doc { text-align: left; min-width: 240px; }
  .kicker { margin: 0 0 8px; font-size: 15px; font-weight: 700; letter-spacing: 0.02em; }
  .doc dl { display: grid; grid-template-columns: auto auto; gap: 2px 12px; margin: 0; font-size: 13px; }
  .doc dt { color: var(--muted); }
  .doc dd { margin: 0; font-weight: 600; text-align: left; font-variant-numeric: tabular-nums; }
  .ltr { unicode-bidi: isolate-override; direction: ltr; }
  .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 18px 0; }
  .party { background: var(--wash); border-radius: 8px; padding: 12px 14px; }
  .party h2 { margin: 0 0 6px; font-size: 13px; color: var(--accent); font-weight: 700; }
  .party p { margin: 0; font-size: 13px; color: var(--muted); }
  .party p.name { color: var(--ink); font-size: 15px; font-weight: 700; }
  table.items { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  table.items th { background: var(--accent); color: #fff; font-size: 13px; font-weight: 600; padding: 9px 10px; text-align: right; }
  table.items th:first-child { border-start-start-radius: 6px; }
  table.items th:last-child { border-start-end-radius: 6px; }
  table.items td { padding: 9px 10px; border-bottom: 1px solid var(--line); font-size: 13px; }
  table.items td.num, table.items th.num { text-align: left; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.items td:first-child { color: var(--muted); }
  table.items tbody tr:nth-child(even) { background: #fbfaf7; }
  .totals { display: grid; grid-template-columns: 1fr 300px; gap: 18px; align-items: start; }
  .words { background: var(--wash); border: 1px dashed var(--line); border-radius: 8px; padding: 12px 14px; font-size: 13px; }
  .words span { display: block; color: var(--muted); font-size: 12px; margin-bottom: 4px; }
  .totals dl { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; font-size: 13px; }
  .totals dt { color: var(--muted); }
  .totals dd { margin: 0; text-align: left; font-variant-numeric: tabular-nums; }
  .totals .grand { border-top: 2px solid var(--accent); padding-top: 8px; margin-top: 4px; font-size: 16px; font-weight: 700; color: var(--accent); }
  .notes { margin-top: 18px; font-size: 13px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 12px; }
  footer { display: flex; justify-content: space-between; gap: 40px; margin-top: 34px; }
  .sig { flex: 1; border-top: 1px solid var(--ink); padding-top: 6px; font-size: 12px; color: var(--muted); text-align: center; }
  @page { size: A4; margin: 12mm; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { border: 0; border-radius: 0; max-width: none; padding: 0; }
  }
`;

/** Render the whole invoice as one self-contained HTML page. */
export function renderInvoice(model) {
  const rows = model.items
    .map(
      (line) => `<tr>
        <td>${escapeHtml(line.indexLabel)}</td>
        <td>${escapeHtml(line.description)}</td>
        <td class="num">${escapeHtml(line.qtyLabel)}</td>
        <td class="num">${escapeHtml(line.unitPriceLabel)}</td>
        <td class="num">${escapeHtml(line.totalLabel)}</td>
      </tr>`,
    )
    .join("\n      ");

  const discountRow = model.discount > 0
    ? `<dt>الخصم</dt><dd>${escapeHtml(model.formatted.discount)}</dd>
        <dt>الوعاء الضريبي</dt><dd>${escapeHtml(model.formatted.taxable)}</dd>`
    : "";

  const notes = model.notes ? `<section class="notes"><strong>ملاحظات:</strong> ${escapeHtml(model.notes)}</section>` : "";
  const due = model.dueDate ? `<dt>تاريخ الاستحقاق</dt><dd>${ltr(model.dueDate)}</dd>` : "";

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>فاتورة ${escapeHtml(model.invoiceNumber)} — ${escapeHtml(model.seller.name)}</title>
<style>${STYLE}</style>
</head>
<body>
<div class="sheet">
  <header>
    <div class="brand">
      <h1>${escapeHtml(model.seller.name)}</h1>
      ${model.seller.address ? `<p>${escapeHtml(model.seller.address)}</p>` : ""}
      ${model.seller.taxId ? `<p>الرقم الضريبي: ${ltr(model.seller.taxId)}</p>` : ""}
      ${model.seller.phone ? `<p>هاتف: ${ltr(model.seller.phone)}</p>` : ""}
    </div>
    <div class="doc">
      <p class="kicker">فاتورة ضريبية</p>
      <dl>
        <dt>رقم الفاتورة</dt><dd>${ltr(model.invoiceNumber)}</dd>
        <dt>التاريخ</dt><dd>${escapeHtml(model.dateLabel)}</dd>
        ${model.hijriLabel ? `<dt>هجري</dt><dd>${escapeHtml(model.hijriLabel)}</dd>` : ""}
        ${due}
      </dl>
    </div>
  </header>

  <div class="parties">
    ${partyBlock("إلى", model.buyer)}
    <section class="party">
      <h2>الملخص</h2>
      <p>${escapeHtml(model.itemCountLabel)}</p>
      <p>ض.ق.م ${escapeHtml(model.vatRateLabel)} على الوعاء الضريبي</p>
      <p>العملة: جنيه مصري</p>
    </section>
  </div>

  <table class="items">
    <thead>
      <tr><th>#</th><th>البيان</th><th class="num">الكمية</th><th class="num">سعر الوحدة</th><th class="num">الإجمالي</th></tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <div class="totals">
    <div class="words"><span>المبلغ كتابةً</span>${escapeHtml(model.words)}</div>
    <dl>
      <dt>الإجمالي</dt><dd>${escapeHtml(model.formatted.subtotal)}</dd>
      ${discountRow}
      <dt>ض.ق.م ${escapeHtml(model.vatRateLabel)}</dt><dd>${escapeHtml(model.formatted.vat)}</dd>
      <dt class="grand">المستحق</dt><dd class="grand">${escapeHtml(model.formatted.total)}</dd>
    </dl>
  </div>

  ${notes}

  <footer>
    <div class="sig">توقيع البائع</div>
    <div class="sig">توقيع المستلم</div>
  </footer>
</div>
</body>
</html>
`;
}
