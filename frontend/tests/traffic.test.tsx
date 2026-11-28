import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import type { Directory } from "../src/api"
import { trackListingLink, useDirectoryTraffic } from "../src/traffic"

const data: Directory = {
  items: [], page: 1, pages: 1, summary: { servers: 0, online: 0, players: 0, checkedAt: null }, countries: [], clients: [],
}

function Visit({ current }: { current?: Directory }) {
  const { root, openListing } = useDirectoryTraffic(current)
  return <section ref={root}>
    {[1, 2, 3, 4].map((id) => <button key={id} data-impression-id={id}
      onClick={(event) => openListing(event, id)} onAuxClick={(event) => openListing(event, id)}>{id}</button>)}
    <button onAuxClick={(event) => trackListingLink(event, "discordClicks", 1)}>Discord</button>
  </section>
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("counts first in-view impressions and listing clicks within each directory visit", async () => {
  const observe = vi.fn()
  const disconnect = vi.fn()
  let deliver!: IntersectionObserverCallback
  vi.stubGlobal("IntersectionObserver", class {
    observe = observe
    disconnect = disconnect
    constructor(callback: IntersectionObserverCallback) { deliver = callback }
  })
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible")
  vi.spyOn(document, "cookie", "get").mockReturnValue("other=1; csrftoken=abc")
  const fetcher = vi.fn().mockRejectedValue(new Error("offline"))
  vi.stubGlobal("fetch", fetcher)
  const visit = render(<Visit />)
  const button = (name: string) => screen.getByRole("button", { name })
  fireEvent.click(button("1"))
  expect(fetcher).not.toHaveBeenCalled()

  visit.rerender(<Visit current={data} />)
  expect(observe).toHaveBeenCalledTimes(4)
  const event = (name: string, intersectionRatio: number, isIntersecting = true) => ({
    target: button(name), intersectionRatio, isIntersecting,
  }) as IntersectionObserverEntry
  const intersections = [event("1", 0.5), event("2", 0.75), event("3", 0.25), event("4", 0, false)]
  const send = () => deliver(intersections, {} as IntersectionObserver)
  visibility.mockReturnValue("hidden")
  document.dispatchEvent(new Event("visibilitychange"))
  send()
  expect(observe).toHaveBeenCalledTimes(4)
  expect(fetcher).not.toHaveBeenCalled()
  visibility.mockReturnValue("visible")
  document.dispatchEvent(new Event("visibilitychange"))
  send()
  send()
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0][1]).toMatchObject({ keepalive: true, headers: { "X-CSRFToken": "abc" } })
  document.dispatchEvent(new Event("visibilitychange"))
  expect(observe).toHaveBeenCalledTimes(10)

  fireEvent.click(button("1"))
  fireEvent.click(button("1"))
  fireEvent(button("3"), new MouseEvent("auxclick", { bubbles: true, button: 1 }))
  fireEvent(button("4"), new MouseEvent("auxclick", { bubbles: true, button: 2 }))
  fireEvent(button("Discord"), new MouseEvent("auxclick", { bubbles: true, button: 2 }))
  fireEvent(button("Discord"), new MouseEvent("auxclick", { bubbles: true, button: 1 }))
  expect(fetcher.mock.calls.map(([, request]) => JSON.parse(request.body))).toEqual([
    { impressions: [1, 2] }, { listingClicks: [1] }, { impressions: [3], listingClicks: [3] }, { discordClicks: [1] },
  ])
  visit.unmount()
  expect(disconnect).toHaveBeenCalledTimes(5)
})
