import { useState } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { RankedBarChart, ShareChart, TimeSeriesChart } from "@/components/ui/chart"
import { Box, Heading, Section, Subheading, Text } from "@/components/ui/layout"
import { historyRanges, type ChartHistory, type HistoryRange, type PlayerChange, type Popularity, useResource } from "./api"
import { Loaded, type Ui } from "./shared"

const trends = [
  { key: "players", heading: "players" },
  { key: "online", heading: "responding" },
] as const

export default function ChartsPage({ t, locale }: Ui) {
  const [range, setRange] = useState<HistoryRange>("24h")
  const timeline = useResource<ChartHistory>(`/charts?range=${range}`)
  const popularity = useResource<Popularity>("/charts/popularity")
  const shortRange = range === "24h"
  const tickDate = new Intl.DateTimeFormat(locale, shortRange
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" })
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" })
  const label = (value: unknown) => fullDate.format(Number(value))

  return <>
    <Heading className="charts-heading">{t("charts")}</Heading>
    <Section className="charts-activity" aria-label={t("activity")}>
      <Box className="panel-heading">
        <Box>
          <Subheading>{t("activity")}</Subheading>
          <Text>{t(shortRange ? "chartSamples" : "chartHours")}</Text>
        </Box>
        <ButtonGroup aria-label={t("chartRange")}>
          {historyRanges.map((value) => <Button key={value} size="sm" type="button" variant="outline"
            aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}
        </ButtonGroup>
      </Box>
      <Loaded load={timeline} t={t}>{({ points, gains, losses }) => {
        const samples = points.filter(({ online }) => online !== null)
        return <>
          {samples.length ? <>
            <Box className="chart-pair">{trends.map(({ key, heading }) => <Section key={key} aria-label={t(heading)}>
              <Subheading>{t(heading)}</Subheading>
              <TimeSeriesChart points={points.map((point) => ({ at: point.at, value: point[key] }))}
                label={label} tickLabel={tickDate.format} seriesName={t(heading)} showDots={samples.length <= 12} />
            </Section>)}</Box>
            <Text className="chart-summary">{t("observedActivity")}</Text>
            <Text className="sr-only">{t("lastSample")} {label(samples[samples.length - 1].at)}</Text>
          </> : <Text className="message">{t("noChartHistory")}</Text>}
          <PlayerChanges gains={gains} losses={losses} shortRange={shortRange} t={t} locale={locale} />
        </>
      }}</Loaded>
    </Section>
    <Section className="charts-popularity" aria-label={t("popularity")}>
      <Subheading>{t("popularity")}</Subheading>
      <Loaded load={popularity} t={t}>{(data) => <PlayerPopularity {...data} t={t} locale={locale} />}</Loaded>
    </Section>
  </>
}

function PlayerChanges({ gains, losses, shortRange, t, locale }: Ui & {
  gains: PlayerChange[]; losses: PlayerChange[]; shortRange: boolean
}) {
  const scale = Math.max(1, ...[...gains, ...losses].map(({ change }) => Math.abs(change)))
  const signed = new Intl.NumberFormat(locale, { signDisplay: "always" })
  const groups = [
    { heading: "gains", empty: "noGains", changes: gains },
    { heading: "losses", empty: "noLosses", changes: losses },
  ] as const

  return <Section className="charts-movers" aria-label={t("movers")}>
    <Subheading>{t("movers")}</Subheading>
    <Text className="chart-summary">{t(shortRange ? "moverHours" : "moverDays")}</Text>
    <Box className="chart-pair">{groups.map(({ heading, empty, changes }) => <Section key={heading} aria-label={t(heading)}>
      <Subheading>{t(heading)}</Subheading>
      {changes.length ? <RankedBarChart label={t(heading)} max={scale} format={signed.format}
        rows={changes.map(({ server_id, name, change }) => ({ id: server_id, name, value: change, href: `/servers/${server_id}` }))} />
        : <Text className="chart-summary">{t(empty)}</Text>}
    </Section>)}</Box>
  </Section>
}

function PlayerPopularity({ total, client, pvp, t, locale }: Popularity & Ui) {
  if (!total) return <Text className="chart-summary">{t("noOnlinePlayers")}</Text>
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 })
  const share = (value: number) => percent.format(value / total)
  const clientRows = client.map(({ name, players }) => ({
    id: JSON.stringify(name), name: name === null ? t("otherClients") : name || t("unknownChartCategory"), value: players,
  }))
  const pvpRows = pvp.map(({ name, players }) => ({
    id: name, name: t(name || "unknownChartCategory"), value: players,
  }))
  return <Box className="chart-pair">
    <Section aria-label={t("clientShare")}>
      <Subheading>{t("clientShare")}</Subheading>
      <ShareChart label={t("clientShare")} rows={clientRows} total={total} count={number.format} share={share} />
    </Section>
    <Section aria-label={t("pvpShare")}>
      <Subheading>{t("pvpShare")}</Subheading>
      <RankedBarChart label={t("pvpShare")} rows={pvpRows} max={total} format={share} />
    </Section>
  </Box>
}
