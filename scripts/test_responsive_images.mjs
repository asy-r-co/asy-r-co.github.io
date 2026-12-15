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
        const heroRequests = [];
        page.on("request", request => {
          if (/hero-architecture[^/]*\\.(avif|webp)$/i.test(new URL(request.url()).pathname)) {
            heroRequests.push(request.url());
          }
        });
        const response = await page.goto(base + pageInfo.route, { waitUntil: "networkidle" });
        if (!response || !response.ok()) {
          throw new Error(`Page returned HTTP ${response?.status() ?? "no response"}`);
        }

        // Verify language-specific sharing metadata and all declared PNG favicon sizes.
        const metadata = await page.evaluate(async () => {
          const meta = (selector) => document.querySelector(selector)?.content ?? "";
          const iconLinks = [...document.querySelectorAll('link[rel="icon"][type="image/png"]')];
          const icons = await Promise.all(iconLinks.map(async (link) => {
            const response = await fetch(link.href);
            if (!response.ok) throw new Error(`Favicon request failed: ${link.href} (${response.status})`);
            const image = new Image();
            image.src = link.href;
            await image.decode();
            return { href: new URL(link.href).pathname, width: image.naturalWidth, height: image.naturalHeight };
          }));
          const manifestUrl = document.querySelector('link[rel="manifest"]')?.href;
          const manifestResponse = manifestUrl ? await fetch(manifestUrl) : null;
          if (!manifestResponse?.ok) throw new Error("Web app manifest is missing or unavailable");
          const manifest = await manifestResponse.json();
          const socialUrl = meta('meta[property="og:image"]');
          // Resolve absolute production metadata paths against the local test server,
          // so tests validate the current branch assets without publishing them.
          const localSocialPath = new URL(socialUrl).pathname;
          const socialResponse = await fetch(localSocialPath);
          if (!socialResponse.ok) throw new Error(`Local social preview request failed: ${localSocialPath} (${socialResponse.status})`);
          const social = new Image();
          social.src = localSocialPath;
          await social.decode();
          return {
            ogImage: socialUrl,
            ogAlt: meta('meta[property="og:image:alt"]'),
            twitterImage: meta('meta[name="twitter:image"]'),
            twitterCard: meta('meta[name="twitter:card"]'),
            icons,
            manifestIcons: manifest.icons ?? [],
            socialWidth: social.naturalWidth,
            socialHeight: social.naturalHeight,
          };
        });
        const expectedPreview = pageInfo.language === "en" ? "social-preview-en.jpg" : "social-preview.jpg";
        if (!metadata.ogImage.endsWith(expectedPreview) || metadata.twitterImage !== metadata.ogImage) {
          throw new Error(`Language-specific social preview metadata is incorrect: ${JSON.stringify(metadata)}`);
        }
        if (metadata.twitterCard !== "summary_large_image" || !metadata.ogAlt) {
          throw new Error("Open Graph/Twitter card metadata is incomplete");
        }
        if (metadata.socialWidth !== 1200 || metadata.socialHeight !== 630) {
          throw new Error(`Social preview must be 1200x630, got ${metadata.socialWidth}x${metadata.socialHeight}`);
        }
        const expectedIconSizes = [16, 32, 48, 128];
        for (const size of expectedIconSizes) {
          if (!metadata.icons.some(icon => icon.width === size && icon.height === size)) {
            throw new Error(`Missing or invalid ${size}x${size} favicon`);
          }
        }
        if (metadata.manifestIcons.length < 4) throw new Error("Manifest does not declare all favicon sizes");
        console.log(`PASS ${pageInfo.language} social preview: ${expectedPreview} (1200x630)`);
        console.log(`PASS ${pageInfo.language} favicons: ${metadata.icons.map(icon => `${icon.width}x${icon.height}`).join(", ")}`);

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
        const initialHeroRequests = [...heroRequests];
        if (initialHeroRequests.length !== 1 || !initialHeroRequests[0].toLowerCase().endsWith(".avif")) {
          throw new Error(`Expected exactly one initial AVIF hero request (no duplicate preload/picture download), got ${JSON.stringify(initialHeroRequests)}`);
        }
        console.log(`PASS ${pageInfo.language} ${viewport.label} single hero network request: ${new URL(initialHeroRequests[0]).pathname.split("/").pop()}`);
        if (selected !== viewport.expected) {
          throw new Error(`Expected ${viewport.expected}, browser selected ${selected}`);
        }
        // naturalWidth is density-corrected; with sizes="100vw" it should match the viewport width.
        if (Math.abs(result.naturalWidth - viewport.expectedNaturalWidth) > 2 || result.renderedWidth < viewport.width - 2) {
          throw new Error(`Image dimensions do not match the srcset descriptor: ${JSON.stringify(result)}`);
        }
        // Exercise the img element's WebP srcset independently, as an AVIF-unsupported browser would.
        const fallback = await page.evaluate(async () => {
          const original = document.querySelector(".hero-image img");
          const fallbackImage = new Image();
          fallbackImage.sizes = original.sizes;
          fallbackImage.srcset = original.srcset;
          fallbackImage.src = original.src;
          await fallbackImage.decode();
          return { currentSrc: fallbackImage.currentSrc, width: fallbackImage.naturalWidth, height: fallbackImage.naturalHeight };
        });
        if (!new URL(fallback.currentSrc).pathname.endsWith(".webp") || fallback.width === 0 || fallback.height === 0) {
          throw new Error(`WebP fallback failed to decode: ${JSON.stringify(fallback)}`);
        }
        console.log(`PASS ${pageInfo.language} ${viewport.label} WebP fallback: ${new URL(fallback.currentSrc).pathname.split("/").pop()}`);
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
