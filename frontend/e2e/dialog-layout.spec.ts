import { chromium, expect, test, type Page } from "@playwright/test"

function layout(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => {
      const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect()
      return { x, y, width, height }
    }
    return {
      header: box(".site-header .frame"), main: box("main"), trigger: box(".account > [data-slot=button]"),
      scrollY: window.scrollY, gutter: window.innerWidth - document.documentElement.clientWidth,
    }
  })
}

for (const width of [1280, 390]) {
  test(`New listing keeps the background stable at ${width}px`, async ({ baseURL }) => {
    const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] })
    try {
      const page = await browser.newPage({ baseURL, viewport: { width, height: 600 } })
      await page.route("**/api/session", (route) => route.fulfill({
        json: { email: "owner@example.com", csrf: "fixture", demo: false },
      }))
      await page.route("**/api/servers/mine", (route) => route.fulfill({ json: { items: [{
        id: 1, host: "atlas.example", port: 7171, name: "Atlas", listing: "atlas", description: "Fixture listing",
        traffic: { impressions: 100, listingClicks: 5, discordClicks: 1, websiteClicks: 2 },
      }] } }))
      await page.goto("/account/listings")
      const trigger = page.getByRole("button", { name: "New listing" })
      await expect(page.getByRole("textbox", { name: "Description" })).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 30))
      const before = await layout(page)
      expect(before.gutter).toBeGreaterThan(0)
      expect(before.scrollY).toBe(30)

      await trigger.click()
      const dialog = page.getByRole("dialog", { name: "Add a server" })
      await expect(dialog.getByRole("textbox", { name: "Description" })).toBeAttached()
      expect(await layout(page)).toEqual(before)

      await page.mouse.move(5, 300)
      await page.mouse.wheel(0, 350)
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await layout(page)).toEqual(before)

      const panel = dialog.locator(".account-dialog")
      const area = (await panel.boundingBox())!
      await page.mouse.move(area.x + area.width / 2, area.y + 80)
      await page.mouse.wheel(0, 350)
      await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
      expect(await layout(page)).toEqual(before)

      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeFocused()
      expect(await layout(page)).toEqual(before)
    } finally {
      await browser.close()
    }
  })
}
