import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Box, FactLabel, FactList, FactValue, Inline, Text } from "@/components/ui/layout"
import { type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { type Load, type Server, type Summary } from "./api"
import { errorKey, type Key, type Locale } from "./i18n"

export type Translate = (key: Key) => string
export type Ui = { t: Translate; locale: Locale }

export function Pending({ t }: { t: Translate }) {
  return <Text className="message" role="status">{t("loading")}</Text>
}

export function ReadError({ error, retry, t }: { error: string; retry: () => void; t: Translate }) {
  return <Alert className="message">
    <AlertDescription>{t(errorKey(error))}</AlertDescription>
    <Button variant="outline" onClick={retry}>{t("retry")}</Button>
  </Alert>
}

export function Loaded<T>({ load, t, children }: {
  load: Load<T>; t: Translate; children: (data: T) => ReactNode;
}) {
  if (load.error) return <ReadError error={load.error} retry={load.retry} t={t} />
  if (!load.data) return <Pending t={t} />
  return children(load.data)
}

export function Totals({ summary, t, locale }: Ui & { summary: Summary }) {
  const number = new Intl.NumberFormat(locale)
  return <FactList className="totals">
    <Box><FactLabel>{t("players")}</FactLabel><FactValue>{number.format(summary.players)}</FactValue></Box>
    <Box><FactLabel>{t("live")}</FactLabel><FactValue>{number.format(summary.online)}</FactValue></Box>
    <Box><FactLabel>{t("listed")}</FactLabel><FactValue>{number.format(summary.servers)}</FactValue></Box>
  </FactList>
}

export function ServerStatus({ server, t }: { server: Server; t: Translate }) {
  return <Badge variant={server.status === "online" ? "secondary" : "outline"} className="server-status"><Inline aria-hidden="true" />{t(server.status)}</Badge>
}

export function address(server: Server) {
  return server.host.includes(":") ? `[${server.host}]:${server.port}` : `${server.host}:${server.port}`
}

export function serverPath({ id, name }: Pick<Server, "id" | "name">) {
  const slug = name.normalize("NFKD").toLowerCase().replace(/ł/g, "l").replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  return `/servers/${slug || "server"}-${id}`
}
