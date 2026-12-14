import fs from "node:fs";
import path from "node:path";

const directory = process.argv[2] ?? "lighthouse-reports";
const files = fs.readdirSync(directory).filter((name) => name.endsWith(".json")).sort();
if (files.length !== 4) {
  throw new Error(`Expected 4 Lighthouse reports, found ${files.length}`);
}

const categories = ["performance", "accessibility", "best-practices", "seo"];
const rows = [];
for (const file of files) {
  const report = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8"));
  const scores = Object.fromEntries(categories.map((key) => [
    key,
    report.categories?.[key]?.score == null ? "n/a" : Math.round(report.categories[key].score * 100),
  ]));
  const audits = report.audits ?? {};
  rows.push({
    report: file.replace(".json", ""),
    ...scores,
    lcp_ms: audits["largest-contentful-paint"]?.numericValue ?? null,
    cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
    inp_ms: audits["interaction-to-next-paint"]?.numericValue ?? null,
    total_byte_weight: audits["total-byte-weight"]?.numericValue ?? null,
  });
}
console.log("Lighthouse audit summary (scores out of 100):");
console.table(rows);
console.log("Full JSON reports are uploaded as the lighthouse-reports workflow artifact.");
