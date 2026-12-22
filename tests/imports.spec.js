const { test, expect } = require("@playwright/test");
const { FitEncoder, FitBaseType: T } = require("fit-file-parser/encoder");
const { zipSync } = require("fflate");
function session() {
  const enc = new FitEncoder();
  enc.writeMessage(
    18,
    [
      [
        2,
        4,
        T.Uint32,
        FitEncoder.toFitTimestamp(new Date("2024-06-02T10:00:00Z")),
      ],
      [5, 1, T.Enum, 1],
      [8, 4, T.Uint32, 3000000],
      [9, 4, T.Uint32, 1000000],
      [16, 1, T.Uint8, 155],
      [22, 2, T.Uint16, 122],
    ].map(([number, size, baseType, value]) => ({
      number,
      size,
      baseType,
      value,
    })),
  );
  return enc.close();
}
const csv = `Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Moving Time,Distance,Elevation Gain,Average Heart Rate
1,"Jun 2, 2024, 10:00:00 AM","Sortie, lac",Run,3050,10,3000,10000,120,155
2,"Jun 3, 2024, 10:00:00 AM",Vélo,Ride,2700,20,2700,20000,45,120`;
function calendar(name) {
  return `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:coach-42
DTSTART:20240602T090000
DTEND:20240602T100000
SUMMARY:${name}
DESCRIPTION:20 minutes en endurance
END:VEVENT
END:VCALENDAR`;
}
const file = (name, text) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(text),
});
const state = (page) =>
  page.evaluate(() => JSON.parse(localStorage.runMetrics));
async function upload(page, source, name, content) {
  await page.locator(".top button").first().click();
  await page.locator(".sources button").nth(source).click();
  await page.locator("#imports").setInputFiles(file(name, content));
  await expect(page.locator("#preview")).toContainText("séance(s)");
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => {
    throw err;
  });
  await page.goto("/");
  await expect(page.locator(".next:not(.raceNext)")).toBeVisible();
});
test("Garmin FIT, ZIP, puis Strava en doublon", async ({ page }) => {
  await upload(page, 1, "export.zip", zipSync({ "activity.fit": session() }));
  await page.click("#apply");
  expect((await state(page)).runs[0]).toMatchObject({
    km: 10,
    t: 3000,
    up: 122,
    hr: 155,
    date: "2024-06-02",
  });
  await upload(page, 1, "course.fit", session());
  await expect(page.locator("#apply")).toBeDisabled();
  await page.keyboard.press("Escape");
  await upload(page, 0, "activities.csv", csv);
  await expect(page.locator("#apply")).toBeDisabled();
  await expect(page.locator(".choice")).toHaveCount(1);
});
test("Strava, Nolio, ressenti et bilan", async ({ page }) => {
  await upload(page, 0, "activities.csv", csv);
  await page.click("#apply");
  await page.click(".row");
  await page.getByText("Modifier", { exact: true }).click();
  await page.fill("[name=rpe]", "7");
  await page.fill("[name=note]", "Bonnes jambes");
  await page.click("#entry button");
  for (const name of ["Tempo", "Seuil"]) {
    await upload(page, 2, "nolio.ics", calendar(name));
    await page.click("#apply");
    await expect(page.locator(".weekstats")).toContainText("1 / 1");
    await expect(page.locator(".slot")).toContainText(name);
  }
  expect((await state(page)).plans).toHaveLength(1);
  await page.getByText("Bilan coach").click();
  const text = await page.locator("#recap").inputValue();
  expect(text).toContain("effort 7/10");
  expect(text).toContain("Bonnes jambes");
  expect(text).toContain("155 bpm");
  await page.reload();
  await expect(page.locator(".row")).toHaveCount(1);
});
test("TCX et CSV français", async ({ page }) => {
  await upload(
    page,
    1,
    "run.tcx",
    '<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2024-03-01T10:00:00Z</Id><Lap><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><AverageHeartRateBpm><Value>143</Value></AverageHeartRateBpm></Lap></Activity></Activities></TrainingCenterDatabase>',
  );
  await page.click("#apply");
  expect((await state(page)).runs[0]).toMatchObject({
    t: 1800,
    km: 5,
    hr: 143,
  });
  await upload(
    page,
    0,
    "activities.csv",
    "Date de l’activité;Type d’activité;Nom de l’activité;Distance;Temps écoulé\n12 févr. 2024;Course à pied;Essai;5,2;00:25:00",
  );
  await page.click("#apply");
  expect((await state(page)).runs[1]).toMatchObject({
    date: "2024-02-12",
    km: 5.2,
    t: 1500,
  });
});
test("Saisie et association manuelle, sauvegarde ancienne", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await page.click(".profile");
  const date = await page.evaluate(() => ago(0));
  const rows = [5, 8].map((km) => ({
    name: "Test",
    date,
    km,
    t: km * 300,
    up: 0,
  }));
  await page
    .locator("dialog input[type=file]")
    .setInputFiles(file("old.json", JSON.stringify(rows)));
  await page.click("nav button:last-child");
  await page.click(".top .primary");
  await page.fill("#plan [name=title]", "Seuil");
  await page.selectOption("#plan select", { index: 3 });
  await page.click("#plan button");
  await expect(page.locator(".weekstats")).toContainText("1 / 1");
  await expect(page.locator(".slot").first()).toContainText("8 km");
});
test("Mobile et bureau", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 810 });
    for (const i of [0, 1, 2, 3, 4, 5]) {
      await page.locator("nav button").nth(i).click();
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    }
  }
});
test("CSV Garmin métrique et réimport GPX", async ({ page }) => {
  await upload(
    page,
    1,
    "Activities.csv",
    'Type d’activité,Date,Favori,Titre,Distance,Calories,Durée,Fréquence cardiaque moyenne,Ascension totale\nCourse à pied,2024-06-02 12:00:00,false,Bois,"5,56",380,00:30:00,153,43',
  );
  await page.click("#apply");
  expect((await state(page)).runs[0]).toMatchObject({
    name: "Bois",
    t: 1800,
    km: 5.56,
    up: 43,
    hr: 153,
  });
  await upload(
    page,
    0,
    "run.gpx",
    '<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="45" lon="2"><time>2024-06-02T10:00:00Z</time></trkpt><trkpt lat="45.05" lon="2"><time>2024-06-02T10:30:00Z</time></trkpt></trkseg></trk></gpx>',
  );
  await expect(page.locator("#apply")).toBeDisabled();
});
test("Import invalide et calendrier sans heure", async ({ page }) => {
  await page.locator(".top button").first().click();
  await page.locator("#imports").setInputFiles(file("vide.csv", "xxx"));
  await expect(page.locator(".warn")).toBeVisible();
  await expect(page.locator("#apply")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await upload(
    page,
    2,
    "plan.ics",
    calendar("Endurance")
      .replace("DTSTART:20240602T090000", "DTSTART;VALUE=DATE:20240602")
      .replace("DTEND:20240602T100000", "DTEND;VALUE=DATE:20240603"),
  );
  await page.click("#apply");
  expect((await state(page)).plans[0]).toMatchObject({
    date: "2024-06-02",
    t: 0,
  });
});
test("Tracé lié aux courbes, zones et temps de passage", async ({ page }) => {
  await page.click(".latest");
  await expect(page.locator("#bins .zoneLine")).toHaveCount(5);
  await expect(page.locator(".splitRow")).toHaveCount(11);
  const x = await page.locator("#pin").getAttribute("cx");
  await page.locator(".sensorPlot input").fill("120");
  await expect(page.locator("#pin")).not.toHaveAttribute("cx", x);
  await page.locator(".sensorPlot select").selectOption({ label: "Allure" });
  await expect(page.locator("#reading")).toContainText("/km");
  await page.fill("#zones input", "185");
  await page.click("#zones button");
  expect((await state(page)).maxHr).toBe(185);
});
test("Sélection d'une semaine, recherche et comparaison", async ({ page }) => {
  await page.click('[data-page="4"]');
  await page.locator(".weekBars button").first().click();
  await expect(page.locator(".weekBars button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.click('[data-page="1"]');
  await page.fill("#findRun", "fractionne");
  await page.locator(".pick").first().check();
  await page.locator(".pick").nth(1).check();
  await page.click("#compareRuns");
  await expect(page.locator(".duel")).toContainText("Fractionné");
});
test("Objectif, prédiction et persistance", async ({ page }) => {
  await page.click(".raceNext");
  await page.fill("#raceForm [name=title]", "Mon 10 km");
  await page.fill("#raceForm [name=date]", "2030-01-05");
  await page.fill("#raceForm [name=time]", "0:50:00");
  await page.click("#raceForm .primary");
  await page.reload();
  await expect(page.locator(".raceNext")).toContainText("5:00 /km");
  await page.click(".raceNext");
  await page.click(".racePanel summary");
  await expect(page.locator(".racePanel .passage").last()).toContainText(
    "50:00",
  );
  await page.fill("#predictor [name=time]", "0:40:00");
  await page.click("#predictor button");
  await expect(page.locator("#estimates .passage").nth(1)).toContainText(
    "40:00",
  );
});
test("Studio · duels, passages, endurance et sélection des tours", async ({
  page,
}) => {
  await page.click('[data-page="5"]');
  await expect(page.locator("#rGap")).toBeVisible();
  await page.fill("#labPace", "4:00");
  await page.press("#labPace", "Tab");
  await expect(page.locator("#rGap")).toContainText("retard");
  await page.selectOption("#courseB", "1");
  await expect(page.locator("#labPace")).toBeHidden();
  await page.click("#playRace");
  await expect(page.locator("#playRace")).toHaveText("Pause");
  await page.click("#playRace");
  await page.fill("#position", "4000");
  await expect(page.locator("#rDistance")).toContainText("km");
  await page.click('button[data-jump="1000"]');
  await expect(page.locator("#rDistance")).toHaveText("1 km");
  const tabs = page.locator(".labNav button");
  await tabs.nth(1).click();
  await page.locator(".recordStrip button").nth(5).click();
  await expect(page.locator(".personalBest")).toContainText("5 km");
  await page.locator(".leaderRow").first().click();
  await expect(
    page.getByText("Meilleurs passages de cette sortie"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await tabs.nth(2).click();
  await page.selectOption("#hrStudy [name=band]", "15");
  await page.click("#hrStudy button");
  await expect(page.locator(".scatter")).toBeVisible();
  await tabs.nth(3).click();
  await page.selectOption("#courseA", "1");
  await page.click('[data-rep="odd"]');
  await expect(page.locator("#reps input:checked")).toHaveCount(6);
  await page.click("#shareReps");
  await expect(page.locator("#labReport")).toHaveValue(/1, 3, 5, 7, 9, 11/);
});
test("Activités de plusieurs années et études rétrospectives", async ({
  page,
}) => {
  await page.click('[data-page="5"]');
  await page.locator(".labNav button").nth(1).click();
  await expect(page.locator("#recordYear")).toHaveValue("");
  await page.selectOption("#recordYear", { index: 1 });
  await page.locator(".labNav button").nth(2).click();
  await page.fill("#hrStudy [name=until]", "2018-12-31");
  await page.selectOption("#hrStudy [name=period]", "365");
  await page.click("#hrStudy button");
  await expect(page.locator(".periods")).toContainText("2017");
  await page.evaluate(
    () =>
      (localStorage.runMetrics = JSON.stringify({
        demo: false,
        goal: 30,
        plans: [],
        runs: [
          {
            id: "a",
            name: "Ancienne",
            date: "2009-01-03",
            km: 10,
            t: 3000,
            up: 0,
          },
          {
            id: "b",
            name: "Récente",
            date: "2023-02-11",
            km: 8,
            t: 2700,
            up: 32,
          },
        ],
      })),
  );
  await page.reload();
  await page.click('[data-page="1"]');
  await page.selectOption("#sort", "oldest");
  await expect(page.locator("#results .row").first()).toContainText("Ancienne");
  await page.selectOption("#yearFilter", "2009");
  await expect(page.locator("#results .row")).toHaveCount(1);
  await expect(page.locator("#from")).toHaveValue("2009-01-01");
  await page.selectOption("#yearFilter", "");
  await expect(page.locator("#results .row")).toHaveCount(2);
});
