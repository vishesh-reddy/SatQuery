import { expect, test } from "@playwright/test";

test("inspect a sample locally and explore the image", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lena River Delta" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Sampled red/ }).locator("polygon")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/workspace.png" });
  await page.getByRole("button", { name: "Grid", exact: true }).click();
  await expect(page.getByTestId("grid")).toBeVisible();
  const zoom = page.getByRole("button", { name: "Reset zoom" });
  const before = await zoom.innerText();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoom).not.toHaveText(before);
  await page.getByRole("button", { name: "Sample pixel" }).click();
  await page.locator(".frame").click({ position: { x: 280, y: 300 } });
  await expect(page.getByRole("status")).toContainText(/#[A-F0-9]{6}/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Load Great Exuma" }).click();
  await expect(page.getByRole("heading", { name: "Great Exuma" })).toBeVisible();
  await page.getByRole("button", { name: "View all" }).click();
  await expect(page.getByRole("link", { name: "View NASA source" })).toHaveAttribute(
    "href",
    /great-exuma/,
  );
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
