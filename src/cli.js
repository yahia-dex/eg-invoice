import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { renderInvoice } from "./html.js";
import { InvoiceError, computeInvoice } from "./invoice.js";

const VERSION = "1.0.0";

const HELP = `eg-invoice — build an Egyptian invoice from a JSON file

Usage
  eg-invoice <invoice.json> [--out invoice.html] [options]

Options
  --out <file>        where to write the HTML page (default: invoice-<number>.html)
  --digits <system>   arabic (default, ١٢٣٫٤٥) or ascii (123.45) for the money on the page
  --rate <percent>    VAT rate (default: vatRate in the file, or 14)
  --json              print the computed invoice as JSON instead of writing a page
  -h, --help          this text
  -v, --version       print the version

The invoice file
  {
    "invoiceNumber": "INV-2026-014",
    "date": "2026-12-09",
    "dueDate": "2026-12-24",
    "discount": 50,
    "vatRate": 14,
    "seller": { "name": "...", "address": "...", "taxId": "...", "phone": "..." },
    "buyer":  { "name": "...", "address": "...", "taxId": "..." },
    "items": [ { "description": "ورق طباعة", "qty": 10, "unitPrice": 95, "unit": "رزمة" } ],
    "notes": "الدفع خلال ١٥ يوماً"
  }

Exit codes
  0  invoice written        2  the file is wrong or missing something
`;

function parseArgs(argv) {
  const options = { file: null, out: null, digits: null, rate: null, json: false, help: false, version: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith("--")) throw new InvoiceError(`${arg} needs a value`);
      index++;
      return next;
    };
    switch (arg) {
      case "--out": options.out = value(); break;
      case "--digits": options.digits = value(); break;
      case "--rate": options.rate = Number(value()); break;
      case "--json": options.json = true; break;
      case "-h": case "--help": options.help = true; break;
      case "-v": case "--version": options.version = true; break;
      default:
        if (arg.startsWith("-")) throw new InvoiceError(`unknown option ${arg} (try --help)`);
        if (options.file !== null) throw new InvoiceError(`one invoice file at a time, got "${options.file}" and "${arg}"`);
        options.file = arg;
    }
  }
  if (options.rate !== null && !Number.isFinite(options.rate)) throw new InvoiceError("--rate needs a number");
  return options;
}

function readInvoice(path) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new InvoiceError(`cannot read ${path}: no such file`);
    throw new InvoiceError(`cannot read ${path}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new InvoiceError(`${path} is not valid JSON: ${error.message}`);
  }
}

export function run(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof InvoiceError) {
      console.error(`eg-invoice: ${error.message}`);
      return 2;
    }
    throw error;
  }
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  if (options.version) {
    console.log(VERSION);
    return 0;
  }
  if (options.file === null) {
    console.error(`eg-invoice: no invoice file given\n\n${HELP}`);
    return 2;
  }

  try {
    const model = computeInvoice(readInvoice(options.file), {
      ...(options.digits ? { digits: options.digits } : {}),
      ...(options.rate !== null ? { rate: options.rate } : {}),
    });

    if (options.json) {
      console.log(JSON.stringify(model, null, 2));
      return 0;
    }

    const out = options.out ?? `invoice-${model.invoiceNumber.replace(/[^\w.-]+/g, "-")}.html`;
    writeFileSync(out, renderInvoice(model), "utf8");

    const rows = [
      ["seller", model.seller.name],
      ["buyer", model.buyer.name],
      ["items", `${model.items.length} line${model.items.length === 1 ? "" : "s"}`],
      ["subtotal", model.plainTotals.subtotal],
      ...(model.discount > 0 ? [["discount", model.plainTotals.discount], ["taxable", model.plainTotals.taxable]] : []),
      [`VAT ${model.vatRate}%`, model.plainTotals.vat],
      ["total", model.plainTotals.total],
      ["words", model.words],
      ["written", out],
    ];
    const width = Math.max(...rows.map(([label]) => label.length));
    console.log([`eg-invoice · فاتورة ${model.invoiceNumber}`, ...rows.map(([label, value]) => `  ${label.padEnd(width)}  ${value}`)].join("\n"));
    return 0;
  } catch (error) {
    if (error instanceof InvoiceError) {
      console.error(`eg-invoice: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
