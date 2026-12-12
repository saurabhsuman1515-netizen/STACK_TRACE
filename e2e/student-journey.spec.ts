import { expect, test } from "@playwright/test";

test("register, onboard, diagnose, review report, open path, and view history", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Test Student");
  await page.getByLabel("Email").fill("student@example.test");
  await page.getByLabel("Password").fill("test-password-123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Full name").fill("Test Student");
  await page.getByLabel("College / university").fill("Example University");
  await page.getByLabel("Degree / branch").fill("Computer Science");
  await page.getByLabel("Current semester").fill("2");
  await page.getByLabel("Learning goals").fill("Understand C fundamentals");
  await page.getByRole("button", { name: "Finish setup" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("link", { name: "Quick diagnose" }).click();
  await page.getByRole("radio", { name: /C Basics/ }).click();
  await page.getByRole("button", { name: /Start diagnosing/ }).click();

  for (let question = 0; question < 5; question++) {
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Submit answer" }).click();
    const report = page.getByRole("button", { name: "See my StackTrace" });
    if (await report.isVisible()) {
      await report.click();
      break;
    }
    const next = page.getByRole("button", { name: /^(Next|See my StackTrace)/ });
    await next.click();
  }

  await expect(page.getByText("Your StackTrace is ready.")).toBeVisible();
  await page.getByRole("link", { name: "Start Fixing My Foundation" }).click();
  await expect(page.getByRole("heading", { name: "Fix your foundation for C Basics" })).toBeVisible();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History & analytics" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Report" })).toBeVisible();
});
