import { useState } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { RankedBarChart, TimeSeriesChart } from "@/components/ui/chart"
import { Box, Heading, Section, Subheading, Text } from "@/components/ui/layout"
import { historyRanges, type ChartHistory, type HistoryRange, type Statistics, useResource } from "./api"
import { region } from "./i18n"
import { Loaded, type Ui } from "./shared"

const trends = [
  { key: "players", heading: "players" },
  { key: "online", heading: "responding" },
] as const

export default function ChartsPage({ t, locale }: Ui) {
  const [range, setRange] = useState<HistoryRange>("24h")
  const timeline = useResource<ChartHistory>(`/charts?range=${range}`)
  const stats = useResource<Statistics>("/statistics")
  const shortRange = range === "24h"
  const tickDate = new Intl.DateTimeFormat(locale, shortRange
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" })
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" })
  const number = new Intl.NumberFormat(locale)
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
      <Loaded load={timeline} t={t}>{({ points }) => {
        const samples = points.filter(({ online }) => online !== null)
        if (!samples.length) return <Text className="message">{t("noChartHistory")}</Text>
        return <>
          <Box className="chart-pair">{trends.map(({ key, heading }) => <Section key={key} aria-label={t(heading)}>
            <Subheading>{t(heading)}</Subheading>
            <TimeSeriesChart points={points.map((point) => ({ at: point.at, value: point[key] }))}
              label={label} tickLabel={tickDate.format} seriesName={t(heading)} showDots={samples.length <= 12} />
          </Section>)}</Box>
          <Text className="chart-summary">{t("observedActivity")}</Text>
          <Text className="sr-only">{t("lastSample")} {label(samples[samples.length - 1].at)}</Text>
        </>
      }}</Loaded>
    </Section>
    <Loaded load={stats} t={t}>{({ country, engine }) => {
      const groups = [
        { heading: "topCountries", rows: country.slice(0, 8).map((row) => ({ name: region(locale, row.country), value: row.servers })) },
        { heading: "topEngines", rows: engine.slice(0, 8).map((row) => ({ name: row.engine, value: row.servers })) },
      ] as const
      return <Box className="chart-pair charts-breakdowns">{groups.map(({ heading, rows }) => <Section key={heading} aria-label={t(heading)}>
        <Subheading>{t(heading)}</Subheading>
        {rows.length ? <RankedBarChart label={t(heading)} rows={rows} format={number.format} />
          : <Text className="chart-summary">{t("none")}</Text>}
      </Section>)}</Box>
    }}</Loaded>
  </>
}
