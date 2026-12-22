import { test, expect } from "@playwright/test";

test("the local inspection accepts one upload, preserves the current scene on errors and blocks API path forwarding", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lena River Delta" })).toBeVisible();
  const file = page.getByLabel("Choose image");
  await file.setInputFiles("public/scenes/yukon.jpg");
  await expect(page.getByRole("heading", { name: "yukon.jpg" })).toBeVisible();
  await file.setInputFiles({
    name: "wrong.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a raster"),
  });
  await expect(page.getByRole("alert").filter({ hasText: "readable" })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(page.getByRole("heading", { name: "yukon.jpg" })).toBeVisible();
  const invalid = await request.get("/backend/openapi.json");
  expect(invalid.status()).toEqual(404);
  const analyses = await request.post("/backend/api/v2/inspect", {
    headers: { origin: "https://other.example" },
    multipart: { image: "bad" },
  });
  expect(analyses.status()).toBe(403);
});

test("when AI is off, setup provides instructions and no analysis is sent", async ({ page }) => {
  let analyses = 0;
  await page.route("**/backend/ready", (route) =>
    route.fulfill({
      json: { storage: "ready", vision_configured: false, memory_configured: false },
    }),
  );
  await page.route("**/backend/api/v2/analyses", (route) => {
    analyses++;
    return route.abort();
  });
  await page.goto("/");
  await page.getByText("Describe the land cover").click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue("Describe the land cover");
  await page.getByRole("button", { name: "Set up AI analysis" }).click();
  await expect(page.getByRole("dialog")).toContainText("SATQUERY_GROQ_KEY");
  expect(analyses).toBe(0);
});

test("mocked provider result, export, correction and history", async ({ page }) => {
  const id = "869ca305-fe51-4bb6-aadc-9247accdfd1c";
  const result = {
    id,
    created_at: new Date().toISOString(),
    image: { width: 12, height: 16, format: "PNG", sha256: "b".repeat(64) },
    question: "Is there evidence of flooding?",
    answer: "## Observation\nInconclusive from this image.",
    model: "fixture",
    memories_used: 0,
    memory_status: "disabled",
  };
  let answers = 0;
  await page.route("**/backend/ready", (route) =>
    route.fulfill({
      json: { storage: "ready", vision_configured: true, memory_configured: false },
    }),
  );
  await page.route("**/backend/api/v2/analyses", (route) => {
    answers++;
    expect(route.request().postDataBuffer()?.toString("latin1")).toContain(result.question);
    return route.fulfill({ status: 201, json: result });
  });
  await page.route("**/backend/api/v2/analyses/" + id, (route) => route.fulfill({ json: result }));
  await page.route("**/backend/api/v2/analyses/" + id + "/corrections", (route) => {
    expect(route.request().postDataJSON()).toEqual({ text: "Permanent lake" });
    return route.fulfill({ status: 201, json: { id, memory_saved: false } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: result.question }).click();
  expect(answers).toBe(0);
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByRole("dialog")).toContainText("Inconclusive from this image.");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await downloaded).suggestedFilename()).toContain(id);
  await page.getByLabel("Correction", { exact: true }).fill("Permanent lake");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByRole("status")).toContainText("Saved locally");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "History" }).click();
  await page.getByText(id).click();
  await expect(page.getByRole("dialog")).toContainText("Inconclusive from this image.");
  expect(answers).toBe(1);
});

for (const [width, height] of [
  [390, 844],
  [1280, 720],
  [768, 1024],
]) {
  test("workspace fits " + width + " px", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Lena River Delta" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "test-results/screen-" + width + ".png", fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.getByRole("button", { name: "Focus view" }).click();
    await page.getByRole("button", { name: "Exit focus view" }).click();
  });
}
