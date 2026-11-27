import { Box, ExternalLink, FactLabel, FactList, FactValue, Heading, Link, Subheading, Text } from "@/components/ui/layout"
import { useState } from "react"
import { ArrowLeft, ExternalLink as ExternalIcon } from "lucide-react"
import { useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { PlayerLineChart } from "@/components/ui/chart"
import { Card, CardHeader, CardContent } from "@/components/ui/card"
import { ButtonGroup } from "@/components/ui/button-group"
import { type History, type Server, useResource } from "./api"
import { region } from "./i18n"
import { address, Loaded, ServerStatus, type Ui } from "./shared"

const ranges = ["24h", "7d", "30d"]

function PlayerChart({ id, t, locale }: Ui & { id: number }) {
  const [range, setRange] = useState("24h")
  const load = useResource<History>(`/servers/${id}/history?range=${range}`)
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
  const label = (point: unknown) => date.format(Number(point))
  return <Card className="detail-panel">
    <CardHeader className="panel-heading"><Box><Subheading>{t("history")}</Subheading><Text>{t(range === "24h" ? "samples" : "hourly")}</Text></Box>
      <ButtonGroup aria-label={t("history")}>{ranges.map((value) => <Button key={value} type="button" size="sm" variant="outline"
        aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}</ButtonGroup></CardHeader>
    <CardContent className="chart-content"><Loaded load={load} t={t}>{({ points }) => {
      const successful = points.filter((point) => point.players !== null)
      if (!successful.length) return <Text className="message">{t("noHistory")}</Text>
      return <>
        <PlayerLineChart points={points} label={label} seriesName={t("players")} />
        <Text className="chart-summary">{t("sampleCount")}: {successful.length} · {t("peak")}: {Math.max(...successful.map((point) => point.players!))} · {t("lastSample")}: {label(successful[successful.length - 1].at)}</Text>
      </>
    }}</Loaded></CardContent>
  </Card>
}

export default function DetailPage({ t, locale }: Ui) {
  const { id } = useParams()
  const load = useResource<Server>("/servers/" + id)
  return <>
    <Link className="back" to="/"><ArrowLeft size={16} />{t("back")}</Link>
    <Loaded load={load} t={t}>{(server) => <>
      <Box className="detail-intro"><Box><Heading>{server.name}</Heading><Text className="number">{address(server)}</Text></Box>
        <ServerStatus server={server} t={t} /></Box>
      <Card className="detail-panel"><CardContent>
        <FactList className="detail-facts">
          <Box><FactLabel>{t("players")}</FactLabel><FactValue>{server.players ?? "—"} / {server.maximum || "∞"}</FactValue></Box>
          <Box><FactLabel>{t("peak")}</FactLabel><FactValue>{server.peak}</FactValue></Box>
          <Box><FactLabel>{t("uptime")}</FactLabel><FactValue>{server.uptime.toLocaleString(locale)}%</FactValue></Box>
          <Box><FactLabel>{t("client")}</FactLabel><FactValue>{server.client || "—"}</FactValue></Box>
          <Box><FactLabel>{t("engine")}</FactLabel><FactValue>{server.engine || "—"}</FactValue></Box>
          <Box><FactLabel>{t("country")}</FactLabel><FactValue>{server.country ? region(locale, server.country) : "—"}</FactValue></Box>
          <Box><FactLabel>{t("pvp")}</FactLabel><FactValue>{server.pvp ? t(server.pvp) : "—"}</FactValue></Box>
          <Box><FactLabel>{t("checked")}</FactLabel><FactValue>{new Date(server.checkedAt).toLocaleString(locale)}</FactValue></Box>
        </FactList>
        {server.description && <Text className="description">{server.description}</Text>}
        {server.website && <ExternalLink className="back" href={server.website} target="_blank" rel="noopener noreferrer">{t("website")} <ExternalIcon size={14} /></ExternalLink>}
      </CardContent></Card>
      <PlayerChart key={server.id} id={server.id} t={t} locale={locale} />
    </>}</Loaded>
  </>
}
