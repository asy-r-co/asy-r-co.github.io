import { chromium } from "playwright";

const base = "http://127.0.0.1:4173";
const pages = [
  { route: "/", language: "uk" },
  { route: "/en/", language: "en" },
];
// Verify the actual browser candidate and its density-corrected intrinsic size.
const widths = [
  { width: 390, expected: "hero-architecture-640.avif", expectedNaturalWidth: 390, label: "mobile" },
  { width: 900, expected: "hero-architecture-960.avif", expectedNaturalWidth: 900, label: "tablet" },
  { width: 1440, expected: "hero-architecture.avif", expectedNaturalWidth: 1440, label: "desktop" },
];

const browser = await chromium.launch({ headless: true });
let failures = 0;

try {
  for (const pageInfo of pages) {
    for (const viewport of widths) {
      const page = await browser.newPage({
        viewport: { width: viewport.width, height: 900 },
        deviceScaleFactor: 1,
      });
      try {
        const response = await page.goto(base + pageInfo.route, { waitUntil: "networkidle" });
        if (!response || !response.ok()) {
          throw new Error(`Page returned HTTP ${response?.status() ?? "no response"}`);
        }

        const picture = page.locator(".hero-image");
        const avifSource = await picture.locator("source[type=\"image/avif\"]").getAttribute("srcset");
        const webpFallback = await picture.locator("img").getAttribute("srcset");
        if (!avifSource || !webpFallback || !webpFallback.includes(".webp")) throw new Error("AVIF source or WebP fallback is missing");
        const image = page.locator(".hero-image img");
        await image.waitFor({ state: "visible" });
        await image.evaluate((img) => img.decode());
        const result = await image.evaluate((img) => ({
          currentSrc: img.currentSrc,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          renderedWidth: Math.round(img.getBoundingClientRect().width),
        }));

        const selected = new URL(result.currentSrc).pathname.split("/").pop();
        if (selected !== viewport.expected) {
          throw new Error(`Expected ${viewport.expected}, browser selected ${selected}`);
        }
        // naturalWidth is density-corrected; with sizes="100vw" it should match the viewport width.
        if (Math.abs(result.naturalWidth - viewport.expectedNaturalWidth) > 2 || result.renderedWidth < viewport.width - 2) {
          throw new Error(`Image dimensions do not match the srcset descriptor: ${JSON.stringify(result)}`);
        }
        console.log(`PASS ${pageInfo.language} ${viewport.label} (${viewport.width}px): ${selected}, natural ${result.naturalWidth}x${result.naturalHeight}`);
      } catch (error) {
        failures++;
        console.error(`FAIL ${pageInfo.language} ${viewport.label}:`, error.message);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}

if (failures) {
  console.error(`${failures} responsive image check(s) failed.`);
  process.exit(1);
}
console.log("All responsive image checks passed.");
