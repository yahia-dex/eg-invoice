# eg-invoice

A command-line invoice builder for Egypt. Give it a JSON file, get a print-ready A4 page: line items, the taxable base, 14% VAT, the total in Egyptian pounds, and the amount written out in Arabic the way an invoice has to write it.

This is an invoice template and VAT calculator, not an Egyptian Tax Authority e-invoice integration or a compliance guarantee.

Built on [`arab-dev-mcp`](https://github.com/yahia-dex/arab-dev-mcp): `eg_vat` does the tax, `egp_format` formats the pounds, `arabic_number_words` writes the amount in words, `eg_date_format` gives the Arabic and Hijri dates, `arabic_pluralize` counts the lines.

![The invoice page](docs/screenshot.png)

## Install

```bash
git clone https://github.com/yahia-dex/eg-invoice.git
cd eg-invoice
npm install          # pulls arab-dev-mcp from GitHub and builds it
npm link             # optional: puts `eg-invoice` on your PATH
```

Node 20 or newer.

## Use

```bash
eg-invoice examples/invoice.json --out invoice.html
```

```
eg-invoice · فاتورة INV-2026-014
  seller    مكتبة النور للتوريدات
  buyer     مدرسة الأمل الثانوية
  items     3 lines
  subtotal  EGP 1,712.50
  discount  EGP 50.00
  taxable   EGP 1,662.50
  VAT 14%   EGP 232.75
  total     EGP 1,895.25
  words     فقط ألف وثمانمئة وخمسة وتسعون جنيهاً وخمسة وعشرون قرشاً لا غير
  written   invoice.html
```

Open `invoice.html` and print it, or turn it into a PDF with anything that prints (`Ctrl+P` → Save as PDF gives one A4 page). Check the applicable tax treatment for each real transaction.

## The invoice file

```json
{
  "invoiceNumber": "INV-2026-014",
  "date": "2026-12-09",
  "dueDate": "2026-12-24",
  "vatRate": 14,
  "discount": 50,
  "seller": { "name": "مكتبة النور للتوريدات", "address": "...", "taxId": "٥٤٢-١١٨-٩٩٣", "phone": "..." },
  "buyer":  { "name": "مدرسة الأمل الثانوية", "address": "...", "taxId": "٢١٧-٤٤٠-١١٨" },
  "items": [
    { "description": "ورق طباعة A4 وزن ٨٠ جرام", "qty": 10, "unitPrice": 95, "unit": "رزمة" },
    { "description": "حبر طابعة ليزر أسود", "qty": 2, "unitPrice": 250, "unit": "خرطوشة" }
  ],
  "notes": "الدفع خلال ١٥ يوماً من تاريخ الفاتورة."
}
```

`invoiceNumber`, `date`, `seller.name`, `buyer.name` and at least one item are required. `discount` (applied to the whole invoice before tax), `dueDate`, `notes`, `unit`, `phone`, `address` and `taxId` are optional. `vatRate` defaults to 14.

## The numbers

- Each line is `qty × unitPrice`, rounded to piastres, and the subtotal is the sum of those rounded lines. Rounding after the sum would let a page disagree with its own lines.
- The discount comes off the subtotal to give the taxable base.
- VAT is `eg_vat` from arab-dev-mcp: base, VAT and total each rounded to piastres, so the three printed numbers always add up.
- The amount in words is the total, with `فقط` and `لا غير`, and the piastres spelled when there are any.
- Money on the page uses Arabic-Indic digits and Arabic separators (`١٬٨٩٥٫٢٥ ج.م`). `--digits ascii` gives `1,895.25 ج.م` for systems that want Latin digits.

## Options

| Flag | What it does |
| --- | --- |
| `--out <file>` | where to write the page (default `invoice-<number>.html`) |
| `--digits arabic\|ascii` | digits and separators on the page |
| `--rate <percent>` | VAT rate, overriding the file |
| `--json` | print the computed invoice as JSON, write no page |

Exit codes: `0` written, `2` the file is missing something (the message names the field).

The page is one self-contained HTML file with its CSS inline and no network requests, so it survives being emailed or filed.

## Tests

```bash
npm test
```

Eleven tests: the example invoice adds up to the piastre, line totals are rounded before they are summed, a zero and a non-standard VAT rate, the Arabic words and the Hijri date, ASCII digits, six kinds of bad input named by field, the page carrying the right numbers, escaping of invoice text (a `<script>` in a description stays text), the CLI writing the file, `--json`, and a broken file exiting 2.

## License

MIT © 2026 Yahia Reda
