import { useState } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { ActivityHeatmap, CheckStrip, DivergingChart, RankedBarChart, ShareChart, ShareTimeline, TimeSeriesChart } from "@/components/ui/chart"
import { Box, Inline, PageHeader, PageSection, Section, Text } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { historyRanges, type ActivityPoint, type ChartHistory, type CheckHistory, type DailyMovers, type Load, type DiscordHistory, type HistoryRange, type Popularity, type Reliability, type ShareHistory, useResource } from "./api"
import { pvpTypes, type Pvp } from "./i18n"
import { Loaded, type Ui } from "./shared"

function useChartFormat(locale: Ui["locale"], range: HistoryRange) {
  const tick = new Intl.DateTimeFormat(locale, range === "24h"
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" }).format
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format
  return {
    tick, date: (value: unknown) => full(Number(value)),
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format,
    percent: new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format,
  }
}

type ChartFormat = ReturnType<typeof useChartFormat>

function shareColors(keys: readonly string[]) {
  const categories = [...new Set(keys.filter((key) => key.startsWith("value:")))]
  return new Map([
    ["other", "var(--chart-other)"], ["unreported", "var(--chart-unreported)"], ["untracked", "var(--chart-untracked)"],
    ...categories.map((key, index) => [key, `var(--chart-category-${index + 1})`] as const),
  ])
}

const pvpColors = shareColors(pvpTypes.map((key) => `value:${key}`))
const versionKey = (version: string | null) => version ? `value:${version}` : version === null ? "other" : "unreported"

export default function ChartsPage({ t, locale }: Ui) {
  const [range, setRange] = useState<HistoryRange>("7d")
  const timeline = useResource<ChartHistory>(`/charts?range=${range}`)
  const popularity = useResource<Popularity>("/charts/popularity")
  const daily = useResource<DailyMovers>("/charts/movers")
  const format = useChartFormat(locale, range)
  const clientColors = shareColors([
    ...(popularity.data?.client.map(({ name }) => versionKey(name)) ?? []),
    ...(timeline.data?.clientHistory.series ?? []),
  ])

  return <>
    <PageHeader title={t("charts")} actions={<ButtonGroup aria-label={t("chartRange")}>
      {historyRanges.map((value) => <Button key={value} size="sm" type="button" variant="outline"
        aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}
    </ButtonGroup>} />
    <Box className="charts-content">
      <PageSection id="activity" title={t("activity")} description={<Text>{t(range === "24h" ? "chartSamples" : "chartHours")}</Text>}>
        <Loaded load={timeline} t={t}>{({ points }) => <Activity points={points} range={range} format={format} t={t} locale={locale} />}</Loaded>
      </PageSection>
      <PageSection id="movers" title={t("movers")}>
        <PlayerChanges daily={daily} timeline={timeline} t={t} locale={locale} />
      </PageSection>
      <PageSection id="reliability" title={t("reliability")}>
        <Loaded load={timeline} t={t}>{({ points }) => <ResponseHistory points={points} format={format} t={t} />}</Loaded>
        <ReliabilityPanel range={range} format={format} t={t} />
      </PageSection>
      <PageSection id="popularity" title={t("popularity")} description={<Text>{t("nowData")}</Text>}>
        <Loaded load={popularity} t={t}>{(data) => <PlayerPopularity data={data} clientColors={clientColors} format={format} t={t} />}</Loaded>
        <PageSection level={3} title={t("historicalShare")}>
          <Loaded load={timeline} t={t}>{({ clientHistory, pvpHistory }) =>
            <PopularityHistory client={clientHistory} pvp={pvpHistory} clientColors={clientColors} format={format} t={t} />}</Loaded>
        </PageSection>
      </PageSection>
      <PageSection id="discord" title={t("discordCommunity")}>
        <DiscordPanel range={range} format={format} t={t} />
      </PageSection>
    </Box>
  </>
}

function Activity({ points, range, format, t, locale }: Ui & { points: ActivityPoint[]; range: HistoryRange; format: ChartFormat }) {
  const observed = points.filter(({ checked }) => checked !== null)
  if (!observed.length) return <Text className="message">{t("noChartHistory")}</Text>
  const weekdays = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format
  return <>
    <Box className="chart-pair">
      <PageSection level={3} title={t("players")}>
        <TimeSeriesChart points={points.map(({ at, players }) => ({ at, value: players }))}
          label={format.date} tickLabel={format.tick} valueLabel={format.number} seriesName={t("players")}
          stroke="var(--chart-green)" showDots={observed.length <= 12} />
      </PageSection>
      <PageSection level={3} title={t("responding")}>
        <TimeSeriesChart points={points.map(({ at, online }) => ({ at, value: online }))}
          label={format.date} tickLabel={format.tick} seriesName={t("responding")} showDots={observed.length <= 12} />
      </PageSection>
    </Box>
    <Text className="chart-summary">{t("observedActivity")}</Text>
    {range !== "24h" && <PageSection level={3} title={t("typicalActivity")} description={<Text>{t("localTime")}</Text>}>
      <ActivityHeatmap label={t("typicalActivity")} points={points} locale={locale} observation={t("observations")} averageLabel={t("averagePlayers")} missing={t("checkMissing")}
        scale={[t("fewerPlayers"), t("morePlayers")]}
        days={Array.from({ length: 7 }, (_, index) => weekdays(Date.UTC(2026, 0, 5 + index)))} />
    </PageSection>}
  </>
}

function PlayerChanges({ daily, timeline, t, locale }: Ui & {
  daily: Load<DailyMovers>; timeline: Load<ChartHistory>
}) {
  const signed = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1, signDisplay: "always" }).format
  return <Box className="chart-pair">
    <PageSection level={3} title={t("netMovers")} actions={<Text>{t("dailyComparison")}</Text>}>
      <Loaded load={daily} t={t}>{({ gains, losses, comparable }) => {
        const rows = [...gains, ...losses].map(({ server_id, name, change }) => ({
          id: server_id, name, value: change, href: `/servers/${server_id}`,
        }))
        return rows.length ? <DivergingChart label={t("netMovers")} rows={rows} format={signed} />
          : <Text className="chart-summary">{t(comparable ? "flatMovers" : "sparseMovers")}</Text>
      }}</Loaded>
    </PageSection>
    <PageSection level={3} title={t("drops")}>
      <Loaded load={timeline} t={t}>{({ drops }) => drops.length
        ? <RankedBarChart label={t("drops")} max={1} format={signed} tone="decline"
          rows={drops.map(({ server_id, name, change }) => ({ id: server_id, name, value: change, href: `/servers/${server_id}` }))} />
        : <Text className="chart-summary">{t("noDrops")}</Text>}</Loaded>
    </PageSection>
  </Box>
}

function ResponseHistory({ points, format, t }: { points: ActivityPoint[]; format: ChartFormat; t: Ui["t"] }) {
  const observed = points.filter(({ checked }) => checked)
  if (!observed.length) return <Text className="chart-summary">{t("noChartHistory")}</Text>
  return <Box className="chart-pair">
    <PageSection level={3} title={t("responseShare")}>
      <TimeSeriesChart points={points.map(({ at, checked, online }) => ({ at, value: checked ? online! / checked : null }))}
        maximum={1} valueLabel={format.percent} label={format.date} tickLabel={format.tick} seriesName={t("responseShare")} showDots={observed.length <= 12} />
    </PageSection>
    <PageSection level={3} title={t("checkedServers")}>
      <TimeSeriesChart points={points.map(({ at, checked }) => ({ at, value: checked }))}
        label={format.date} tickLabel={format.tick} seriesName={t("checkedServers")} showDots={observed.length <= 12} />
    </PageSection>
  </Box>
}

function ReliabilityPanel({ range, format, t }: { range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const [open, setOpen] = useState<number>()
  const load = useResource<Reliability>(`/charts/reliability?range=${range}`)
  return <PageSection level={3} title={t("observedFailures")}>
    <Loaded load={load} t={t}>{({ items }) => items.length ? <Box className="check-rows">
      {items.map(({ server_id, name, attempts, failures }) => <Box key={server_id}>
        <Button type="button" variant="ghost" className="check-toggle" aria-expanded={open === server_id}
          onClick={() => setOpen(open === server_id ? undefined : server_id)}>
          <Inline>{name}</Inline><Inline className="number">{format.percent(failures / attempts)} · {failures}/{attempts} {t("failedChecks")}</Inline>
        </Button>
        {open === server_id && <ServerChecks id={server_id} range={range} format={format} t={t} />}
      </Box>)}
    </Box> : <Text className="chart-summary">{t("failuresEmpty")}</Text>}</Loaded>
  </PageSection>
}

function ServerChecks({ id, range, format, t }: { id: number; range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const load = useResource<CheckHistory>(`/charts/checks/${id}?range=${range}`)
  const states = [t("checkSuccess"), t("checkFailure"), t("checkMissing")] as const
  return <Loaded load={load} t={t}>{({ points }) => <>
    <CheckStrip label={t("reliability")} date={format.date} points={points} states={states} />
    <Box className="check-legend">{states.map((name, index) => <Text key={name} data-check={index}>{name}</Text>)}</Box>
  </>}</Loaded>
}

function PlayerPopularity({ data, clientColors, format, t }: { data: Popularity; clientColors: Map<string, string>; format: ChartFormat; t: Ui["t"] }) {
  const { total, client, pvp, worlds, otherPlayers } = data
  if (!total) return <Text className="chart-summary">{t("noOnlinePlayers")}</Text>
  const share = (value: number) => format.percent(value / total)
  const clientRows = client.map(({ name, players }) => ({
    id: versionKey(name), name: name === null ? t("otherClients") : name || t("unknownChartCategory"),
    value: players, color: clientColors.get(versionKey(name))!,
  }))
  const pvpRows = pvp.map(({ name, players }) => ({
    id: name, name: t(name || "unknownChartCategory"), value: players,
    color: pvpColors.get(versionKey(name)),
  }))
  const worldRows = worlds.map(({ id, name, players }) => ({ id, name, value: players, href: `/servers/${id}` }))
  return <>
    <Box className="chart-pair">
      <PageSection level={3} title={t("clientShare")}>
        <ShareChart label={t("clientShare")} playersLabel={t("players")} rows={clientRows} total={total} count={format.number} share={share} />
      </PageSection>
      <PageSection level={3} title={t("pvpShare")}>
        <RankedBarChart label={t("pvpShare")} rows={pvpRows} max={total} format={share} />
      </PageSection>
    </Box>
    <PageSection level={3} title={t("concentration")}>
      <RankedBarChart label={t("concentration")} rows={otherPlayers ? [...worldRows,
        { id: "other", name: t("otherWorlds"), value: otherPlayers }] : worldRows} max={total} format={share} />
    </PageSection>
  </>
}

function PopularityHistory({ client, pvp, clientColors, format, t }: {
  client: ShareHistory; pvp: ShareHistory; clientColors: Map<string, string>; format: ChartFormat; t: Ui["t"]
}) {
  if (!client.series.length && !pvp.series.length) return <Text className="chart-summary">{t("noShareHistory")}</Text>
  const name = (key: string, isPvp: boolean) => {
    if (key === "untracked") return t("untracked")
    if (key === "unreported") return t("unknownChartCategory")
    if (key === "other") return t("otherClients")
    const value = key.slice("value:".length)
    return isPvp ? t(pvpTypes.includes(value as Pvp) ? value as Pvp : "unknownChartCategory") : value
  }
  return <Box className="chart-pair">
    {([{ data: client, key: "clientHistory", colors: clientColors }, { data: pvp, key: "pvpHistory", colors: pvpColors }] as const).map(({ data, key, colors }) =>
      <PageSection key={key} level={3} title={t(key)}>
        {data.series.length ? <ShareTimeline points={data.points}
          series={data.series.map((value) => ({
            key: value, name: name(value, key === "pvpHistory"), color: colors.get(value) ?? "var(--muted-foreground)",
          }))}
          title={t(key)} tick={format.tick} date={format.date} percent={format.percent} />
          : <Text className="chart-summary">{t("noShareHistory")}</Text>}
      </PageSection>)}
  </Box>
}

function DiscordPanel({ range, format, t }: { range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const [guild, setGuild] = useState("")
  const load = useResource<DiscordHistory>(`/charts/discord?range=${range}&guild=${encodeURIComponent(guild)}`)
  const approx = (value: number) => `≈${format.number(value)}`
  return <Loaded load={load} t={t}>{({ communities, guild: selected, points }) => {
    if (!communities.length) return <Text className="chart-summary">{t("noDiscord")}</Text>
    const observed = points.filter(({ members, online }) => members !== null || online !== null)
    return <>
      <PageSection level={3} title={t("discordLargest")}>
        <RankedBarChart label={t("discordLargest")} max={Math.max(1, communities[0].members)}
        rows={communities.map(({ id, name, members }) => ({ id, name, value: members }))} format={approx} />
      </PageSection>
      <Section className="discord-history">
        <Label className="discord-history-label">{t("discordHistory")}<NativeSelect value={selected!} onChange={(event) => setGuild(event.target.value)}>
          {communities.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect></Label>
        {observed.length ? <Box className="chart-pair">
          {(["members", "online"] as const).map((key) => {
            const label = t(key === "members" ? "discordMembers" : "discordOnline")
            return <PageSection key={key} level={3} title={label}>
              <TimeSeriesChart points={points.map((point) => ({ at: point.at, value: point[key] }))}
                label={format.date} tickLabel={format.tick} seriesName={label} showDots={observed.length <= 12} />
            </PageSection>
          })}
        </Box> : <Text className="chart-summary">{t("noDiscord")}</Text>}
      </Section>
    </>
  }}</Loaded>
}
