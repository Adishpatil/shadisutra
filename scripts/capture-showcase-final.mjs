import { chromium } from "playwright";
import { mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";

const BASE_URL = "https://shadishutra.netlify.app";
const OUT_DIR = resolve("linkedin_showcase");

mkdirSync(OUT_DIR, { recursive: true });

async function run() {
  console.log("Starting LinkedIn Showcase Screenshot Automation...");
  const browser = await chromium.launch({ headless: true });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  });

  const page = await context.newPage();

  console.log(`Loading home page ${BASE_URL}...`);
  await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);

  // Progressive scroll to trigger all lazy-loaded images and intersection observers
  console.log("Scrolling through home page to prime all assets...");
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < pageHeight; y += 400) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await page.waitForTimeout(1000);

  // Settle all reveal transitions
  await page.evaluate(() => {
    document.querySelectorAll("[data-reveal]").forEach((el) => {
      el.classList.add("is-visible");
      el.style.opacity = "1";
      el.style.transform = "none";
      el.style.transition = "none";
    });
  });

  // -------------------------------------------------------------
  // 1. Hero: 01_hero.png
  // -------------------------------------------------------------
  console.log("Capturing 01_hero.png (Home Hero Viewport)...");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: join(OUT_DIR, "01_hero.png"),
    fullPage: false,
  });

  // -------------------------------------------------------------
  // 2. Services: 02_services.png & 02_services_event_types.png
  // -------------------------------------------------------------
  console.log("Capturing 02_services.png (Services Section)...");
  // Position "What We Handle" section comfortably in viewport
  // Services section top is ~4495.8px. Scroll to 4425px gives 70px top breathing space.
  await page.evaluate(() => window.scrollTo({ top: 4425, behavior: "instant" }));
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: join(OUT_DIR, "02_services.png"),
    fullPage: false,
  });

  // Also capture the Event Type cards ("Weddings, birthdays and functions") as companion
  console.log("Capturing 02_services_event_types.png (Event Types Cards)...");
  // Event types top is ~2406px. Scroll to 2340px gives 66px top breathing space.
  await page.evaluate(() => window.scrollTo({ top: 2340, behavior: "instant" }));
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: join(OUT_DIR, "02_services_event_types.png"),
    fullPage: false,
  });

  // -------------------------------------------------------------
  // 3. Gallery: 03_gallery.png
  // -------------------------------------------------------------
  console.log("Capturing 03_gallery.png (Portfolio/Gallery Section)...");
  // Gallery top is ~3234px. Scroll to 3180px gives 54px top breathing space above "Our Work".
  await page.evaluate(() => window.scrollTo({ top: 3180, behavior: "instant" }));
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: join(OUT_DIR, "03_gallery.png"),
    fullPage: false,
  });

  // Also capture full element screenshot of the entire 6-image gallery
  const galleryElement = await page.$('[aria-labelledby="recent-work-heading"]');
  if (galleryElement) {
    await galleryElement.screenshot({
      path: join(OUT_DIR, "03_gallery_full.png"),
    });
  }

  // -------------------------------------------------------------
  // 4. Contact: 04_contact.png
  // -------------------------------------------------------------
  console.log("Capturing 04_contact.png (Contact & Enquiry Section)...");
  // Contact heading top is 5842px, submit button ends at 6570px, section ends at 6748px.
  // Scrolling to 5780px frames the heading, WhatsApp/Call buttons, and full form card in 1000px height.
  await page.evaluate(() => window.scrollTo({ top: 5780, behavior: "instant" }));
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: join(OUT_DIR, "04_contact.png"),
    fullPage: false,
  });

  // -------------------------------------------------------------
  // 5. Full Page: 05_fullpage.png
  // -------------------------------------------------------------
  console.log("Capturing 05_fullpage.png (Full-Page Capture)...");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(800);
  await page.screenshot({
    path: join(OUT_DIR, "05_fullpage.png"),
    fullPage: true,
  });

  await browser.close();
  console.log("Capture completed successfully!");
}

run().catch((err) => {
  console.error("Error during showcase capture:", err);
  process.exit(1);
});
