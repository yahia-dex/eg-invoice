import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderInvoice } from "../src/html.js";
import { InvoiceError, computeInvoice } from "../src/invoice.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const examplePath = join(root, "examples/invoice.json");
const cliPath = join(root, "bin/eg-invoice.js");

const example = () => JSON.parse(readFileSync(examplePath, "utf8"));
const cli = (args) => spawnSync(process.execPath, [cliPath, ...args], { encoding: "utf8" });

test("the example invoice adds up: 14% VAT on the taxable base, piastres kept", () => {
  const model = computeInvoice(example());
  assert.equal(model.subtotal, 1712.5);
  assert.equal(model.discount, 50);
  assert.equal(model.taxable, 1662.5);
  assert.equal(model.vat, 232.75);
  assert.equal(model.total, 1895.25);
  assert.equal(model.items[2].total, 262.5, "25 notebooks at 10.50");
});

test("line totals are rounded to piastres before they are added", () => {
  const model = computeInvoice({
    invoiceNumber: "T-1",
    date: "2026-12-09",
    seller: { name: "بائع" },
    buyer: { name: "مشترى" },
    items: [{ description: "بند", qty: 3, unitPrice: 33.333 }],
  });
  assert.equal(model.items[0].total, 100);
  assert.equal(model.subtotal, 100);
  assert.equal(model.vat, 14);
  assert.equal(model.total, 114);
});

test("the total is written out in Arabic the way an invoice writes it", () => {
  const model = computeInvoice(example());
  assert.equal(model.words, "فقط ألف وثمانمئة وخمسة وتسعون جنيهاً وخمسة وعشرون قرشاً لا غير");
  assert.equal(model.vatRateLabel, "١٤٪");
  assert.equal(model.itemCountLabel, "٣ بنود");
  assert.equal(model.formatted.total, "١٬٨٩٥٫٢٥ ج.م");
  assert.equal(model.dateLabel, "الأربعاء، ٩ ديسمبر ٢٠٢٦");
  assert.match(model.hijriLabel, /هـ$/);
});

test("ascii digits are available for accounting systems", () => {
  const model = computeInvoice(example(), { digits: "ascii" });
  assert.equal(model.formatted.total, "1,895.25 ج.م");
  assert.equal(model.vatRateLabel, "14٪");
  assert.equal(model.items[0].indexLabel, "1");
});

test("a different VAT rate is honoured, including zero", () => {
  const zero = computeInvoice(example(), { rate: 0 });
  assert.equal(zero.vat, 0);
  assert.equal(zero.total, 1662.5);
  const five = computeInvoice(example(), { rate: 5 });
  assert.equal(five.vat, 83.13, "1662.50 at 5% is 83.125, rounded to piastres");
});

test("bad input is named, not guessed at", () => {
  const cases = [
    [{ ...example(), seller: { address: "بلا اسم" } }, /seller\.name is required/],
    [{ ...example(), items: [] }, /items must be a non-empty array/],
    [{ ...example(), date: "not a date" }, /is not a date/],
    [{ ...example(), discount: 5000 }, /discount must be less than the subtotal/],
    [{ ...example(), items: [{ description: "بند", qty: 0, unitPrice: 10 }] }, /qty must be a number greater than 0/],
    [{ ...example(), items: [{ description: "بند", qty: 1, unitPrice: -5 }] }, /unitPrice must be a number of 0 or more/],
  ];
  for (const [input, pattern] of cases) {
    assert.throws(() => computeInvoice(input), (error) => error instanceof InvoiceError && pattern.test(error.message));
  }
});

test("the page carries the numbers, the words and the parties", () => {
  const html = renderInvoice(computeInvoice(example()));
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes("INV-2026-014"));
  assert.ok(html.includes("مدرسة الأمل الثانوية"));
  assert.ok(html.includes("مكتبة النور للتوريدات"));
  assert.ok(html.includes("١٬٨٩٥٫٢٥"));
  assert.ok(html.includes("فقط ألف وثمانمئة وخمسة وتسعون جنيهاً وخمسة وعشرون قرشاً لا غير"));
  assert.match(html, /ض\.ق\.م ١٤٪/);
  assert.match(html, /@media print/);
  assert.ok(!/src="https?:/.test(html), "the page pulls nothing from the network");
});

test("IDs and phone numbers are forced left to right so their groups do not flip", () => {
  const html = renderInvoice(computeInvoice(example()));
  assert.match(html, /<span class="ltr" dir="ltr">٥٤٢-١١٨-٩٩٣<\/span>/);
  assert.match(html, /<span class="ltr" dir="ltr">٠٣ ٤٨٦ ١٢٣٤<\/span>/);
  assert.match(html, /unicode-bidi: isolate-override/);
});

test("text from the invoice file is escaped, never injected", () => {
  const invoice = example();
  invoice.items[0].description = "<script>alert('x')</script>";
  invoice.buyer.name = "أحمد & شركاه";
  const html = renderInvoice(computeInvoice(invoice));
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;"));
  assert.ok(html.includes("أحمد &amp; شركاه"));
});

test("the CLI writes the page and prints the summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "eg-invoice-"));
  const out = join(dir, "invoice.html");
  try {
    const { status, stdout } = cli([examplePath, "--out", out]);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /eg-invoice · فاتورة INV-2026-014/);
    assert.match(stdout, /total {5}EGP 1,895\.25/);
    assert.match(stdout, /words {5}فقط ألف وثمانمئة/);
    const html = readFileSync(out, "utf8");
    assert.ok(html.includes("١٬٨٩٥٫٢٥ ج.م"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--json prints the computed invoice instead of a page", () => {
  const { status, stdout } = cli([examplePath, "--json"]);
  assert.equal(status, 0);
  const model = JSON.parse(stdout);
  assert.equal(model.total, 1895.25);
  assert.equal(model.plainTotals.total, "EGP 1,895.25");
  assert.equal(model.items.length, 3);
});

test("a broken file exits 2 with a message", () => {
  const missing = cli([join(root, "examples/nope.json")]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /no such file/);

  const dir = mkdtempSync(join(tmpdir(), "eg-invoice-"));
  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{ nope");
  try {
    const broken = cli([bad]);
    assert.equal(broken.status, 2);
    assert.match(broken.stderr, /is not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.equal(cli(["--nope"]).status, 2);
  assert.equal(cli([]).status, 2);
});
