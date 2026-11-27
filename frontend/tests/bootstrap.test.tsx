import { screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"

it("boots in the saved appearance", async () => {
  document.body.innerHTML = '<div id="root"></div>'
  localStorage.setItem("ots-list.theme", "light")
  localStorage.setItem("ots-list.locale", "pl")
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true, json: async () => ({ email: null, csrf: "initial", items: [], page: 1, pages: 1,
      summary: { servers: 0, online: 0, players: 0 }, countries: [], clients: [] }),
  })))
  await import("../src/main")
  expect(await screen.findByRole("heading", { name: "Serwery Open Tibia" })).toBeVisible()
  expect(document.documentElement).not.toHaveClass("dark")
})
