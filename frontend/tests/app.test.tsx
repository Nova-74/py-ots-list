import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { App } from "../src/app"
import { errorKey, region } from "../src/i18n"
import type { Server, Session } from "../src/api"

const server: Server = {
  id: 42, host: "atlas.example", port: 7171, name: "Atlas Fixture", listing: "atlas-fixture", status: "online", pvp: "open",
  players: 12, maximum: 200, peak: 34, uptime: 98.1, client: "15.25", country: "PL",
  engine: "Canary", description: "Fixture world", website: "https://atlas.example", experience: "3",
  checkedAt: "2026-11-27T10:00:00Z", createdAt: "2026-11-20T10:00:00Z",
}
const bare: Server = {
  ...server, id: 43, host: "2001:4860::8888", name: "Bare Fixture", listing: "bare-fixture", status: "offline",
  country: "", pvp: "", players: null, maximum: 0, engine: "", client: "", website: "", description: "", experience: "",
}
const empty = { items: [], page: 1, pages: 1, summary: { servers: 0, online: 0, players: 0, checkedAt: null }, countries: [], clients: [] }
const many = { ...empty, items: [server, bare], pages: 2, summary: { ...empty.summary, servers: 2, online: 1, players: 12 }, countries: ["DE", "PL"], clients: ["10.98", "15.25", "7.40"] }
const guest = { email: null, csrf: "initial", demo: false }
const member = { email: "test@example.com", csrf: "changed", demo: false }
let session: Session = guest
let routes: Record<string, unknown>
const fail = (error?: string) => ({ error, fail: true })
const fetcher = vi.fn()
afterEach(() => vi.restoreAllMocks())

beforeEach(() => {
  session = guest
  routes = {}
  fetcher.mockReset()
  fetcher.mockImplementation(async (path: string, config?: RequestInit) => {
    const url = new URL(path, "http://localhost")
    const route = config?.method ? config.method + " " + url.pathname : url.pathname
    let data = routes[route + url.search] ?? routes[route]
    if (data === undefined) {
      if (route === "/api/session") data = session
      else if (route === "/api/servers") data = empty
      else data = fail("not_found")
    }
    const body = data as {fail?: boolean}
    return { ok: !body.fail, json: async () => data }
  })
  vi.stubGlobal("fetch", fetcher)
})

function visit(url = "/") {
  return render(<MemoryRouter initialEntries={[url]}><App /></MemoryRouter>)
}

function click(name: string) {
  const dialog = screen.queryByRole("dialog")
  fireEvent.click((dialog ? within(dialog) : screen).getByRole("button", { name, exact: true }))
}

function openMenu(name: string) {
  fireEvent.keyDown(screen.getByRole("button", { name, exact: true }), { key: "Enter" })
}

function chooseLanguage(name: string, language: string) {
  openMenu(name)
  fireEvent.click(screen.getByRole("menuitemradio", { name: language, exact: true }))
}

async function selectFilter(name: string, value: string) {
  const control = within(screen.getByRole("region", { name: "Search", exact: true })).getByRole("button", { name, exact: true })
  fireEvent.click(control)
  const picker = within(screen.getByRole("dialog", { name }))
  fireEvent.change(picker.getByRole("combobox"), { target: { value } })
  fireEvent.click(await picker.findByRole("option", { name: value, exact: true }))
  await screen.findByText(server.name)
}

function fill(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
}

function notifications() {
  return within(screen.getByRole("region", { name: /^Notifications/ }))
}

describe("directory and preferences", () => {
  it("shows a keyboard-navigable FAQ under the directory and translates its answers", async () => {
    const view = visit()
    const results = await screen.findByRole("table", { name: "Directory" })
    const section = screen.getByRole("region", { name: "Frequently asked questions" })
    expect(results.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const faq = within(section)
    const docker = faq.getByRole("button", { name: "How do I run OTS List locally?" })
    const demo = faq.getByRole("button", { name: "How do I try the directory with sample data?" })
    const contribute = faq.getByRole("button", { name: "How can I contribute to OTS List?" })
    expect(docker).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(docker)
    expect(faq.getByRole("region", { name: docker.textContent! })).toHaveTextContent("docker compose up --build --detach --wait")
    const local = faq.getByRole("link", { name: "localhost:8080" })
    expect(local).toHaveAttribute("href", "http://localhost:8080")
    fireEvent.keyDown(local, { key: "ArrowDown" })
    fireEvent.keyDown(docker, { key: "Tab" })
    fireEvent.keyDown(docker, { key: "ArrowDown" })
    expect(demo).toHaveFocus()
    fireEvent.keyDown(demo, { key: "ArrowUp" })
    expect(docker).toHaveFocus()
    fireEvent.keyDown(docker, { key: "End" })
    expect(contribute).toHaveFocus()
    fireEvent.keyDown(contribute, { key: "Home" })
    expect(docker).toHaveFocus()
    fireEvent.keyDown(docker, { key: "ArrowUp" })
    expect(contribute).toHaveFocus()
    fireEvent.click(contribute)
    expect(docker).toHaveAttribute("aria-expanded", "false")
    expect(faq.getByText("python scripts/check.py")).toBeInTheDocument()
    fireEvent.click(contribute)
    expect(faq.queryByText("python scripts/check.py")).not.toBeInTheDocument()
    chooseLanguage("Language", "Polski")
    click("Jak wypróbować listę z przykładowymi danymi?")
    expect(within(screen.getByRole("region", { name: "Najczęstsze pytania" })).getByText(/Ustaw OTS_DEMO=1/)).toBeInTheDocument()
    view.unmount()
  })

  it("loads, handles an empty directory and persists light mode and Polish", async () => {
    visit()
    expect(screen.getByText("Loading…")).toBeInTheDocument()
    await screen.findByText("No listings yet")
    expect(screen.getByRole("heading", { name: "Open Tibia servers" })).toBeVisible()
    click("Switch to light theme")
    expect(localStorage.getItem("ots-list.theme")).toBe("light")
    chooseLanguage("Language", "Polski")
    expect(document.documentElement.lang).toBe("pl")
    expect(localStorage.getItem("ots-list.locale")).toBe("pl")
    expect(screen.getByRole("heading", { name: "Serwery Open Tibia" })).toBeVisible()
  })

  it("renders the paginated directory, changes search and filters, and clears them", async () => {
    routes["/api/servers"] = many
    routes["/api/servers?page=2"] = { ...many, page: 2 }
    routes["/api/servers?country=PL&pvp=open&client=15.25&status=online&sort=uptime&direction=desc&q=Missing"] = empty
    routes["/api/servers?sort=uptime&direction=desc&q=Missing"] = empty
    visit()
    await screen.findByRole("link", { name: server.name })
    expect(screen.queryByRole("columnheader", { name: "Status" })).not.toBeInTheDocument()
    const offline = screen.getByRole("row", { name: /Bare Fixture/ })
    expect(offline).toHaveAttribute("data-status", "offline")
    expect(within(offline).getByText("Offline")).toHaveClass("sr-only")
    expect(screen.getByText("[2001:4860::8888]:7171")).toBeVisible()
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled()
    click("Next")
    await screen.findByText("Page 2 / 2")
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
    click("Previous")
    await screen.findByText("Page 1 / 2")
    await selectFilter("Country", "Poland")
    await selectFilter("PvP type", "Open PvP")
    await selectFilter("Client version", "15.25")
    await selectFilter("Status", "Online")
    click("Uptime")
    expect(screen.getByRole("columnheader", { name: "Uptime" })).toHaveAttribute("aria-sort", "descending")
    fill("Search servers", "  Missing  ")
    click("Search")
    await screen.findByText("Change the search or clear the filters.")
    click("Clear filters")
    await screen.findByText("Change the search or clear the filters.")
    expect(screen.getByRole("textbox", { name: "Search servers" })).toHaveValue("Missing")
    fill("Search servers", "")
    click("Search")
    await screen.findByText(server.name)
    fill("Search servers", "Atlas")
    const composer = screen.getByRole("textbox", { name: "Search servers" })
    fireEvent.keyDown(composer, { key: "a" })
    fireEvent.keyDown(composer, { key: "Enter", shiftKey: true })
    fireEvent.keyDown(composer, { key: "Enter", isComposing: true })
    fireEvent.keyDown(composer, { key: "Enter" })
    await screen.findByText(server.name)
  })

  it("keeps last results visible during a search and accepts an unknown facet in a shared link", async () => {
    routes["/api/servers"] = many
    let finishSearch!: (response: unknown) => void
    routes["/api/servers?country=XX"] = many
    const fetch = fetcher.getMockImplementation()!
    fetcher.mockImplementation((url: string, config) => url.endsWith("country=XX&q=Atlas")
      ? new Promise((resolve) => { finishSearch = resolve })
      : fetch(url, config))
    visit("/?country=XX")
    await screen.findByText(server.name)
    const country = within(screen.getByRole("region", { name: "Search", exact: true })).getByRole("button", { name: "Country" })
    expect(country).toHaveTextContent("Country")
    fireEvent.click(country)
    const picker = within(screen.getByRole("dialog", { name: "Country" }))
    const input = picker.getByRole("combobox")
    expect(picker.getByRole("option", { name: "All" })).toHaveAttribute("data-chosen", "true")
    fireEvent.change(input, { target: { value: "nonexistent" } })
    expect(picker.getByText("No matching options")).toBeVisible()
    expect(picker.queryAllByRole("option")).toHaveLength(0)
    fireEvent.keyDown(input, { key: "Escape" })
    fill("Search servers", "Atlas")
    click("Search")
    expect(screen.getByText("Searching servers…")).toBeVisible()
    expect(screen.getByText(server.name)).toBeVisible()
    await act(async () => finishSearch({ ok: true, json: async () => many }))
    expect(screen.queryByText("Searching servers…")).not.toBeInTheDocument()
  })

  it("sorts the full directory from its headers and resets the page", async () => {
    routes["/api/servers"] = many
    routes["/api/servers?page=2&country=PL&sort=newest"] = { ...many, page: 2 }
    routes["/api/servers?country=PL&sort=name&direction=desc"] = { ...many, items: [bare, server] }
    let finishEarlier!: (response: unknown) => void
    const fetch = fetcher.getMockImplementation()!
    fetcher.mockImplementation((url: string, config) => url.endsWith("sort=name&direction=asc")
      ? new Promise((resolve) => { finishEarlier = resolve })
      : fetch(url, config))
    visit("/?page=2&country=PL&sort=newest")
    await screen.findByText(server.name)
    const table = within(screen.getByRole("table", { name: "Directory" }))
    const name = table.getByRole("columnheader", { name: "Server" })
    const players = table.getByRole("columnheader", { name: "Players online" })
    expect(players).not.toHaveAttribute("aria-sort")
    click("Server")
    expect(name).toHaveAttribute("aria-sort", "ascending")
    expect(fetcher).toHaveBeenLastCalledWith("/api/servers?country=PL&sort=name&direction=asc", expect.objectContaining({ signal: expect.any(AbortSignal) }))
    click("Server")
    expect(name).toHaveAttribute("aria-sort", "descending")
    await screen.findByText("Page 1 / 2")
    await waitFor(() => expect(table.getAllByRole("row")[1]).toHaveTextContent(bare.name))
    await act(async () => finishEarlier({ ok: true, json: async () => many }))
    expect(table.getAllByRole("row")[1]).toHaveTextContent(bare.name)
    click("Server")
    expect(name).not.toHaveAttribute("aria-sort")
    expect(fetcher).toHaveBeenLastCalledWith("/api/servers?country=PL", expect.objectContaining({ signal: expect.any(AbortSignal) }))
    click("Players online")
    expect(name).not.toHaveAttribute("aria-sort")
    expect(players).toHaveAttribute("aria-sort", "descending")
    click("Players online")
    expect(players).toHaveAttribute("aria-sort", "ascending")
    click("Players online")
    expect(players).not.toHaveAttribute("aria-sort")
    await act(async () => {})
  })

  it("refreshes country sorting when the displayed language changes", async () => {
    routes["/api/servers"] = many
    const us = { ...bare, country: "US" }
    const se = { ...server, country: "SE" }
    routes["/api/servers?sort=country&direction=asc&lang=en"] = { ...many, items: [se, us] }
    routes["/api/servers?sort=country&direction=asc&lang=pl"] = { ...many, items: [us, se] }
    visit()
    const table = within(await screen.findByRole("table", { name: "Directory" }))
    const country = table.getByRole("columnheader", { name: "Country" })
    fireEvent.click(within(country).getByRole("button"))
    expect(await table.findByText("Sweden")).toBeVisible()
    expect(table.getAllByRole("row")[1]).toHaveTextContent("Sweden")
    chooseLanguage("Language", "Polski")
    await waitFor(() => expect(table.getAllByRole("row")[1]).toHaveTextContent("Stany Zjednoczone"))
    expect(table.getByText("Szwecja")).toBeVisible()
    expect(country).toHaveAttribute("aria-sort", "ascending")
    expect(region("en", "legacy")).toBe("legacy")
  })

  it("reports a failed query and can retry", async () => {
    routes["/api/servers"] = fail()
    visit()
    await notifications().findByText("Could not complete the request.")
    routes["/api/servers"] = many
    fireEvent.click(notifications().getByRole("button", { name: "Try again" }))
    await screen.findByText(server.name)
    expect(errorKey("unexpected")).toBe("failed")
  })

  it("loads a stored locale and theme", async () => {
    localStorage.setItem("ots-list.theme", "light")
    localStorage.setItem("ots-list.locale", "pl")
    visit()
    await screen.findByText("Brak wpisów")
    click("Włącz ciemny motyw")
    chooseLanguage("Język", "English")
    expect(document.documentElement).toHaveClass("dark")
  })
})

describe("server information", () => {
  it("uses the canonical URLs returned for servers with duplicate names", async () => {
    routes["/api/servers"] = { ...many, items: [
      { ...server, listing: "atlas-fixture--42" },
      { ...bare, name: server.name, listing: "atlas-fixture--43" },
    ] }
    visit()
    const links = await screen.findAllByRole("link", { name: server.name })
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/servers/atlas-fixture--42", "/servers/atlas-fixture--43",
    ])
  })

  it("loads the detail chart and changes its range", async () => {
    routes["/api/servers/by-listing/42"] = routes["/api/servers/by-listing/atlas-fixture"] = server
    routes["/api/servers/42/history"] = { interval: 300, points: [
      { at: 1796522300000, players: 12 }, { at: 1796522600000, players: null }, { at: 1796522900000, players: 20 },
    ] }
    routes["/api/servers/42/history?range=7d"] = { interval: 3600, points: [{ at: 0, players: null }] }
    visit("/servers/42")
    await screen.findByRole("heading", { name: server.name })
    expect(screen.getByRole("link", { name: "Website" })).toHaveAttribute("href", server.website)
    const samples = await screen.findByText("Successful samples")
    expect(samples.nextElementSibling).toHaveTextContent("2")
    click("7d")
    await screen.findByText("No successful checks in this period.")
    expect(screen.getByText("Hourly peaks")).toBeVisible()
  })

  it("shows unavailable optional information", async () => {
    routes["/api/servers/by-listing/bare-fixture"] = { ...bare, discord: { status: "verified", url: null, members: null, online: null, checkedAt: null } }
    routes["/api/servers/43/history"] = { interval: 300, points: Array.from({ length: 16 }, (_item, i) => ({ at: 1796522300000 + i * 300000, players: i + 1 })) }
    const { container } = visit("/servers/bare-fixture")
    const samples = await screen.findByText("Successful samples")
    expect(samples.nextElementSibling).toHaveTextContent("16")
    expect(within(container.querySelector(".server-metrics")!).getByText("/ ∞")).toBeVisible()
    expect(screen.queryByRole("link", { name: "Website" })).not.toBeInTheDocument()
  })

  it.each([true, false])("displays statistics with groups populated=%s", async (populated) => {
    routes["/api/statistics"] = {
      summary: many.summary,
      discord: { listings: 2, communities: 1, memberships: populated ? 150 : null },
      country: populated ? [{ country: "PL", servers: 3, players: 42 }] : [],
      engine: populated ? [{ engine: "Canary", servers: 3, players: 42 }] : [],
    }
    visit("/statistics")
    await screen.findByRole("heading", { name: "Servers by engine" })
    if (populated) expect(screen.getByText("Canary")).toBeVisible()
    else expect(screen.getAllByText("No servers found")).toHaveLength(2)
  })

  it("updates Charts rankings, history and series selection", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 220))
    const at = Date.UTC(2026, 10, 27, 10)
    const points = [
      { at, players: 26, online: 4, checked: 5 },
      { at: at + 300000, players: null, online: null, checked: null },
      { at: at + 600000, players: 42, online: 5, checked: 5 },
    ]
    const emptyShare = { series: [], points: [] }
    const emptyCharts = { points: [], drops: [],
      clientHistory: emptyShare, pvpHistory: emptyShare }
    routes["/api/charts?range=7d"] = {
      ...emptyCharts, points, drops: [{ server_id: 42, name: "Atlas Fixture", listing: "atlas-fixture", change: -0.26 }],
      clientHistory: {
        series: ["value:15.25", "other", "unreported", "untracked"],
        points: [{ at, players: { "value:15.25": 28 } }, { at: at + 3600000, players: {} }],
      },
      pvpHistory: { series: ["value:open", "value:legacy"], points: [{ at, players: { "value:open": 4 } }] },
    }
    routes["/api/charts?range=24h"] = { ...emptyCharts, points, clientHistory: { series: ["value:15.25"], points: [{ at, players: { "value:15.25": 1 } }] } }
    routes["/api/charts?range=30d"] = emptyCharts
    routes["/api/charts/movers"] = {
      comparable: 2,
      gains: [{ server_id: 42, name: "Atlas Fixture", listing: "atlas-fixture", change: 0.26 }],
      losses: [{ server_id: 43, name: "Bare Fixture", listing: "bare-fixture", change: -0.05 }],
    }
    routes["/api/charts/popularity"] = {
      total: 50,
      client: [{ name: "15.25", players: 25 }, { name: "", players: 15 }, { name: null, players: 10 }],
      pvp: [{ name: "open", players: 20 }, { name: "", players: 30 }],
      worlds: [{ id: 42, name: "Atlas Fixture", listing: "atlas-fixture", players: 30 }], otherPlayers: 20,
    }
    visit()
    const charts = screen.getByRole("link", { name: "Charts", exact: true })
    fireEvent.click(charts)
    await screen.findByRole("heading", { name: "Charts" })
    expect(charts).toHaveAttribute("aria-current", "page")
    expect(await screen.findByRole("region", { name: "Responding servers" })).toBeVisible()
    const heatmap = screen.getByRole("table", { name: "Player activity by weekday and hour" })
    const [first, second] = within(heatmap).getAllByRole("button")
    act(() => first.focus())
    fireEvent.keyDown(first, { key: "Tab" })
    expect(first).toHaveFocus()
    fireEvent.keyDown(first, { key: "ArrowRight" })
    expect(second).toHaveFocus()
    expect(second).toHaveAttribute("tabindex", "0")
    fireEvent.click(first)
    expect(first).not.toHaveAttribute("data-state", "closed")
    expect(screen.queryByRole("navigation", { name: "On this page" })).not.toBeInTheDocument()
    const movers = within(await screen.findByRole("list", { name: "Net movers" }))
    expect(movers.getByRole("link", { name: "Bare Fixture" })).toHaveAttribute("href", "/servers/bare-fixture")
    expect(movers.getByText("-5%")).toBeVisible()
    expect(movers.getByText("+26%")).toBeVisible()
    const drops = within(screen.getByRole("list", { name: "Biggest drops" }))
    expect(drops.getByText("-26%")).toBeVisible()
    expect(drops.getByRole("listitem").querySelector(".ranked-track > div")).toHaveStyle({ width: "26%" })
    expect(screen.getByText("Untracked")).toBeVisible()

    expect(screen.getByRole("heading", { name: "Response share" })).toBeVisible()
    expect(screen.queryByRole("heading", { name: "Highest failed-check share" })).not.toBeInTheDocument()

    const versions = within(await screen.findByRole("list", { name: "Client version share" }))
    expect(versions.getByText("15.25")).toBeVisible()
    expect(versions.getByText("50%")).toBeVisible()
    expect(versions.getByText("Not reported")).toBeVisible()
    expect(versions.getByText("Other versions")).toBeVisible()
    const pie = screen.getByRole("region", { name: "Client version share", exact: true })
    const slice = () => pie.querySelector(".recharts-pie-sector path")!
    fireEvent.mouseEnter(slice())
    expect(await within(pie).findByText("25 · 50%")).toBeVisible()
    fireEvent.pointerDown(slice(), { pointerType: "touch" })
    fireEvent.pointerMove(slice(), { pointerType: "touch" })
    expect(within(pie).queryByText("25 · 50%")).not.toBeInTheDocument()
    fireEvent.pointerDown(slice(), { pointerType: "touch" })
    fireEvent.pointerDown(document.body, { pointerType: "touch" })
    fireEvent.pointerDown(slice(), { pointerType: "mouse" })
    fireEvent.pointerMove(slice(), { pointerType: "mouse" })
    fireEvent.mouseEnter(slice())
    expect(await within(pie).findByText("25 · 50%")).toBeVisible()
    fireEvent.pointerCancel(slice())
    expect(within(pie).queryByText("25 · 50%")).not.toBeInTheDocument()
    const other = versions.getByRole("button", { name: /Other versions/ })
    fireEvent.keyDown(other, { key: "Enter" })
    fireEvent.click(other)
    expect(other).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText("10 · 20%")).toBeVisible()
    fireEvent.keyDown(other, { key: "Escape" })
    expect(other).toHaveAttribute("aria-pressed", "false")
    expect(screen.queryByText("10 · 20%")).not.toBeInTheDocument()
    const history = screen.getByRole("region", { name: "Client version share over time" })
    const surface = history.querySelector<SVGSVGElement>(".recharts-surface")!
    fireEvent.focus(surface)
    expect(await within(history).findByRole("status")).toHaveTextContent("100%")
    fireEvent.keyDown(surface, { key: "ArrowRight" })
    await waitFor(() => expect(within(history).queryByRole("status")).not.toBeInTheDocument())
    const historicalVersion = within(history).getByRole("button", { name: "15.25" })
    const untracked = within(history).getByRole("button", { name: "Untracked" })
    fireEvent.click(historicalVersion)
    expect(historicalVersion).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(untracked)
    expect(historicalVersion).toHaveAttribute("aria-pressed", "false")
    expect(untracked).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(untracked)
    expect(untracked).toHaveAttribute("aria-pressed", "false")
    expect(within(screen.getByRole("list", { name: "PvP type share" })).getByText("Open PvP")).toBeVisible()
    expect(screen.queryByRole("region", { name: "Discord communities" })).not.toBeInTheDocument()
    click("24h")
    expect(await screen.findByText("No comparable drops in this range.")).toBeVisible()
    expect(movers.getByText("+26%")).toBeVisible()
    expect(screen.getByText("Five-minute intervals")).toBeVisible()
    click("30d")
    expect((await screen.findAllByText("No checks in this period.")).length).toBeGreaterThan(0)
  })

  it("shows empty live charts before the first check", async () => {
    routes["/api/charts?range=7d"] = { points: [], drops: [],
      clientHistory: { series: [], points: [] }, pvpHistory: { series: [], points: [] } }
    routes["/api/charts/popularity"] = { total: 0, client: [], pvp: [] }
    routes["/api/charts/movers"] = { gains: [], losses: [], comparable: 0 }
    visit("/charts")
    expect((await screen.findAllByText("No checks in this period.")).length).toBeGreaterThan(0)
    expect(await screen.findByText("No players reported online.")).toBeVisible()
    expect(screen.getByText("Too few successful checks to compare the two days.")).toBeVisible()
  })

  it("lists the whole population when five or fewer worlds account for all players", async () => {
    routes["/api/charts/popularity"] = { total: 10, client: [{ name: "15.25", players: 10 }],
      pvp: [{ name: "open", players: 10 }], worlds: [{ id: 42, name: "Atlas", listing: "atlas", players: 10 }], otherPlayers: 0 }
    routes["/api/charts/movers"] = { gains: [], losses: [], comparable: 1 }
    visit("/charts")
    const worlds = within(await screen.findByRole("list", { name: "Where players are concentrated" }))
    expect(worlds.queryByText("Other worlds")).not.toBeInTheDocument()
    expect(worlds.getByText("100%")).toBeVisible()
    expect(screen.getByText("Comparable player counts stayed level.")).toBeVisible()
  })

  it("shows a verified invite and approximate counts in the directory and detail", async () => {
    const discord = { status: "verified", url: "https://discord.gg/abc", members: 123, online: 12, checkedAt: "2026-11-27T14:00:00Z" }
    routes["/api/servers"] = routes["/api/servers?sort=discordMembers&direction=desc"] = {
      ...many, items: [{ ...server, discord }, bare],
    }
    routes["/api/servers/by-listing/atlas-fixture"] = { ...server, discord }
    routes["/api/servers/42/history"] = { points: [] }
    visit()
    const table = within(await screen.findByRole("table", { name: "Directory" }))
    const headers = table.getAllByRole("columnheader")
    const discordHeader = table.getByRole("columnheader", { name: "Discord", exact: true })
    expect(headers.slice(1, 3)).toEqual([table.getByRole("columnheader", { name: "Players online" }), discordHeader])
    const row = table.getByRole("row", { name: /Atlas Fixture/ })
    expect(within(row).getAllByRole("cell")[2]).toHaveTextContent("≈123")
    fireEvent.click(within(discordHeader).getByRole("button"))
    expect(discordHeader).toHaveAttribute("aria-sort", "descending")
    expect(fetcher).toHaveBeenLastCalledWith("/api/servers?sort=discordMembers&direction=desc", expect.objectContaining({ signal: expect.any(AbortSignal) }))
    const directoryInvite = screen.getByRole("link", { name: "Join Discord" })
    expect(directoryInvite.textContent).toBe("")
    expect(directoryInvite).toHaveAttribute("href", discord.url)
    expect(directoryInvite).toHaveAttribute("rel", "nofollow noopener noreferrer")
    expect(directoryInvite.querySelector('[data-slot="discord-icon"]')).toBeVisible()
    fireEvent.click(directoryInvite)
    fireEvent(directoryInvite, new MouseEvent("auxclick", { bubbles: true, button: 1 }))
    fireEvent(screen.getByRole("link", { name: server.name }), new MouseEvent("auxclick", { bubbles: true, button: 2 }))
    fireEvent.click(screen.getByRole("link", { name: server.name }))
    const header = within((await screen.findByRole("heading", { name: server.name })).closest("header")!)
    const discordLink = header.getByRole("link", { name: "Discord" })
    const websiteLink = header.getByRole("link", { name: "Website" })
    expect(discordLink).toHaveAttribute("href", discord.url)
    expect(websiteLink).toHaveAttribute("href", server.website)
    expect(discordLink).toHaveAttribute("rel", "nofollow noopener noreferrer")
    expect(websiteLink).toHaveAttribute("rel", "nofollow noopener noreferrer")
    for (const link of [discordLink, websiteLink]) {
      fireEvent.click(link)
      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }))
    }
    expect(discordLink.querySelector('[data-slot="discord-icon"]')).toBeVisible()
    expect(websiteLink.querySelector(".lucide-globe")).toBeVisible()
    expect(header.queryByRole("link", { name: "Back to directory" })).not.toBeInTheDocument()
  })

  it("shows signed daily changes under the player counts when enough history exists", async () => {
    routes["/api/servers"] = { ...many, items: [
      { ...server, dailyPlayerChange: 0.25 },
      { ...server, id: 45, name: "Declining Fixture", dailyPlayerChange: -0.073 },
      { ...server, id: 46, name: "Steady Fixture", dailyPlayerChange: 0 },
      { ...bare, dailyPlayerChange: null },
    ] }
    visit()
    const table = within(await screen.findByRole("table", { name: "Directory" }))
    for (const [name, change, direction] of [
      ["Atlas Fixture", "+25%", "1"], ["Declining Fixture", "-7.3%", "-1"], ["Steady Fixture", "0%", "0"],
    ]) {
      const playerCell = within(table.getByRole("row", { name: new RegExp(name) })).getAllByRole("cell")[1]
      const caption = within(playerCell).getByText(change)
      expect(caption).toHaveAttribute("title", "Last 24h vs. previous 24h")
      expect(caption).toHaveAttribute("data-direction", direction)
    }
    const offline = within(table.getByRole("row", { name: /Bare Fixture/ })).getAllByRole("cell")[1]
    expect(within(offline).queryByTitle("Last 24h vs. previous 24h")).not.toBeInTheDocument()
  })

  it("covers unknown routes, server URLs and actions", async () => {
    const page = visit("/missing")
    expect(await notifications().findByText("Page not found.")).toBeVisible()
    page.unmount()
    const invalidServer = visit("/servers/unknown-listing")
    expect(await notifications().findByText("Page not found.")).toBeVisible()
    invalidServer.unmount()
    visit("/account/unknown")
    expect(await notifications().findByText("Page not found.")).toBeVisible()
  })
})

describe("accounts and submissions", () => {
  it("toasts invalid fields in order and focuses the first one without submitting", async () => {
    visit("/account/sign-up")
    const email = await screen.findByLabelText("Email")
    click("Sign up")
    await notifications().findByText("Enter a valid email address.")
    expect(email).toHaveFocus()
    expect(notifications().queryByText("Enter a password.")).not.toBeInTheDocument()

    fill("Email", "test@example.com")
    click("Sign up")
    await notifications().findByText("Enter a password.")
    expect(screen.getByLabelText("Password")).toHaveFocus()
    expect(fetcher.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false)
  })

  it("shows loading and recovers from a session error", async () => {
    routes["/api/session"] = fail("csrf")
    visit("/account/add")
    expect(within(screen.getByRole("dialog")).getByText("Loading…")).toBeVisible()
    await notifications().findByText("Could not complete the request.")
    routes["/api/session"] = guest
    click("Try again")
    await screen.findByLabelText("Email")
  })

  it("signs in from the add flow then signs out, handling an error first", async () => {
    routes["POST /api/account/sign-in"] = member
    routes["POST /api/account/sign-out"] = fail()
    visit("/account/add")
    await screen.findByLabelText("Email")
    click("Sign in")
    fill("Email", "test@example.com")
    fill("Password", "password")
    click("Sign in")
    await screen.findByText(/Use the public TFS or Canary/)
    expect(screen.getByLabelText("Status port")).toHaveValue(7171)
    click("Close")
    click("Sign out")
    await notifications().findByText("Could not complete the request.")
    routes["POST /api/account/sign-out"] = guest
    click("Sign out")
    await screen.findByRole("heading", { name: "Open Tibia servers" })
  })

  it("registers and passes the rotated CSRF token", async () => {
    routes["POST /api/account/sign-up"] = member
    visit()
    click("Sign up")
    await screen.findByLabelText("Email")
    fill("Email", "test@example.com")
    fill("Password", "password fixture 2026")
    click("Sign up")
    await screen.findByRole("link", { name: "My listings" })
    const signUp = fetcher.mock.calls.find(([path]) => path === "/api/account/sign-up")
    expect(signUp?.[1].headers["X-CSRFToken"]).toBe("initial")
  })

  it("rejects a failed submission and opens a successfully verified listing", async () => {
    session = member
    routes["POST /api/servers/submit"] = fail("unreachable")
    routes["/api/servers/by-listing/atlas-fixture"] = server
    visit("/account/add")
    await screen.findByLabelText("Status host")
    fill("Status host", "atlas.example")
    fill("Status port", "24151")
    click("Check and publish")
    await notifications().findByText(/Server did not respond/)
    routes["POST /api/servers/submit"] = server
    click("Check and publish")
    await screen.findByRole("heading", { name: server.name })
    const request = fetcher.mock.calls.find(([path]) => path === "/api/servers/submit")
    expect(JSON.parse(request?.[1].body).port).toBe(24151)
  })

  it("requests a reset and confirms a new password", async () => {
    routes["POST /api/account/reset"] = { ok: true }
    routes["POST /api/account/reset/confirm"] = { ok: true }
    const page = visit("/account/reset")
    await screen.findByLabelText("Email")
    fill("Email", "test@example.com")
    click("Send reset link")
    await screen.findByText("Check your inbox")
    expect(screen.getByRole("status")).toHaveTextContent("If an account uses that email, we’ll send a reset link.")
    click("Back to sign in")
    expect(await screen.findByRole("dialog", { name: "Sign in" })).toBeVisible()
    page.unmount()
    visit("/account/reset-confirm?uid=sample&token=code")
    await screen.findByLabelText("New password")
    fill("New password", "fixture password new")
    click("Set new password")
    await screen.findByText("Password changed.")
    const reset = fetcher.mock.calls.find(([route]) => route.endsWith("reset/confirm"))
    expect(JSON.parse(reset?.[1].body)).toMatchObject({ uid: "sample", token: "code" })
  })

  it("edits, confirms, and withdraws a listing", async () => {
    session = member
    const traffic = { impressions: 0, listingClicks: 0, discordClicks: 0, websiteClicks: 0 }
    routes["/api/servers/mine"] = { items: [
      { ...server, traffic: { impressions: 200, listingClicks: 24, discordClicks: 7, websiteClicks: 13 }, discord: { status: "expired", url: "https://discord.gg/expired" } },
      { ...bare, traffic },
    ] }
    routes["PATCH /api/servers/42/manage"] = fail("invalid_input")
    routes["DELETE /api/servers/42/manage"] = { ok: true }
    visit("/account/listings")
    const sidebar = within(await screen.findByRole("navigation", { name: "My listings" }))
    const first = sidebar.getByRole("button", { name: server.name })
    const second = sidebar.getByRole("button", { name: bare.name })
    expect(first).toHaveAttribute("aria-current", "true")
    expect(screen.getByText("12%")).toBeVisible()
    fireEvent.mouseEnter(second)
    fireEvent.mouseLeave(sidebar.getByRole("button", { name: bare.name }).closest("nav")!)
    fireEvent.focus(first)
    fireEvent.blur(first)
    fireEvent.click(second)
    expect(second).toHaveAttribute("aria-current", "true")
    expect(within(screen.getByRole("region", { name: "Listing traffic" })).getByText("—")).toBeVisible()
    fireEvent.click(first)
    expect(await screen.findByRole("textbox", { name: "Description" })).toHaveTextContent(server.description)
    expect(screen.getByText("Discord invite expired")).toBeVisible()
    fill("Discord invite (optional)", "https://discord.gg/new")
    click("Save changes")
    await notifications().findByText("Check the form and try again.")
    routes["PATCH /api/servers/42/manage"] = { ...server, discord: { status: "pending", url: "https://discord.gg/new" } }
    click("Save changes")
    await screen.findByText("Changes saved.")
    expect(screen.getByText("Discord invite awaiting verification")).toBeVisible()
    const document = { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Updated listing" }] }] }
    const input = screen.getByRole("textbox", { name: "Description" }) as HTMLElement & { editor: Editor }
    act(() => { input.editor.commands.setContent(document) })
    routes["PATCH /api/servers/42/manage"] = { ...server, description: "Updated listing", descriptionDocument: document, discord: { status: "verified", url: "https://discord.gg/new" } }
    click("Save changes")
    await screen.findByText("Discord invite verified")
    fireEvent.click(second)
    fireEvent.click(first)
    expect(await screen.findByRole("textbox", { name: "Description" })).toHaveTextContent("Updated listing")
    click("Withdraw listing")
    expect(screen.getByRole("button", { name: "Confirm withdrawal" })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("button", { name: "Confirm withdrawal" }), { key: "Shift" })
    fireEvent.keyDown(screen.getByRole("button", { name: "Confirm withdrawal" }), { key: "Escape" })
    expect(screen.queryByRole("button", { name: "Confirm withdrawal" })).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("button", { name: "Withdraw listing" }), { key: "Escape" })
    click("Withdraw listing")
    click("Cancel")
    expect(fetcher.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false)
    click("Withdraw listing")
    routes["/api/servers/mine"] = { items: [] }
    click("Confirm withdrawal")
    await screen.findByText("You have no active listings.")
  })
})

it("shows sample listing metrics without editing in demo mode", async () => {
  session = { ...member, demo: true }
  routes["/api/servers/mine"] = { items: [{ ...server, traffic: { impressions: 100, listingClicks: 10, discordClicks: 4, websiteClicks: 8 } }] }
  visit("/account/listings")
  expect(await screen.findByText("Sample traffic · read-only demo")).toBeVisible()
  expect(screen.getByText("10%")).toBeVisible()
  expect(screen.queryByRole("button", { name: "Withdraw listing" })).not.toBeInTheDocument()
})

it("shows one retry toast for a failed request shared by several chart sections", async () => {
  routes["/api/charts?range=7d"] = fail()
  routes["/api/charts/popularity"] = { total: 0, worlds: [], otherPlayers: 0, client: [], pvp: [] }
  routes["/api/charts/movers"] = { gains: [], losses: [], comparable: 0 }
  visit("/charts")
  await notifications().findByText("Could not complete the request.")
  expect(notifications().getAllByRole("button", { name: "Try again" })).toHaveLength(1)
  routes["/api/charts?range=7d"] = { points: [], clientHistory: { series: [], points: [] }, pvpHistory: { series: [], points: [] }, drops: [] }
  fireEvent.click(notifications().getByRole("button", { name: "Try again" }))
  await screen.findByText("No comparable drops in this range.")
  await waitFor(() => expect(notifications().queryByText("Could not complete the request.")).not.toBeInTheDocument())
})

describe("search and modal edge cases", () => {
  it("opens sign-in and sign-up without a new page and keeps demo publishing disabled", async () => {
    session = { ...guest, demo: true }
    routes["POST /api/account/sign-in"] = { ...member, demo: true }
    visit()
    await screen.findByText("No listings yet")
    expect(screen.queryByText("Demo")).not.toBeInTheDocument()
    click("Sign in")
    await screen.findByLabelText("Email")
    click("Sign up")
    expect(screen.getByRole("dialog", { name: "Sign up" })).toBeVisible()
    click("Sign in")
    fill("Email", "test@example.com")
    fill("Password", "password")
    click("Sign in")
    await screen.findByRole("link", { name: "My listings" })
    routes["/api/servers/mine"] = { items: [] }
    fireEvent.click(screen.getByRole("link", { name: "My listings" }))
    await screen.findByText("You have no active listings.")
    click("New listing")
    expect(screen.getByRole("dialog", { name: "Add a server" })).toBeVisible()
    expect(screen.getByText("Server publishing is disabled in demo mode.")).toBeVisible()
    expect(screen.getByRole("button", { name: "Check and publish" })).toBeDisabled()
    click("Close")
  })

  it("returns to listings when sign-in came from the listings page", async () => {
    routes["POST /api/account/sign-in"] = member
    routes["/api/servers/mine"] = { items: [] }
    visit("/account/listings")
    const main = within(screen.getByRole("main"))
    await main.findByRole("heading", { name: "My listings" })
    fireEvent.click(await main.findByRole("link", { name: "Sign in" }))
    await screen.findByLabelText("Email")
    fill("Email", "test@example.com")
    click("Forgot password?")
    await screen.findByRole("dialog", { name: "Reset your password" })
    click("Back to sign in")
    expect(screen.getByLabelText("Email")).toHaveValue("test@example.com")
    fill("Password", "password")
    click("Sign in")
    await screen.findByText("You have no active listings.")
  })

  it("keeps email in the account dialog and toggles password visibility", async () => {
    routes["POST /api/account/sign-in"] = fail("invalid_credentials")
    visit()
    click("Sign in")
    await screen.findByLabelText("Email")
    fill("Email", "recovery@example.com")
    fill("Password", "test password")
    click("Show password")
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text")
    click("Hide password")
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password")
    click("Sign in")
    await notifications().findByText("The email or password is incorrect.")
    expect(within(screen.getByRole("dialog")).queryByRole("alert")).not.toBeInTheDocument()
    fireEvent.click(notifications().getByRole("button", { name: "Dismiss notification" }))
    await waitFor(() => expect(notifications().queryByText("The email or password is incorrect.")).not.toBeInTheDocument())
    click("Forgot password?")
    const reset = within(await screen.findByRole("dialog", { name: "Reset your password" }))
    expect(reset.getByLabelText("Email")).toHaveValue("recovery@example.com")
    expect(reset.queryByLabelText("Password")).not.toBeInTheDocument()
    click("Back to sign in")
    expect(screen.getByLabelText("Email")).toHaveValue("recovery@example.com")
  })

  it("ignores errors from an obsolete request", async () => {
    let reject!: (reason: Error) => void
    fetcher.mockImplementation((url) => url === "/api/servers?"
      ? new Promise((_resolve, deny) => { reject = deny })
      : Promise.resolve({ ok: true, json: async () => guest }))
    const view = visit()
    view.unmount()
    await act(async () => { reject(new Error("obsolete")) })
    expect(screen.queryByText("obsolete")).not.toBeInTheDocument()
  })
})
