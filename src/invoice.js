import { runTool } from "arab-dev-mcp";

/** A problem in the invoice file itself: the user can fix it. */
export class InvoiceError extends Error {}

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function tool(name, args) {
  const result = runTool(name, args);
  if (!result.ok) throw new InvoiceError(`${name} failed: ${result.error}`);
  return result.result;
}

function text(value, field) {
  if (typeof value !== "string" || value.trim() === "") throw new InvoiceError(`${field} is required`);
  return value.trim();
}

function optionalText(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function party(raw, field) {
  if (raw === null || typeof raw !== "object") throw new InvoiceError(`${field} must be an object with at least a name`);
  return {
    name: text(raw.name, `${field}.name`),
    address: optionalText(raw.address),
    taxId: optionalText(raw.taxId),
    phone: optionalText(raw.phone),
  };
}

function item(raw, index) {
  if (raw === null || typeof raw !== "object") throw new InvoiceError(`items[${index}] must be an object`);
  const description = text(raw.description, `items[${index}].description`);
  const qty = Number(raw.qty ?? 1);
  const unitPrice = Number(raw.unitPrice);
  if (!Number.isFinite(qty) || qty <= 0) throw new InvoiceError(`items[${index}].qty must be a number greater than 0`);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new InvoiceError(`items[${index}].unitPrice must be a number of 0 or more`);
  return { description, qty, unitPrice, total: round2(qty * unitPrice), unit: optionalText(raw.unit) };
}

/**
 * Turn the invoice file into every number and every string the page needs.
 * All money goes through arab-dev-mcp: eg_vat for the tax, egp_format for the
 * display, arabic_number_words for the amount written out in Arabic.
 */
export function computeInvoice(raw, options = {}) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new InvoiceError("the invoice file must be a JSON object");
  const rate = options.rate ?? Number(raw.vatRate ?? 14);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new InvoiceError("vatRate must be between 0 and 100");
  const digits = options.digits ?? "arabic";
  if (digits !== "arabic" && digits !== "ascii") throw new InvoiceError('digits must be "arabic" or "ascii"');

  const seller = party(raw.seller, "seller");
  const buyer = party(raw.buyer, "buyer");
  const invoiceNumber = text(raw.invoiceNumber, "invoiceNumber");
  const date = text(raw.date, "date");
  if (Number.isNaN(new Date(date).getTime())) throw new InvoiceError(`date "${date}" is not a date this machine can read`);

  if (!Array.isArray(raw.items) || raw.items.length === 0) throw new InvoiceError("items must be a non-empty array");
  const items = raw.items.map(item);
  const subtotal = round2(items.reduce((sum, line) => sum + line.total, 0));

  const discount = round2(Number(raw.discount ?? 0));
  if (!Number.isFinite(discount) || discount < 0) throw new InvoiceError("discount must be 0 or more");
  if (discount >= subtotal) throw new InvoiceError("discount must be less than the subtotal");

  const taxable = round2(subtotal - discount);
  const tax = tool("eg_vat", { amount: taxable, rate, mode: "add" });
  const total = tax.total;
  const words = tool("arabic_number_words", { amount: total, currency: "EGP", prefix: true, suffix: true, subUnit: true }).words;

  const money = (amount) =>
    tool("egp_format", {
      amount,
      digits,
      decimals: 2,
      style: "symbol",
      thousands: digits === "arabic" ? "\u066C" : ",",
      decimalMark: digits === "arabic" ? "\u066B" : ".",
    }).formatted;
  const plain = (amount) => tool("egp_format", { amount, digits: "ascii", decimals: 2, style: "code", placement: "before" }).formatted;
  const dateInfo = tool("eg_date_format", { date, timezone: "Africa/Cairo", style: "long", arabicDigits: digits === "arabic" });
  const number = (value) => {
    const plainNumber = Number.isInteger(value) ? String(value) : String(round2(value));
    return digits === "arabic" ? tool("arabic_digits", { text: plainNumber, direction: "to_arabic" }).text : plainNumber;
  };

  return {
    seller,
    buyer,
    invoiceNumber,
    date,
    dateLabel: dateInfo.formatted,
    hijriLabel: dateInfo.hijri?.formatted ?? null,
    dueDate: optionalText(raw.dueDate),
    notes: optionalText(raw.notes),
    items: items.map((line, index) => ({
      ...line,
      indexLabel: number(index + 1),
      qtyLabel: `${number(line.qty)}${line.unit ? ` ${line.unit}` : ""}`,
      unitPriceLabel: money(line.unitPrice),
      totalLabel: money(line.total),
    })),
    subtotal,
    discount,
    taxable,
    vatRate: rate,
    vat: tax.vat,
    total,
    words,
    digits,
    vatRateLabel: `${number(rate)}٪`,
    itemCountLabel: `${number(items.length)} ${tool("arabic_pluralize", { count: items.length, one: "بند", two: "بندان", few: "بنود", many: "بنداً" }).word}`,
    formatted: {
      subtotal: money(subtotal),
      discount: money(discount),
      taxable: money(taxable),
      vat: money(tax.vat),
      total: money(total),
    },
    plainTotals: {
      subtotal: plain(subtotal),
      discount: plain(discount),
      taxable: plain(taxable),
      vat: plain(tax.vat),
      total: plain(total),
    },
  };
}
