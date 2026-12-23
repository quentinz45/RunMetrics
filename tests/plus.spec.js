const { test, expect } = require("@playwright/test");
const { PDFDocument } = require("pdf-lib");
const fs = require("node:fs/promises");
const upload = (name, body) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(body),
});
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => {
    throw err;
  });
  await page.goto("/");
});
test("Tableau personnalisable, menus et courbes", async ({ page }) => {
  await page.click("#layoutToggle");
  await page.uncheck('[name="brief"]');
  await page.click("#layout button");
  await page.reload();
  await expect(page.locator(".brief")).toBeHidden();
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 940 });
    for (let i = 6; i <= 12; i++) {
      if (width < 1220) {
        await page.click(".menuToggle");
        await page.click('dialog [data-tool="' + i + '"]');
      } else await page.click('#suite [data-tool="' + i + '"]');
      await expect(page.locator("#workspace")).toBeVisible();
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    }
  }
  await page.click('#suite [data-tool="7"]');
  await page.fill("#loadPlot input", "15");
  await expect(page.locator("#loadPlot .series")).toContainText("Chronique");
});
test("Journal, import CSV, chaussures et persistance", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.runMetrics = JSON.stringify({
      demo: false,
      runs: [
        {
          name: "Sortie test",
          t: 2500,
          km: 8,
          up: 60,
          hr: 145,
          date: "2023-01-11",
        },
      ],
      plans: [],
      goal: 30,
    });
  });
  await page.reload();
  await page.click('#suite [data-tool="7"]');
  await page.click('button:has-text("Remplir mon journal")');
  await page.fill('#well [name="rest"]', "56");
  await page.fill('#well [name="pain"]', "0");
  await page.click("#well .primary");
  await expect(page.locator(".journalRow")).toContainText("56 bpm");
  page.once("dialog", (d) => d.accept());
  await page
    .locator("#workspace input[type=file]")
    .setInputFiles(
      upload(
        "test.csv",
        "date,sommeil,vfc,fc repos\n2022-12-29,7.5,50,59\n2022-12-30,8,52,54",
      ),
    );
  await expect(page.locator(".journalRow")).toHaveCount(3);
  await page.click('#suite [data-tool="10"]');
  await page.click('button:has-text("Ajouter une paire")');
  await page.fill("#newShoe [name=model]", "Route bleue");
  await page.click("#newShoe button");
  await page.click("#workspace .miniRow");
  await page.selectOption("#chooseShoe", "0");
  await page.reload();
  await page.click('#suite [data-tool="10"]');
  await expect(page.locator(".proBar")).toContainText("8 km");
  await page.click('#suite [data-tool="7"]');
  await expect(page.locator(".journalRow")).toHaveCount(3);
});
test("Stratégie GPX et répartition des portions", async ({ page }) => {
  await page.click('#suite [data-tool="9"]');
  await page.click("#workspace .primary");
  await page.fill("#raceForm [name=title]", "Course du lac");
  await page.fill("#raceForm [name=date]", "2030-07-14");
  await page.fill("#raceForm [name=time]", "1:00:00");
  await page.click("#raceForm .primary");
  await page
    .locator("#raceGPX")
    .setInputFiles(
      upload(
        "lac.gpx",
        '<gpx><trk><trkseg><trkpt lat="0" lon="0"><ele>0</ele></trkpt><trkpt lat="0" lon="0.045"><ele>70</ele></trkpt><trkpt lat="0" lon="0.090"><ele>10</ele></trkpt></trkseg></trk></gpx>',
      ),
    );
  await expect(page.locator("#routeStrategy")).toContainText("1:00:00");
  for (const [name, value] of Object.entries({
    grams: 60,
    size: 20,
    fluid: 475,
  }))
    await page.fill("#nutrition [name=" + name + "]", String(value));
  await page.click("#nutrition button");
  await expect(page.locator("#fuel")).toContainText("3 portions");
});
test("Carte et progression en montée", async ({ page }) => {
  await page.click('#suite [data-tool="11"]');
  const width = await page.locator("#mapScale").textContent();
  await page.click("#zoomIn");
  await expect(page.locator("#mapScale")).not.toHaveText(width);
  await page.click("#climbs");
  await expect(page.locator("#climbResults")).toContainText("500 m");
  await page.click('#suite [data-tool="12"]');
  await page.selectOption('[aria-label="Distance de référence"]', "1000");
  await expect(page.locator(".annualCells button").first()).toBeVisible();
  await page.locator(".annualCells button").first().click();
  await expect(page.locator(".weekbar")).toBeVisible();
});
test("Bilan hebdomadaire en PDF local, pagination", async ({ page }) => {
  await page.click('nav [data-page="3"]');
  await page.click('button:has-text("Bilan coach")');
  await page.fill("#recap", "Activité et séance à vélo\n".repeat(65));
  const dl = page.waitForEvent("download");
  await page.click("#weekPDF");
  const file = await dl;
  const pdf = await PDFDocument.load(await fs.readFile(await file.path()));
  expect(pdf.getPageCount()).toBeGreaterThan(1);
});
