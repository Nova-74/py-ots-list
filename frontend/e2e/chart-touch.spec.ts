import { expect, test } from "@playwright/test"

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, timezoneId: "UTC" })

test("tap chart points, heatmap cells and client slices to inspect them", async ({ page }) => {
  const points = [12, 24, 36].map((players, index) => ({
    at: Date.UTC(2026, 10, 23, 14 + index), players, online: 3, checked: 4,
  }))
  const versions = { "value:10.98": 20, "value:15.25": 20 }
  const clientHistory = { series: Object.keys(versions), points: points.map(({ at }) => ({ at, players: versions })) }
  await page.route((url) => url.pathname === "/api/charts", (route) =>
    route.fulfill({ json: { points, drops: [], clientHistory, pvpHistory: { series: [], points: [] } } }))
  await page.route("**/api/charts/popularity", (route) =>
    route.fulfill({ json: {
      total: 40, client: [{ name: "15.25", players: 20 }, { name: "10.98", players: 20 }],
      pvp: [], worlds: [], otherPlayers: 0,
    } }))
  await page.route("**/api/servers/42", (route) =>
    route.fulfill({ json: {
      id: 42, host: "atlas.example", port: 7171, name: "Atlas", status: "online", pvp: "open",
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
  expect(new Set(colors).size).toBe(2)
  const timeline = page.getByRole("region", { name: "Client version share over time" })
  const bands = timeline.locator(".recharts-area-area")
  await expect(bands.nth(0)).toHaveCSS("fill", colors[1])
  await expect(bands.nth(1)).toHaveCSS("fill", colors[0])
  await pie.tap({ position: { x: 77, y: 15 } })
  await expect(tooltip.getByText("15.25", { exact: true })).toBeVisible()
  await expect(tooltip.getByText("20 · 50%")).toBeVisible()
  await pie.tap({ position: { x: 77, y: 139 } })
  await expect(tooltip.getByText("10.98", { exact: true })).toBeVisible()
  await share.getByRole("heading", { name: "Client version share", exact: true }).tap()
  await expect(tooltip).toHaveCount(0)

  await page.goto("/servers/42")
  await page.locator(".recharts-line-dot").nth(1).tap()
  await expect(tooltip.getByText("24", { exact: true })).toBeVisible()
})
