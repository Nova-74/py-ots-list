import { expect, test, type Page } from "@playwright/test"

const password = "Atlas reliable password 2026!"
const email = "atlas-browser@example.com"

async function credentials(page: Page, secret: string) {
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(secret)
}

test("register, verify and manage a listing, filter, chart and recover an account", async ({ page, request }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Open Tibia servers" })).toBeVisible()
  await expect(page.locator(".header-row")).toHaveCSS("display", "flex")
  await expect(page.locator('[data-slot="prompt-box"]')).toHaveCSS("display", "flex")
  await expect(page.locator("header").getByRole("button", { name: "Sign in" })).toBeVisible()
  await expect(page.locator("header").getByRole("button", { name: "Sign up" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Add a server" })).toHaveCount(0)
  const signUpTrigger = page.locator("header").getByRole("button", { name: "Sign up" })
  await signUpTrigger.click()
  const signUp = page.getByRole("dialog", { name: "Sign up" })
  await expect(signUp).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await page.keyboard.press("Escape")
  await expect(signUp).toBeHidden()
  await expect(signUpTrigger).toBeFocused()
  await signUpTrigger.click()
  if (process.env.OTS_CAPTURE === "1") await page.screenshot({ path: "../.impeccable/review/signup.png", fullPage: true })
  await credentials(page, password)
  await signUp.getByRole("button", { name: "Sign up", exact: true }).click()
  await page.getByRole("link", { name: "My listings" }).click()
  await page.getByRole("button", { name: "New listing" }).click()
  await expect(page.getByRole("dialog", { name: "Add a server" })).toBeVisible()
  await page.getByLabel("Status host").fill("offline.example")
  await page.getByRole("button", { name: "Check and publish" }).click()
  await expect(page.getByRole("alert")).toContainText("did not respond")
  await page.getByLabel("Status host").fill("atlas.example")
  await page.getByLabel("Discord invite (optional)").fill("https://discord.gg/atlas-fixture")
  await page.getByLabel("Status port").fill("23151")
  await page.getByRole("dialog").getByLabel("PvP type").selectOption("open")
  await page.getByLabel("Description").fill("A browser-test fixture")
  await page.getByRole("button", { name: "Check and publish" }).click()
  const detailTitle = page.locator('[data-slot="page-header"]')
  await expect(detailTitle.getByRole("heading", { name: "Atlas Test World" })).toBeVisible()
  await expect(detailTitle.getByRole("link", { name: "Back to directory" })).toBeVisible()
  await expect(detailTitle).toHaveCSS("margin-bottom", "24px")
  await expect(page.getByText("atlas.example:23151")).toBeVisible()
  await expect(page.getByText(/Successful samples: 1/)).toBeVisible()
  await expect(page.locator(".recharts-line-dot")).toBeVisible()
  if (process.env.OTS_CAPTURE === "1") await page.screenshot({ path: "../.impeccable/review/detail.png", fullPage: true })
  await page.getByRole("button", { name: "7d" }).click()
  await expect(page.getByText("Hourly peaks")).toBeVisible()
  await page.getByRole("link", { name: "Back to directory" }).click()
  await expect(page.locator('[data-slot="prompt-box"]')).toBeVisible()
  await expect(page.getByRole("button", { name: "Advanced search" })).toHaveCount(0)
  const country = page.getByRole("region", { name: "Search" }).getByRole("button", { name: "Country" })
  await country.focus()
  await page.keyboard.press("Enter")
  const countryPicker = page.getByRole("dialog", { name: "Country" })
  await expect(countryPicker).toHaveAttribute("data-slot", "model-picker")
  const optionsSearch = countryPicker.getByRole("combobox")
  await expect(optionsSearch).toBeFocused()
  await optionsSearch.fill("pol")
  await expect(countryPicker.getByRole("option")).toHaveCount(1)
  await expect(countryPicker.getByRole("option", { name: "Poland" })).toBeVisible()
  const filterRequest = page.waitForResponse((response) => response.url().endsWith("/api/servers?country=PL"))
  await optionsSearch.press("Enter")
  expect((await filterRequest).ok()).toBe(true)
  let sendResults!: () => void
  const searchResponse = new Promise<void>((resolve) => { sendResults = resolve })
  await page.route(/\/api\/servers\?country=PL&q=Atlas$/, async (route) => {
    await searchResponse
    await route.continue()
  })
  await page.getByRole("textbox", { name: "Search servers" }).fill("Atlas")
  await page.getByRole("button", { name: "Search", exact: true }).click()
  try {
    await expect(page.locator('[data-slot="ai-status"]')).toHaveText("Searching servers…")
    await expect(page.getByRole("link", { name: "Atlas Test World" })).toBeVisible()
  } finally {
    sendResults()
  }
  await expect(page.locator('[data-slot="ai-status"]')).toBeHidden()
  await expect(page.locator('[data-slot="table-container"]')).toHaveCSS("border-top-color", "oklch(1 0 0 / 0.1)")
  await expect(page.locator('[data-slot="table"] thead tr')).toHaveCSS("border-bottom-color", "oklch(1 0 0 / 0.1)")
  const table = page.getByRole("table", { name: "Directory" })
  await expect(table.getByRole("columnheader", { name: "Status", exact: true })).toHaveCount(0)
  await expect(table.getByRole("row", { name: /Atlas Test World/ })).toHaveAttribute("data-status", "online")
  const pvpPicker = page.getByRole("region", { name: "Search", exact: true }).getByRole("button", { name: "PvP type" })
  await pvpPicker.click()
  const pvpOptions = page.getByRole("dialog", { name: "PvP type" })
  await expect(pvpOptions.getByRole("option", { name: "Open PvP" })).toBeVisible()
  await expect(pvpOptions.getByRole("option", { name: "Fun", exact: true })).toHaveCount(0)
  await page.keyboard.press("Escape")
  const name = page.getByRole("columnheader", { name: "Server" })
  await name.getByRole("button").click()
  await expect(name).toHaveAttribute("aria-sort", "ascending")
  await expect(page).toHaveURL(/sort=name&direction=asc$/)
  await name.getByRole("button").click()
  await expect(name).toHaveAttribute("aria-sort", "descending")
  await expect(page).toHaveURL(/sort=name&direction=desc$/)
  await name.getByRole("button").click()
  await expect(name).not.toHaveAttribute("aria-sort")
  await expect(page).toHaveURL(/country=PL&q=Atlas$/)
  if (process.env.OTS_CAPTURE === "1") await page.screenshot({ path: "../.impeccable/review/desktop.png", fullPage: true })
  await page.getByRole("link", { name: "Statistics" }).click()
  await expect(page.locator('[data-slot="gooey-nav"] a[aria-current="page"]')).toHaveText("Statistics")
  await expect(page.getByText("Canary 3.0")).toBeVisible()
  const chartsLink = page.getByRole("link", { name: "Charts" })
  await chartsLink.click()
  await expect(chartsLink).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("heading", { name: "Charts", exact: true })).toBeVisible()
  await expect(page.getByRole("region", { name: "Responding servers" }).locator(".recharts-line-dot")).toBeVisible()
  const versionShare = page.getByRole("list", { name: "Client version share", exact: true })
  await expect(versionShare.getByText("15.25")).toBeVisible()
  await expect(versionShare.getByText("100%")).toBeVisible()
  await expect(page.getByRole("list", { name: "PvP type share", exact: true }).getByText("Open PvP")).toBeVisible()
  await expect(page.getByText("Too few successful checks to compare both ends of this range.")).toBeVisible()
  await page.getByRole("navigation", {name: "On this page"}).getByRole("link", {name:"Discord communities"}).click()
  await expect(page).toHaveURL(/#discord$/)
  await page.getByRole("button", { name: "30d" }).click()
  await expect(page.getByText("Hourly intervals")).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { name: "Charts", exact: true })).toBeVisible()
  await page.getByRole("link", { name: "My listings" }).click()
  await expect(page.getByText("Discord invite awaiting verification")).toBeVisible()
  await page.getByLabel("Description").fill("Updated fixture")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText("Changes saved.")).toBeVisible()
  await page.getByRole("link", { name: "Atlas Test World" }).click()
  await expect(page.getByText("Updated fixture")).toBeVisible()
  await page.getByRole("button", { name: "Sign out" }).click()

  await page.locator("header").getByRole("button", { name: "Sign in" }).click()
  await page.getByRole("button", { name: "Forgot password?" }).click()
  await expect(page.getByRole("heading", { name: "Send reset link" })).toBeVisible()
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByRole("button", { name: "Send reset link" }).click()
  await expect(page.getByText("If the email is registered, check your inbox for a reset link.")).toBeVisible()
  const response = await request.get("/test-only/mail")
  await page.goto((await response.json()).link)
  await page.getByLabel("New password").fill("Updated fixture password 2026!")
  await page.getByRole("button", { name: "Set new password" }).click()
  await expect(page.getByText("Password changed.")).toBeVisible()
  await page.locator("main").getByRole("link", { name: "Sign in" }).click()
  await credentials(page, "Updated fixture password 2026!")
  await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click()
  await page.getByRole("link", { name: "My listings" }).click()
  await page.getByRole("button", { name: "Withdraw listing" }).click()
  await page.getByRole("button", { name: "Withdraw listing" }).last().click()
  await expect(page.getByText("You have no active listings.")).toBeVisible()
})

test("mobile controls work by keyboard and persist appearance and language", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  await expect(page.locator("html")).toHaveClass("dark")
  await page.keyboard.press("Tab")
  await expect(page.getByText("Skip to content")).toBeFocused()
  await expect(page.locator("header img")).toHaveAttribute("src", "/brand.svg")
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/brand.svg")
  const theme = page.getByRole("button", { name: "Switch to light theme" })
  await theme.focus()
  await page.keyboard.press("Enter")
  await page.getByRole("button", { name: "Language" }).click()
  await page.getByRole("menuitemradio", { name: "Polski" }).click()
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "pl")
  await expect(page.locator("html")).not.toHaveClass("dark")
  await expect(page.locator("body")).toHaveCSS("background-color", "oklch(1 0 0)")
  await expect(page.locator('[data-slot="table"] thead tr')).toHaveCSS("border-bottom-color", "oklch(0.922 0 0)")
  await expect(page.getByRole("heading", { name: "Serwery Open Tibia" })).toBeVisible()
  if (process.env.OTS_CAPTURE === "1") await page.screenshot({ path: "../.impeccable/review/mobile.png", fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const composer = page.locator('[data-slot="prompt-box"]')
  await expect(composer).toBeInViewport()
  const bounds = await composer.boundingBox()
  const content = await page.getByRole("main").boundingBox()
  expect(bounds!.x + bounds!.width / 2).toBeCloseTo(content!.x + content!.width / 2)
  expect(bounds!.y + bounds!.height).toBeGreaterThan(800)
})


test("the page shows a vertical scrollbar track without overflowing", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 1500 })
  await page.goto("/?q=definitely-no-matching-server")
  await expect(page.getByText("No matching servers")).toBeVisible()
  const track = await page.evaluate(() => {
    const root = document.documentElement
    return {
      overflowY: getComputedStyle(root).overflowY,
      trackColor: getComputedStyle(root, "::-webkit-scrollbar-track").backgroundColor,
      hasOverflow: root.scrollHeight > root.clientHeight,
    }
  })
  expect(track).toEqual({ overflowY: "scroll", trackColor: "oklch(0.269 0 0)", hasOverflow: false })
})


test("Gooey Nav opens the seams around the current page and rejoins the other links", async ({ page }) => {
  await page.goto("/")
  const nav = page.getByRole("navigation", { name: "Main navigation" })
  const [, statistics, charts] = await nav.getByRole("listitem").all()
  await expect(statistics).toHaveCSS("margin-left", "14px")
  await expect(charts).toHaveCSS("margin-left", "-1px")
  await nav.getByRole("link", { name: "Statistics" }).click()
  await expect(statistics).toHaveCSS("margin-left", "14px")
  await expect(charts).toHaveCSS("margin-left", "14px")
  await nav.getByRole("link", { name: "Charts" }).click()
  await expect(statistics).toHaveCSS("margin-left", "-1px")
  await expect(charts).toHaveCSS("margin-left", "14px")
  await expect(nav.getByRole("link", { name: "Charts" })).toHaveAttribute("aria-current", "page")
})


test("page titles have the same top offset and content gap", async ({ page }) => {
  const routes = [
    ["/", "Open Tibia servers", ".directory-results"],
    ["/statistics", "Statistics", ".totals"],
    ["/charts", "Charts", ".charts-layout"],
    ["/account/listings", "My listings", ".account > [data-slot=button]"],
    ["/account/reset", "Send reset link", ".account > form"],
  ] as const
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const offsets: number[] = []
    for (const [url, heading, selector] of routes) {
      await page.goto(url)
      const header = page.locator('[data-slot="page-header"]')
      await expect(header.getByRole("heading", { name: heading, exact: true })).toBeVisible()
      const content = page.locator(selector)
      await expect(content).toBeVisible()
      const [title, firstContent, navigation] = await Promise.all([
        header.boundingBox(), content.boundingBox(), page.locator(".site-header").boundingBox(),
      ])
      expect(firstContent!.y - title!.y - title!.height).toBeCloseTo(24)
      offsets.push(title!.y - navigation!.y - navigation!.height)
    }
    for (const offset of offsets) expect(offset).toBeCloseTo(offsets[0])
  }
})
