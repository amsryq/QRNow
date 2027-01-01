import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import QRCode from "qrcode";
import cases from "../tests/fixtures/qr-cases.json" with { type: "json" };
import { fixtureDirectory } from "../tests/fixtures/directory";

function payload(id: string) {
  const item = cases.find((entry) => entry.id === id);
  if (!item) {
    throw Error(id);
  }
  return item.raw;
}

const raw = payload("personal");

async function photo(page: Page, data: string) {
  await page.locator("input[type=file]").setInputFiles({
    name: "fixture.png",
    mimeType: "image/png",
    buffer: await QRCode.toBuffer(data, { width: 640 }),
  });
}

test("save, reopen offline, detect duplicates and delete", async ({
  page,
  context,
}, info) => {
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("empty.png"),
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await photo(page, raw);
  await page.getByText("Save payee", { exact: true }).click();
  await expect(page.getByText("Save image")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("qr.png"),
  });
  const download = page.waitForEvent("download");
  await page.getByText("Save image").click();
  const path = await (await download).path();
  await expect(page.locator(".qr-heading-subtitle")).toContainText("Used");
  await page.getByRole("button", { name: "Add to favorites" }).click();
  await expect(
    page.getByRole("button", { name: "Remove from favorites" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText("favorites");
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Favorites")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("saved.png"),
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "QRNow.png",
    mimeType: "image/png",
    buffer: await readFile(path),
  });
  await expect(page.getByText("Already saved")).toBeVisible();
  await page.getByTestId("open-delete-qr").click();
  await page
    .getByRole("dialog", { name: "Delete QR?" })
    .getByRole("button", { name: "Delete QR" })
    .click();
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  await context.setOffline(false);
});

test("fixed amounts cannot be saved", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  await photo(page, payload("static-with-amount"));
  await expect(page.getByText(/includes an amount/)).toBeVisible();
  await expect(page.getByText("Save payee")).toHaveCount(0);
});

test("private search stays local and changed donations disappear", async ({
  page,
  context,
}, info) => {
  const [listing] = (
    await fixtureDirectory.search(
      { query: "", group: "All", state: "", page: 1 },
      new AbortController().signal,
    )
  ).items;
  let requests = 0;
  await context.route("**/api/institutions?*", (route) => {
    expect(route.request().url()).not.toContain("private");
    requests++;
    return route.fulfill({
      json: {
        institutions: [
          {
            ...listing,
            id: 1,
            slug: "qrnow-test-0",
            category: "masjid",
            qrContent: requests < 3 ? raw : "",
          },
        ],
        pagination: { page: 1, hasMore: false },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("searchbox").fill("private");
  expect(requests).toBe(0);
  await page.getByText("Charity", { exact: true }).click();
  await page.getByText(listing.name).click();
  await expect(page.getByTestId("public-qr").locator("img").first()).toBeVisible();
  const bookmarkSwitch = page.getByRole("switch", { name: "Bookmark" });
  await expect(bookmarkSwitch).toHaveAttribute("aria-checked", "false");
  await bookmarkSwitch.click();
  await expect(bookmarkSwitch).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("charity.png"),
  });
  await page.getByText(listing.name).click();
  await expect(page.getByText(/Details may have changed/)).toBeVisible();
  await expect(page.getByTestId("public-qr")).toHaveCount(0);
});

test("an older tab cannot overwrite newer scans", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByText("No saved QRs yet")).toBeVisible();
  await photo(page, raw);
  await expect(page.getByText("Save payee", { exact: true })).toBeVisible();
  await photo(other, raw);
  await expect(other.getByText(/Reload to reopen/)).toBeVisible();
  await other.reload();
  await expect(other.getByText("1 scan needs review")).toBeVisible();
});

test("add another QR to a payee, switch cards and change language", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();
  await photo(page, raw);
  await page.getByText("Save payee", { exact: true }).click();
  await page.getByText("Add another QR").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Choose photo").click();
  await (
    await chooser
  ).setFiles({
    name: "second.png",
    mimeType: "image/png",
    buffer: await QRCode.toBuffer(payload("merchant-embedded-crc-marker"), {
      width: 640,
    }),
  });
  await page.getByText("Save payee", { exact: true }).click();
  await expect(
    page.locator(".qr-heading-subtitle", { hasText: "TEST 6304 MART" }),
  ).toBeVisible();
  const deck = page.locator(".qr-deck");
  const bounds = await deck.boundingBox();
  if (!bounds) {
    throw Error("No QR deck");
  }
  await page.mouse.move(bounds.x + bounds.width - 20, bounds.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 20, bounds.y + 120, { steps: 10 });
  await page.mouse.up();
  await expect(
    page.locator(".qr-heading-subtitle", { hasText: "TEST ONLY" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByTestId("multi-qr-payee").click();
  await expect(page.getByText("Save image")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("settings.png"),
  });
  await page.getByRole("button", { name: "Bahasa Melayu" }).click();
  await page.reload();
  await expect(page.getByText("Disimpan", { exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});
