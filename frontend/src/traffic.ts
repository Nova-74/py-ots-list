import { useEffect, useRef, type MouseEvent } from "react"
import type { Directory, ListingTraffic } from "./api"

type LinkEvent = "discordClicks" | "websiteClicks"

function recordTraffic(events: Partial<Record<keyof ListingTraffic, number[]>>) {
  const csrf = document.cookie.split("; ").find((cookie) => cookie.startsWith("csrftoken="))?.slice(10)
  if (!csrf) return
  void fetch("/api/servers/traffic", {
    method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
    body: JSON.stringify(events),
  }).catch(() => undefined)
}

export function trackListingLink(event: MouseEvent, kind: LinkEvent, id: number) {
  if (event.button > 1) return
  recordTraffic({ [kind]: [id] })
}

function newImpressions(seen: Set<number>, ids: number[]) {
  return ids.filter((id) => {
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function useDirectoryTraffic(data?: Directory) {
  const root = useRef<HTMLElement>(null)
  const seen = useRef(new Set<number>())
  const opened = useRef(new Set<number>())

  useEffect(() => {
    if (!data || typeof IntersectionObserver === "undefined") return
    const cells = Array.from(root.current!.querySelectorAll<HTMLElement>("[data-impression-id]"))
    const idOf = (node: Element) => Number(node.getAttribute("data-impression-id"))
    const observer = new IntersectionObserver((entries) => {
      if (document.visibilityState !== "visible") return
      const inView = entries.filter((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)
      const ids = newImpressions(seen.current, inView.map(({ target }) => idOf(target)))
      if (ids.length) recordTraffic({ impressions: ids })
    }, { threshold: 0.5 })
    function observe() {
      observer.disconnect()
      if (document.visibilityState === "visible") cells.filter((cell) => !seen.current.has(idOf(cell))).forEach((cell) => observer.observe(cell))
    }
    observe()
    document.addEventListener("visibilitychange", observe)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", observe)
    }
  }, [data])

  function openListing(event: MouseEvent, id: number) {
    if (!data || event.button > 1 || opened.current.has(id)) return
    opened.current.add(id)
    const impressions = newImpressions(seen.current, [id])
    recordTraffic(impressions.length ? { impressions, listingClicks: [id] } : { listingClicks: [id] })
  }

  return { root, openListing }
}
