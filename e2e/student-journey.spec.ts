import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("landing page lets a visitor try a short diagnosis before signup", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the 60-second walkthrough/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a starting point" })).toBeVisible();
  await page.getByLabel("Branch").fill("Computer Science");
  await page.getByLabel("Current semester").selectOption("4");
  await page.getByRole("button", { name: "Trace AVL Trees" }).click();
  await expect(page.getByText(/AVL Trees → Binary Search Trees/)).toBeVisible();
  await page.getByRole("button", { name: "Try one sample question" }).click();
  await expect(page.getByRole("radiogroup", { name: "Sample Pointers answer" })).toBeVisible();
  await page.getByRole("radio").first().click();
  await page.getByRole("button", { name: "Check sample answer" }).click();
  await expect(page.getByText(/Correct\. One answer|Not quite\./)).toBeVisible();
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await page.getByRole("link", { name: "Back to StackTrace" }).click();
  await page.getByRole("link", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { name: "Terms of use" })).toBeVisible();
  await page.getByRole("link", { name: "Back to StackTrace" }).click();
  await expect(page).toHaveURL("/");
});

test("register, onboard, diagnose, share report, re-test path item, and view history", async ({ page, context }) => {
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
  await page.getByRole("button", { name: "Create read-only link" }).click();
  const shareUrl = await page.getByRole("textbox", { name: "Shareable report link" }).inputValue();
  const sharedPage = await context.newPage();
  await sharedPage.goto(shareUrl);
  await expect(sharedPage.getByText("Shared read-only report")).toBeVisible();
  await expect(sharedPage.getByRole("heading", { name: "C Basics" })).toBeVisible();
  await page.getByRole("button", { name: "Revoke link" }).click();
  await sharedPage.reload();
  await expect(sharedPage.getByText(/revoked/i)).toBeVisible();
  await sharedPage.close();
  await page.getByRole("link", { name: "Start Fixing My Foundation" }).click();
  await expect(page.getByRole("heading", { name: "Fix your foundation for C Basics" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Mark C Basics as completed" }).click();
  await page.getByRole("button", { name: /Re-test C Basics/ }).click();
  await expect(page).toHaveURL(/quick=1/);
  for (let question = 0; question < 3; question++) {
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Submit answer" }).click();
    const completeRetest = page.getByRole("button", { name: "See my StackTrace" });
    if (await completeRetest.isVisible()) {
      await completeRetest.click();
      break;
    }
    await page.getByRole("button", { name: "Next" }).click();
  }
  await expect(page.getByText("Concept re-test complete")).toBeVisible();
  await page.getByRole("link", { name: "Return to learning path" }).click();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History & analytics" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Report" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Knowledge map" }).click();
  await page.getByText("Browse concepts with keyboard").click();
  const pointer = page.getByRole("list", { name: "Knowledge map concepts" }).getByRole("button", { name: /^Pointers/ });
  await pointer.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Pointers details" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Pointers details" })).toHaveCount(0);
  await expect(pointer).toBeFocused();
  await page.getByRole("link", { name: "Settings" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const download = await downloadPromise;
  const exportPath = await download.path();
  expect(exportPath).not.toBeNull();
  const exported = JSON.parse(await readFile(exportPath!, "utf8"));
  expect(exported.format).toBe("stacktrace-user-data-v1");
  expect(exported.sessions.length).toBeGreaterThan(0);
  await page.evaluate(() => localStorage.setItem("stacktrace-pending-answer:stale", "{}"));
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Type DELETE to confirm.").fill("DELETE");
  await page.getByRole("button", { name: "Permanently delete" }).click();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => localStorage.getItem("stacktrace-demo-v1"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("stacktrace-pending-answer:stale"))).toBeNull();
});
