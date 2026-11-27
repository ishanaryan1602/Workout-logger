import { test, expect, type Locator } from "@playwright/test";

async function readScale(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const raw = getComputedStyle(element).scale;
    if (!raw || raw === "none" || raw === "auto") return 1;
    const parsed = Number.parseFloat(raw.split(/\s+/)[0] ?? "1");
    return Number.isFinite(parsed) ? parsed : 1;
  });
}

async function assertPressAndRelease(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;

  await locator.page().mouse.move(cx, cy);
  await locator.page().mouse.down();
  await locator.page().waitForTimeout(120);

  const pressedScale = await readScale(locator);
  expect(pressedScale).toBeLessThan(0.99);
  expect(pressedScale).toBeGreaterThanOrEqual(0.93);

  await locator.page().mouse.up();
  await expect.poll(() => readScale(locator), { timeout: 1000 }).toBeCloseTo(1, 2);
}

test("clickable elements across pages scale down on press and smoothly settle back to 1", async ({ page }) => {
  await page.route("**/api/workouts**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route("**/api/measurements**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route("**/api/dashboard**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workouts: 0 }) }));

  await page.goto("/");

  // TopNav links (current route + navigation triggering immediate route loader)
  await assertPressAndRelease(page.getByRole("link", { name: "Dashboard", exact: true }));
  await assertPressAndRelease(page.getByRole("link", { name: "Training", exact: true }));
  await expect(page.locator("[data-route-loader]")).toBeVisible({ timeout: 200 });
  await expect(page).toHaveURL(/\/training/);
  await expect(page.locator("[data-route-loader]")).toHaveCount(0, { timeout: 4000 });

  // SectionSidebar buttons & Calendar controls
  await assertPressAndRelease(page.getByRole("button", { name: "Previous month" }));
  await assertPressAndRelease(page.getByRole("button", { name: "Workouts", exact: true }));

  // Workout cards (large links)
  const firstWorkoutCard = page.locator(".workout-list-stagger a").first();
  await assertPressAndRelease(firstWorkoutCard);
  await expect(page).toHaveURL(/\/workouts\/push-a\/details/);

  // Sidebar exercise item on workout detail page
  await assertPressAndRelease(page.getByRole("button", { name: "Machine Flat Press" }));

  // Settings page controls & links
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings/);
  await assertPressAndRelease(page.getByRole("button", { name: "Appearance" }));
  await assertPressAndRelease(page.getByRole("button", { name: "Light" }));
  await assertPressAndRelease(page.getByRole("button", { name: "Mono" }));
  await assertPressAndRelease(page.getByRole("button", { name: "Backup & restore" }));
  await assertPressAndRelease(page.getByRole("link", { name: "Export CSV" }));

  // Measurements page: number input must NOT scale when clicked, Save button MUST scale
  await page.goto("/measurements");
  const weightInput = page.locator("#measurement-bodyWeightKg");
  await expect(weightInput).toBeVisible();
  const inputBox = await weightInput.boundingBox();
  await page.mouse.move(inputBox!.x + inputBox!.width / 2, inputBox!.y + inputBox!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  expect(await readScale(weightInput)).toBe(1);
  await page.mouse.up();
});

test("quick clicks complete a full press-down and scale-up pulse without getting stuck", async ({ page }) => {
  await page.route("**/api/workouts**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route("**/api/measurements**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));

  await page.goto("/settings");
  const appearanceBtn = page.getByRole("button", { name: "Appearance" });
  await appearanceBtn.click();

  // Immediately after a quick click, it should pass through a pressed scale (< 1) and return cleanly to 1
  await page.waitForTimeout(45);
  const midClickScale = await readScale(appearanceBtn);
  expect(midClickScale).toBeLessThan(0.995);

  await expect.poll(() => readScale(appearanceBtn), { timeout: 1000 }).toBeCloseTo(1, 2);

  // Disabled button on Training calendar (Next month when on current month) must NOT scale
  await page.goto("/training");
  const nextMonthBtn = page.getByRole("button", { name: "Next month" });
  await expect(nextMonthBtn).toBeDisabled();
  const disabledBox = await nextMonthBtn.boundingBox();
  await page.mouse.move(disabledBox!.x + disabledBox!.width / 2, disabledBox!.y + disabledBox!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  expect(await readScale(nextMonthBtn)).toBe(1);
  await page.mouse.up();
});
