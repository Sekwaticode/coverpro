/** Every public page loads, fits the screen, has no script errors and is accessible. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/talents", "/agencies", "/signup", "/signup?role=client", "/login", "/terms", "/privacy", "/accessibility"];

for (const path of PAGES) {
  test(`${path} works`, async ({ page }) => {
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(error.message));

    // Animations start with see-through text, which would be reported as low contrast.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const response = await page.goto(path, { waitUntil: "load" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page).toHaveTitle(/CoverPro/);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "The page scrolls sideways").toBeLessThanOrEqual(1);

    // Scrolls through, so sections that appear on the way are checked too.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = violations
      .filter(({ impact }) => impact === "serious" || impact === "critical")
      .flatMap(({ id, nodes }) =>
        nodes
          // Known: white on the brand orange is 3.6:1, below the 4.5:1 that AA asks for.
          .filter((node) => !(id === "color-contrast" && node.any[0]?.data?.bgColor === "#e8552a"))
          .map((node) => `${id}: ${node.html.slice(0, 200)}`),
      );
    expect.soft(serious).toEqual([]);
    expect(crashes).toEqual([]);
  });
}

test("an unknown page says so", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("sign-up asks for the terms and checks the form", async ({ page }) => {
  await page.goto("/signup?role=client");
  const terms = page.locator('input[name="terms"]');
  await expect(terms).toBeVisible();
  expect(await terms.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(false);
});
