import { expect, test } from "@playwright/test";

for (const mobile of [false, true]) {
  test.describe(mobile ? "mobile navigation" : "desktop navigation", () => {
    test.use({
      viewport: mobile ? { width: 390, height: 700 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });

    test("parents open menus and section links navigate", async ({ page }) => {
      await page.route("**/*.supabase.co/**", (route) => route.fulfill({ json: [] }));
      await page.goto("/settings");
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      const training = nav.getByRole("button", { name: "Training" });
      const workouts = nav.getByRole("button", { name: "Workouts" });

      if (mobile) await training.tap();
      else await training.click();
      await expect(training).toHaveAttribute("aria-expanded", "true");
      await expect(page).toHaveURL(/\/settings$/);
      await expect(page.locator("#topnav-panel-training").getByRole("link", { name: /^Calendar/ })).toBeVisible();

      if (mobile) {
        await training.tap();
        await expect(training).toHaveAttribute("aria-expanded", "false");
        await expect(page).toHaveURL(/\/settings$/);
        await training.tap();
        await expect(training).toHaveAttribute("aria-expanded", "true");
      }

      if (mobile) await workouts.tap();
      else await workouts.click();
      await expect(workouts).toHaveAttribute("aria-expanded", "true");
      await expect(training).toHaveAttribute("aria-expanded", "false");
      await expect(page).toHaveURL(/\/settings$/);

      const legWorkout = page.locator("#topnav-panel-workouts").getByRole("link", { name: /^Leg A workout/ });
      if (mobile) await legWorkout.tap();
      else await legWorkout.click();
      await expect(page).toHaveURL(/\/workouts\/legs-a\/details$/);
      await expect(workouts).toHaveAttribute("aria-expanded", "false");
    });
  });
}
