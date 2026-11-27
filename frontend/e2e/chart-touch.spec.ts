import { expect, test } from "@playwright/test"

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, timezoneId: "UTC" })

test("tap chart points, heatmap cells, client slices and chart legends", async ({ page }) => {
  const points = [12, 24, 36].map((players, index) => ({
    at: Date.UTC(2026, 10, 23, 14 + index), players, online: 3, checked: 4,
  }))
  const versions = { "value:10.98": 19, "value:15.25": 20, "value:7.40": 1 }
  const pvp = { "value:open": 15, "value:optional": 25 }
  const clientHistory = { series: Object.keys(versions), points: points.map(({ at }) => ({ at, players: versions })) }
  const pvpHistory = { series: Object.keys(pvp), points: points.map(({ at }) => ({ at, players: pvp })) }
  await page.route((url) => url.pathname === "/api/charts", (route) =>
    route.fulfill({ json: { points, drops: [], clientHistory, pvpHistory } }))
  await page.route("**/api/charts/popularity", (route) =>
    route.fulfill({ json: {
      total: 40, client: [{ name: "15.25", players: 20 }, { name: "10.98", players: 19 }, { name: "7.40", players: 1 }],
      pvp: [], worlds: [], otherPlayers: 0,
    } }))
  await page.route((url) => ["/api/servers/by-listing/42", "/api/servers/by-listing/atlas"].includes(url.pathname), (route) =>
    route.fulfill({ json: {
      id: 42, host: "atlas.example", port: 7171, name: "Atlas", listing: "atlas", status: "online", pvp: "open",
      players: 36, maximum: 100, peak: 36, uptime: 99, checkedAt: new Date(points[2].at).toISOString(),
    } }))
  await page.route((url) => url.pathname === "/api/servers/42/history", (route) => route.fulfill({ json: { points } }))

  await page.goto("/charts")
  const tooltip = page.locator('[data-slot="chart-tooltip"]:visible')
  const line = page.getByRole("region", { name: "Players online", exact: true })
  await line.locator(".recharts-line-dot").nth(1).tap()
  await expect(tooltip.getByText("24", { exact: true })).toBeVisible()
  await line.locator(".recharts-line-dot").first().tap()
  await expect(tooltip.getByText("12", { exact: true })).toBeVisible()
  await page.getByRole("heading", { name: "Charts", exact: true }).tap()
  await expect(tooltip).toHaveCount(0)

  const heatmap = page.getByRole("table", { name: "Player activity by weekday and hour" })
  const cells = heatmap.locator('button[data-observed="true"]')
  await expect(cells.first()).toHaveCSS("height", "24px")
  await cells.first().tap()
  await expect(tooltip.getByText("Average players")).toBeVisible()
  await expect(tooltip.getByText("12", { exact: true })).toBeVisible()
  await cells.nth(1).tap()
  await expect(tooltip.getByText("24", { exact: true })).toBeVisible()

  const share = page.getByRole("region", { name: "Client version share", exact: true })
  const pie = share.locator("svg.recharts-surface")
  const slices = pie.locator(".recharts-pie-sector path")
  const colors = await slices.evaluateAll((paths) => paths.map((path) => getComputedStyle(path).fill))
  expect(new Set(colors).size).toBe(3)
  const timeline = page.getByRole("region", { name: "Client version share over time" })
  const bands = timeline.locator(".recharts-area-area")
  await expect(bands.nth(0)).toHaveCSS("fill", colors[1])
  await expect(bands.nth(1)).toHaveCSS("fill", colors[0])
  await pie.tap({ position: { x: 77, y: 15 } })
  await expect(tooltip.getByText("15.25", { exact: true })).toBeVisible()
  await expect(tooltip.getByText("20 · 50%")).toBeVisible()
  await pie.tap({ position: { x: 77, y: 139 } })
  await expect(tooltip.getByText("10.98", { exact: true })).toBeVisible()
  const small = share.getByRole("button", { name: /^7\.40 / })
  await expect(small).toHaveCSS("min-height", "44px")
  await small.evaluate((button) => window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight + 10))
  await small.tap()
  await expect(small).toHaveAttribute("aria-pressed", "true")
  await expect(slices.nth(2)).toHaveAttribute("data-selected", "true")
  await expect(slices.first()).toHaveCSS("fill-opacity", "0.35")
  await expect(tooltip.getByText("7.40", { exact: true })).toBeVisible()
  await expect(tooltip.getByText("1 · 2.5%")).toBeVisible()
  await expect(tooltip).toBeInViewport({ ratio: 1 })
  const large = share.getByRole("button", { name: /^15\.25 / })
  await large.tap()
  await expect(large).toHaveAttribute("aria-pressed", "true")
  await expect(small).toHaveAttribute("aria-pressed", "false")
  await expect(tooltip.getByText("20 · 50%")).toBeVisible()
  await pie.tap({ position: { x: 77, y: 139 } })
  await expect(tooltip.getByText("10.98", { exact: true })).toBeVisible()
  await expect(large).toHaveAttribute("aria-pressed", "false")
  await small.tap()
  await share.getByRole("heading", { name: "Client version share", exact: true }).tap()
  await expect(tooltip).toHaveCount(0)
  await expect(small).toHaveAttribute("aria-pressed", "false")
  await expect(page.getByRole("heading", { name: "Servers checked" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Highest failed-check share" })).toHaveCount(0)

  const version = timeline.getByRole("button", { name: "7.40", exact: true })
  await expect(version).toHaveCSS("min-height", "44px")
  await version.tap()
  await expect(version).toHaveAttribute("aria-pressed", "true")
  await expect(bands.nth(2)).toHaveCSS("fill-opacity", "1")
  await expect(bands.first()).toHaveCSS("fill-opacity", "0.25")
  const pvpTimeline = page.getByRole("region", { name: "PvP type share over time" })
  const open = pvpTimeline.getByRole("button", { name: "Open PvP", exact: true })
  const optional = pvpTimeline.getByRole("button", { name: "Optional PvP", exact: true })
  const pvpBands = pvpTimeline.locator(".recharts-area-area")
  await open.tap()
  await expect(open).toHaveAttribute("aria-pressed", "true")
  await expect(pvpBands.nth(1)).toHaveCSS("fill-opacity", "0.25")
  await expect(version).toHaveAttribute("aria-pressed", "true")
  await optional.tap()
  await expect(open).toHaveAttribute("aria-pressed", "false")
  await expect(optional).toHaveAttribute("aria-pressed", "true")
  await expect(pvpBands.first()).toHaveCSS("fill-opacity", "0.25")
  await optional.tap()
  await expect(optional).toHaveAttribute("aria-pressed", "false")
  await expect(pvpBands.first()).toHaveCSS("fill-opacity", "1")

  await page.goto("/servers/42")
  await expect(page).toHaveURL("/servers/atlas")
  await page.locator(".recharts-line-dot").nth(1).tap()
  await expect(tooltip.getByText("24", { exact: true })).toBeVisible()
})
