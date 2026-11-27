import { Card, CardHeader, CardContent } from "@/components/ui/card"
import { Box, Heading, Inline, List, ListItem, Section, Subheading, Text } from "@/components/ui/layout"
import { type Statistics, useResource } from "./api"
import { region } from "./i18n"
import { Loaded, Totals, type Ui } from "./shared"

export default function StatsPage({ t, locale }: Ui) {
  const load = useResource<Statistics>("/statistics")
  return <>
    <Section className="directory-intro"><Heading>{t("stats")}</Heading></Section>
    <Loaded load={load} t={t}>{(data) => <>
      <Totals summary={data.summary} t={t} locale={locale} />
      <Box className="breakdowns">
        <Card className="detail-panel"><CardHeader><Subheading>{t("byCountry")}</Subheading></CardHeader><CardContent>
          {data.country.length ? <List>{data.country.map((group) => <ListItem key={group.country}>
            <Inline>{region(locale, group.country)}</Inline><Inline>{group.servers} {t("listed").toLowerCase()} · {group.players} {t("players").toLowerCase()}</Inline>
          </ListItem>)}</List> : <Text>{t("none")}</Text>}
        </CardContent></Card>
        <Card className="detail-panel"><CardHeader><Subheading>{t("byEngine")}</Subheading></CardHeader><CardContent>
          {data.engine.length ? <List>{data.engine.map((group) => <ListItem key={group.engine}>
            <Inline>{group.engine}</Inline><Inline>{group.servers} {t("listed").toLowerCase()} · {group.players} {t("players").toLowerCase()}</Inline>
          </ListItem>)}</List> : <Text>{t("none")}</Text>}
        </CardContent></Card>
      </Box>
    </>}</Loaded>
  </>
}
