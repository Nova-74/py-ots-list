import { Box, Caption, ExternalLink, FactLabel, FactList, FactValue, PageHeader, PageSection, Text } from "@/components/ui/layout"
import { useState } from "react"
import { Globe } from "lucide-react"
import { Navigate, useLocation, useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { DiscordIcon } from "@/components/ui/discord-icon"
import { ServerDescription } from "@/components/ui/server-description"
import { TimeSeriesChart } from "@/components/ui/chart"
import { ButtonGroup } from "@/components/ui/button-group"
import { historyRanges, type History, type HistoryRange, type Server, useResource } from "./api"
import { region } from "./i18n"
import { address, Loaded, serverPath, ServerStatus, type Ui } from "./shared"
import { trackListingLink } from "./traffic"

function PlayerChart({ id, t, locale }: Ui & { id: number }) {
  const [range, setRange] = useState<HistoryRange>("24h")
  const load = useResource<History>(`/servers/${id}/history?range=${range}`, locale)
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
  const label = (point: unknown) => date.format(Number(point))
  const tick = new Intl.DateTimeFormat(locale, range === "24h"
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" }).format
  const count = new Intl.NumberFormat(locale).format
  return <PageSection id="player-history" className="server-history" title={t("history")}
    description={<Text>{t(range === "24h" ? "samples" : "hourly")}</Text>}
    actions={<ButtonGroup aria-label={t("history")}>{historyRanges.map((value) => <Button key={value} type="button" size="sm" variant="outline"
        aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}</ButtonGroup>}>
    <Loaded load={load} t={t}>{({ points }) => {
      const successful = points.filter((point) => point.players !== null)
      if (!successful.length) return <Text className="message">{t("noHistory")}</Text>
      return <>
        <TimeSeriesChart points={points.map(({ at, players }) => ({ at, value: players }))} label={label} tickLabel={tick}
          valueLabel={count} seriesName={t("players")}
          stroke="var(--chart-green)" showDots={successful.length <= 12} />
        <FactList className="server-history-summary">
          <Box><FactLabel>{t("sampleCount")}</FactLabel><FactValue>{count(successful.length)}</FactValue></Box>
          <Box><FactLabel>{t("rangePeak")}</FactLabel><FactValue>{count(Math.max(...successful.map((point) => point.players!)))}</FactValue></Box>
          <Box><FactLabel>{t("lastSample")}</FactLabel><FactValue>{label(successful[successful.length - 1].at)}</FactValue></Box>
        </FactList>
      </>
    }}</Loaded>
  </PageSection>
}

function ServerInformation({ server, t, locale }: Ui & { server: Server }) {
  return <Box className="server-information">
    {(server.descriptionDocument || server.description) && <PageSection title={t("description")} className="server-information-description">
      <ServerDescription document={server.descriptionDocument} plain={server.description} />
    </PageSection>}
    <Box className="server-information-data">
      <PageSection title={t("serverDetails")}>
        <FactList className="server-facts">
          <Box><FactLabel>{t("client")}</FactLabel><FactValue>{server.client || "—"}</FactValue></Box>
          <Box><FactLabel>{t("engine")}</FactLabel><FactValue>{server.engine || "—"}</FactValue></Box>
          <Box><FactLabel>{t("country")}</FactLabel><FactValue>{server.country ? region(locale, server.country) : "—"}</FactValue></Box>
          <Box><FactLabel>{t("pvp")}</FactLabel><FactValue>{server.pvp ? t(server.pvp) : "—"}</FactValue></Box>
          <Box><FactLabel>{t("checked")}</FactLabel><FactValue>{new Date(server.checkedAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</FactValue></Box>
        </FactList>
      </PageSection>
      {server.discord && <PageSection title={t("discord")}>
        <FactList className="server-facts">
          <Box><FactLabel>{t("discordMembers")}</FactLabel><FactValue>{server.discord.members == null ? "—" : `≈${server.discord.members.toLocaleString(locale)}`}</FactValue></Box>
          <Box><FactLabel>{t("discordOnline")}</FactLabel><FactValue>{server.discord.online == null ? "—" : `≈${server.discord.online.toLocaleString(locale)}`}</FactValue></Box>
        </FactList>
      </PageSection>}
    </Box>
  </Box>
}

function ServerLinks({ server, t }: { server: Server; t: Ui["t"] }) {
  const discord = server.discord?.url
  if (!discord && !server.website) return null
  return <Box className="server-actions">
    {discord && <Button asChild variant="outline" size="sm">
      <ExternalLink href={discord} target="_blank" rel="nofollow noopener noreferrer"
        onClick={(event) => trackListingLink(event, "discordClicks", server.id)} onAuxClick={(event) => trackListingLink(event, "discordClicks", server.id)}>
        <DiscordIcon />{t("discord")}
      </ExternalLink>
    </Button>}
    {server.website && <Button asChild variant="outline" size="sm">
      <ExternalLink href={server.website} target="_blank" rel="nofollow noopener noreferrer"
        onClick={(event) => trackListingLink(event, "websiteClicks", server.id)} onAuxClick={(event) => trackListingLink(event, "websiteClicks", server.id)}>
        <Globe aria-hidden="true" />{t("website")}
      </ExternalLink>
    </Button>}
  </Box>
}

export default function DetailPage({ t, locale }: Ui) {
  const { listing } = useParams()
  const load = useResource<Server>(`/servers/by-listing/${encodeURIComponent(listing!)}`, locale)
  const server = load.data ?? (load.latest?.listing === listing ? load.latest : undefined)
  const { pathname, search, hash } = useLocation()
  const count = new Intl.NumberFormat(locale).format
  return <>
    <PageHeader title={server?.name ?? t("name")}
      description={server && <Box className="server-title-details">
        <Text className="number">{address(server)}</Text>
        <ServerStatus server={server} t={t} />
      </Box>}
      actions={server && <ServerLinks server={server} t={t} />} />
    <Loaded load={{ ...load, data: server }} t={t}>{(server) => {
      const path = serverPath(server.listing)
      return <>
        {pathname !== path && <Navigate to={{ pathname: path, search, hash }} replace />}
        <FactList className="server-metrics">
          <Box><FactLabel>{t("players")}</FactLabel><FactValue>
            {server.players?.toLocaleString(locale) ?? "—"} <Caption className="inline">/ {count(server.maximum || Infinity)}</Caption>
          </FactValue></Box>
          <Box><FactLabel>{t("peak")}</FactLabel><FactValue>{count(server.peak)}</FactValue></Box>
          <Box><FactLabel>{t("uptime")}</FactLabel><FactValue>{server.uptime.toLocaleString(locale)}%</FactValue></Box>
        </FactList>
        <PlayerChart key={server.id} id={server.id} t={t} locale={locale} />
        <ServerInformation server={server} t={t} locale={locale} />
      </>
    }}</Loaded>
  </>
}
