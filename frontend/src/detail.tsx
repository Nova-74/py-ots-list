import { Box, ExternalLink, FactLabel, FactList, FactValue, Link, PageHeader, PageSection, Section, Text } from "@/components/ui/layout"
import { useState } from "react"
import { ArrowLeft, ExternalLink as ExternalIcon } from "lucide-react"
import { useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { TimeSeriesChart } from "@/components/ui/chart"
import { ButtonGroup } from "@/components/ui/button-group"
import { historyRanges, type History, type HistoryRange, type Server, useResource } from "./api"
import { region } from "./i18n"
import { address, Loaded, ServerStatus, type Ui } from "./shared"

function PlayerChart({ id, t, locale }: Ui & { id: number }) {
  const [range, setRange] = useState<HistoryRange>("24h")
  const load = useResource<History>(`/servers/${id}/history?range=${range}`)
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
  const label = (point: unknown) => date.format(Number(point))
  const count = new Intl.NumberFormat(locale).format
  return <PageSection title={t("history")} description={<Text>{t(range === "24h" ? "samples" : "hourly")}</Text>}
    actions={<ButtonGroup aria-label={t("history")}>{historyRanges.map((value) => <Button key={value} type="button" size="sm" variant="outline"
        aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}</ButtonGroup>}>
    <Loaded load={load} t={t}>{({ points }) => {
      const successful = points.filter((point) => point.players !== null)
      if (!successful.length) return <Text className="message">{t("noHistory")}</Text>
      return <>
        <TimeSeriesChart points={points.map(({ at, players }) => ({ at, value: players }))} label={label} valueLabel={count} seriesName={t("players")}
          stroke="var(--chart-green)" showDots={successful.length <= 12} />
        <Text className="chart-summary">{t("sampleCount")}: {successful.length} · {t("peak")}: {Math.max(...successful.map((point) => point.players!))} · {t("lastSample")}: {label(successful[successful.length - 1].at)}</Text>
      </>
    }}</Loaded>
  </PageSection>
}

export default function DetailPage({ t, locale }: Ui) {
  const { id } = useParams()
  const load = useResource<Server>("/servers/" + id)
  return <>
    <PageHeader title={load.data?.name ?? t("name")}
      description={load.data && <Box className="server-title-details">
        <Text className="number">{address(load.data)}</Text>
        <ServerStatus server={load.data} t={t} />
      </Box>}
      actions={<Link className="back" to="/"><ArrowLeft size={16} />{t("back")}</Link>} />
    <Loaded load={load} t={t}>{(server) => <>
      <Section className="detail-panel">
        <FactList className="detail-facts">
          <Box><FactLabel>{t("players")}</FactLabel><FactValue>{server.players ?? "—"} / {server.maximum || "∞"}</FactValue></Box>
          <Box><FactLabel>{t("peak")}</FactLabel><FactValue>{server.peak}</FactValue></Box>
          <Box><FactLabel>{t("uptime")}</FactLabel><FactValue>{server.uptime.toLocaleString(locale)}%</FactValue></Box>
          <Box><FactLabel>{t("client")}</FactLabel><FactValue>{server.client || "—"}</FactValue></Box>
          <Box><FactLabel>{t("engine")}</FactLabel><FactValue>{server.engine || "—"}</FactValue></Box>
          <Box><FactLabel>{t("country")}</FactLabel><FactValue>{server.country ? region(locale, server.country) : "—"}</FactValue></Box>
          <Box><FactLabel>{t("pvp")}</FactLabel><FactValue>{server.pvp ? t(server.pvp) : "—"}</FactValue></Box>
          {server.discord && <>
            <Box><FactLabel>{t("discordMembers")}</FactLabel><FactValue>{server.discord.members == null ? "—" : `≈${server.discord.members.toLocaleString(locale)}`}</FactValue></Box>
            <Box><FactLabel>{t("discordOnline")}</FactLabel><FactValue>{server.discord.online == null ? "—" : `≈${server.discord.online.toLocaleString(locale)}`}</FactValue></Box>
          </>}
          <Box><FactLabel>{t("checked")}</FactLabel><FactValue>{new Date(server.checkedAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</FactValue></Box>
        </FactList>
        {server.description && <Text className="description">{server.description}</Text>}
        {server.discord?.url && <ExternalLink className="back" href={server.discord.url} target="_blank" rel="noopener noreferrer">
          {t("joinDiscord")} <ExternalIcon size={14} />
        </ExternalLink>}
        {server.website && <ExternalLink className="back" href={server.website} target="_blank" rel="noopener noreferrer">{t("website")} <ExternalIcon size={14} /></ExternalLink>}
      </Section>
      <PlayerChart key={server.id} id={server.id} t={t} locale={locale} />
    </>}</Loaded>
  </>
}
