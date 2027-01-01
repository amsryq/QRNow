import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import QRCode from "qrcode";
import sharp from "sharp";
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

test("decodes rotated pink QR and picks DuitNow QR from multi-QR photo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();

  const pinkQr = await QRCode.toBuffer(raw, {
    width: 420,
    margin: 4,
    color: { dark: "#ED2E67", light: "#FFFFFF" },
  });
  const rotatedPink = await sharp(pinkQr)
    .rotate(18, { background: "#F7F8FC" })
    .png()
    .toBuffer();

  await page.locator("input[type=file]").setInputFiles({
    name: "rotated-pink.png",
    mimeType: "image/png",
    buffer: rotatedPink,
  });
  await expect(page.getByText("Save payee", { exact: true })).toBeVisible();
  await page.getByText("Dismiss", { exact: true }).click();

  const decoyQr = await QRCode.toBuffer("https://example.com/wifi", {
    width: 360,
    margin: 2,
  });
  const secondDuitNow = await QRCode.toBuffer(
    payload("merchant-embedded-crc-marker"),
    { width: 360, margin: 2 },
  );
  const multiQr = await sharp({
    create: {
      width: 840,
      height: 440,
      channels: 4,
      background: "#FFFFFF",
    },
  })
    .composite([
      { input: decoyQr, left: 30, top: 40 },
      { input: secondDuitNow, left: 450, top: 40 },
    ])
    .png()
    .toBuffer();

  await page.locator("input[type=file]").setInputFiles({
    name: "multi-qr.png",
    mimeType: "image/png",
    buffer: multiQr,
  });
  await expect(page.getByText("Save payee", { exact: true })).toBeVisible();
  await expect(page.getByText("TEST 6304 MART")).toBeVisible();
});

test("prompts to apply PWA updates and confirms after reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const swListeners = new Map<string, Set<EventListener>>();
    const regListeners = new Map<string, Set<EventListener>>();
    let checkCount = 0;

    const waitingWorker = {
      state: "installed",
      postMessage(msg: { type?: string }) {
        if (msg?.type === "SKIP_WAITING") {
          setTimeout(() => {
            for (const listener of swListeners.get("controllerchange") ?? []) {
              listener(new Event("controllerchange"));
            }
          }, 0);
        }
      },
      addEventListener() {},
      removeEventListener() {},
    };

    const registration: {
      waiting: typeof waitingWorker | null;
      installing: null;
      update: () => Promise<void>;
      addEventListener: (type: string, fn: EventListener) => void;
      removeEventListener: (type: string, fn: EventListener) => void;
    } = {
      waiting: null,
      installing: null,
      async update() {
        checkCount++;
        if (checkCount >= 2) {
          registration.waiting = waitingWorker;
          for (const listener of regListeners.get("updatefound") ?? []) {
            listener(new Event("updatefound"));
          }
        }
      },
      addEventListener(type, fn) {
        const set = regListeners.get(type) ?? new Set<EventListener>();
        set.add(fn);
        regListeners.set(type, set);
      },
      removeEventListener(type, fn) {
        regListeners.get(type)?.delete(fn);
      },
    };

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve(registration),
        register: async () => registration,
        addEventListener(type: string, fn: EventListener) {
          const set = swListeners.get(type) ?? new Set<EventListener>();
          set.add(fn);
          swListeners.set(type, set);
        },
        removeEventListener(type: string, fn: EventListener) {
          swListeners.get(type)?.delete(fn);
        },
      },
    });
  });

  await page.goto("/");
  await expect(page.getByText("No saved QRs yet")).toBeVisible();

  await page.getByTestId("open-settings").click();
  await expect(page.getByText(/Version \d+\.\d+\.\d+/)).toBeVisible();
  await page.getByText("Check for updates").click();
  await expect(page.getByRole("status")).toContainText("latest version");

  await page.getByText("Check for updates").click();
  await expect(
    page.locator(".settings-screen").getByText("Update available"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByTestId("update-banner")).toBeVisible();

  await page.getByRole("button", { name: "Update now" }).click();
  await expect(page.getByRole("status")).toContainText("Updated to version");
  await expect(page.getByTestId("update-banner")).toHaveCount(0);
});

test("in-app browser banner warns and can be dismissed", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 Instagram 350.0.0.0.1",
    });
  });

  await page.goto("/");
  await expect(page.getByTestId("in-app-browser-banner")).toBeVisible();
  await expect(page.getByText("Open in your browser")).toBeVisible();

  await page
    .getByTestId("in-app-browser-banner")
    .getByRole("button", { name: "Close" })
    .click();
  await expect(page.getByTestId("in-app-browser-banner")).toHaveCount(0);
});
