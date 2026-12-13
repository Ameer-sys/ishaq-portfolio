/*
  Quick browser check for the portfolio.

    npx http-server -p 4173 .        (or: python -m http.server 4173)
    node scripts/verify-browser.cjs

  Set CHROME_PATH to use an installed Chrome instead of Playwright's Chromium.
  Exits with code 1 if anything fails.
*/
const { chromium } = require("playwright");

const baseUrl = process.env.PORTFOLIO_URL || "http://127.0.0.1:4173/";
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844, isMobile: true, hasTouch: true },
];

(async () => {
  const browser = await chromium.launch(launchOptions);
  const failures = [];

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: Boolean(vp.isMobile),
      hasTouch: Boolean(vp.hasTouch),
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    page.on("requestfailed", (request) => {
      if (request.url().startsWith(baseUrl)) errors.push(`Failed to load ${request.url()}`);
    });

    await page.goto(baseUrl, { waitUntil: "load" });
    await page.evaluate(() => document.querySelectorAll("img[loading=lazy]").forEach((img) => (img.loading = "eager")));
    await page.waitForLoadState("networkidle");

    const report = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      projects: window.portfolioData.projects.length,
      cards: document.querySelectorAll("#projectGrid .card").length,
      skills: document.querySelectorAll(".slot").length,
      brokenImages: [...document.images].filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src),
      missingTargets: [...document.querySelectorAll('a[href^="#"]')]
        .map((a) => a.getAttribute("href"))
        .filter((href) => href.length > 1 && !document.querySelector(href)),
    }));

    if (report.overflow > 0) failures.push(`${vp.name}: page is ${report.overflow}px wider than the screen`);
    if (report.cards !== report.projects) failures.push(`${vp.name}: ${report.cards} cards for ${report.projects} projects`);
    if (report.brokenImages.length) failures.push(`${vp.name}: broken images ${report.brokenImages.join(", ")}`);
    if (report.missingTargets.length) failures.push(`${vp.name}: links to missing sections ${report.missingTargets.join(", ")}`);

    await page.locator("#featuredProjects .card-link").first().click();
    if (!(await page.evaluate(() => document.querySelector("#projectDialog").open))) {
      failures.push(`${vp.name}: project dialog did not open`);
    }
    await page.keyboard.press("Escape");

    if (errors.length) failures.push(`${vp.name}: ${errors.join(" | ")}`);
    console.log(`${vp.name}: ${report.projects} projects, ${report.skills} skills, overflow ${report.overflow}px`);
    await context.close();
  }

  await browser.close();
  if (failures.length) {
    console.error("\nFailed:\n- " + failures.join("\n- "));
    process.exit(1);
  }
  console.log("\nAll checks passed.");
})();
