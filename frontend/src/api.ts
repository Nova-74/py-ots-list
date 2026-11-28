import { useCallback, useEffect, useId, useState } from "react"
import type { JSONContent } from "@tiptap/core"
import { toast } from "@/components/ui/toast"
import { errorKey, translator, type Locale, type Pvp } from "./i18n"

export type Session = { email: string | null; csrf: string; demo: boolean }
export type Status = "online" | "offline" | "stale"
export type DiscordListing = {
  status: "pending" | "verified" | "expired"; url: string | null
  members: number | null; online: number | null; checkedAt: string | null
}
export type DiscordStatistics = { listings: number; communities: number; memberships: number | null }
export type DescriptionDocument = JSONContent
export type Server = {
  id: number; host: string; port: number; name: string; listing: string; status: Status; pvp: Pvp | "";
  players: number | null; maximum: number; peak: number; uptime: number; client: string;
  country: string; engine: string; website: string; description: string; experience: string;
  descriptionDocument?: DescriptionDocument | null;
  checkedAt: string; createdAt: string; discord?: DiscordListing | null;
}
export type ListingTraffic = { impressions: number; listingClicks: number; discordClicks: number; websiteClicks: number }
export type OwnedListing = Server & { traffic: ListingTraffic }
export type Summary = { servers: number; online: number; players: number; checkedAt: string | null }
export type Directory = { items: (Server & { dailyPlayerChange?: number | null })[]; page: number; pages: number; summary: Summary; countries: string[]; clients: string[] }
export type Stat = { servers: number; players: number }
export type Statistics = { summary: Summary; discord: DiscordStatistics; country: (Stat & { country: string })[]; engine: (Stat & { engine: string })[] }
export const historyRanges = ["24h", "7d", "30d"] as const
export type HistoryRange = (typeof historyRanges)[number]
export type PlayerChange = { server_id: number; name: string; listing: string; change: number }
export type ActivityPoint = { at: number; players: number | null; online: number | null; checked: number | null }
export type ShareHistory = { series: string[]; points: { at: number; players: Record<string, number> }[] }
export type DailyMovers = { gains: PlayerChange[]; losses: PlayerChange[]; comparable: number }
export type ChartHistory = {
  points: ActivityPoint[]
  comparable: number
  drops: PlayerChange[]
  clientHistory: ShareHistory
  pvpHistory: ShareHistory
  gains: PlayerChange[]
  losses: PlayerChange[]
}
export type Popularity = {
  total: number
  worlds: { id: number; name: string; listing: string; players: number }[]
  otherPlayers: number
  client: { name: string | null; players: number }[]
  pvp: { name: Pvp | ""; players: number }[]
}
export type History = { points: { at: number; players: number | null }[]; interval: number }

export async function request<T>(path: string, options?: RequestInit) {
  const response = await fetch("/api" + path, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "failed")
  return data as T
}

export function write<T>(path: string, method: string, data: object, csrf: string, locale: Locale) {
  return request<T>(path, {
    method,
    headers: { "Content-Type": "application/json", "X-CSRFToken": csrf, "Accept-Language": locale },
    body: JSON.stringify(data),
  })
}

export type Load<T> = { data?: T; latest?: T; error?: string; retry: () => void }
export function useResource<T>(path: string, locale: Locale): Load<T> {
  const notice = useId()
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    request<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ path, data }) },
      (error: Error) => { if (!controller.signal.aborted) setResult({ path, error: error.message }) },
    )
    return () => controller.abort()
  }, [path, version])
  const retry = useCallback(() => { setResult(undefined); setVersion((value) => value + 1) }, [])
  const error = result?.path === path ? result.error : undefined
  useEffect(() => {
    if (!error) return
    const t = translator(locale)
    toast.error(t(errorKey(error)), {
      id: notice, duration: Infinity, dismissible: false, closeLabel: t("dismissNotification"),
      action: { label: t("retry"), onClick: retry },
    })
    return () => { toast.dismiss(notice) }
  }, [error, path, locale, notice, retry])
  return {
    latest: result?.data,
    data: result?.path === path ? result.data : undefined,
    error,
    retry,
  }
}
