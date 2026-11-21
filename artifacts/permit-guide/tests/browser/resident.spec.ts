import { expect, test } from "@playwright/test";

test("resident can navigate, preserve a draft and access help without misleading completion", async ({ page }) => {
  await page.route("**/api/intake/check", (route) => route.fulfill({ json: { status: "valid", message: "Clear for a draft, not verified." } }));
  await page.route("**/api/intake/help", (route) => route.fulfill({ json: { answer: "Please confirm current requirements with DOMI." } }));
  await page.goto("/");
  await expect(page.getByTestId("text-poc-banner")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByTestId("input-contactName")).toBeVisible();
  await page.getByTestId("tab-step-project").click();
  const opening = page.getByRole("radio", { name: "Opening", exact: true });
  await opening.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Barricade", exact: true })).toBeChecked();
  await page.getByTestId("input-description").fill("Stage equipment in a 20 ft work area in front of the property.");
  await page.getByTestId("option-applicantRole-Homeowner").click();
  await page.reload();
  await expect(page.getByTestId("input-description")).toHaveValue("Stage equipment in a 20 ft work area in front of the property.");
  await expect(page.getByRole("radio", { name: "Barricade", exact: true })).toBeChecked();
  await page.getByTestId("tab-step-review").click();
  await expect(page.getByTestId("panel-missing")).toBeVisible();
  await page.getByTestId("checkbox-ack").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("button-complete")).toBeDisabled();
  await page.getByTestId("button-open-help").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Question for permit helper" })).toBeFocused();
  const viewport = page.viewportSize()!;
  // Focus arrives before the 250ms entrance animation completes.
  await expect.poll(async () => {
    const box = await page.getByTestId("panel-help").boundingBox();
    return box ? box.y + box.height : Infinity;
  }).toBeLessThanOrEqual(viewport.height);
  const panel = await page.getByTestId("panel-help").boundingBox();
  expect(panel).not.toBeNull();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width);
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(viewport.height);
  await page.getByTestId("input-help").fill("What should I do?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Please confirm current requirements with DOMI.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("panel-help")).not.toBeVisible();
  await page.getByTestId("button-reset").click();
  await page.getByTestId("button-reset-cancel").click();
  await page.getByTestId("tab-step-project").click();
  await expect(page.getByTestId("input-description")).not.toHaveValue("");
});
