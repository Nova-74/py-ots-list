import { Box, FactLabel, FactList, FactValue, Heading, Section, Subheading, Text } from "@/components/ui/layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type Stat, type Statistics, useResource } from "./api"
import { region } from "./i18n"
import { Loaded, Totals, type Ui } from "./shared"

function Breakdown({ heading, dimension, rows, t, locale }: Ui & {
  heading: string; dimension: string; rows: (Stat & { name: string })[]
}) {
  const format = new Intl.NumberFormat(locale)
  return <Section className="stat-section">
    <Subheading>{heading}</Subheading>
    {rows.length ? <Table aria-label={heading}>
      <TableHeader><TableRow><TableHead>{dimension}</TableHead>
        <TableHead>{t("serverCount")}</TableHead><TableHead>{t("players")}</TableHead>
      </TableRow></TableHeader>
      <TableBody>{rows.map(({ name, servers, players }) => <TableRow key={name}>
        <TableCell>{name}</TableCell><TableCell>{format.format(servers)}</TableCell><TableCell>{format.format(players)}</TableCell>
      </TableRow>)}</TableBody>
    </Table> : <Text>{t("none")}</Text>}
  </Section>
}

export default function StatsPage({ t, locale }: Ui) {
  const load = useResource<Statistics>("/statistics")
  return <>
    <Section className="directory-intro"><Heading>{t("stats")}</Heading></Section>
    <Loaded load={load} t={t}>{(data) => <>
      <Totals summary={data.summary} t={t} locale={locale} />
      <Box className="breakdowns">
        <Breakdown t={t} locale={locale} heading={t("byCountry")} dimension={t("country")}
          rows={data.country.map((group) => ({ ...group, name: region(locale, group.country)! }))} />
        <Breakdown t={t} locale={locale} heading={t("byEngine")} dimension={t("engine")}
          rows={data.engine.map((group) => ({ ...group, name: group.engine }))} />
      </Box>
      <Section className="detail-panel">
        <Subheading>{t("discordCommunity")}</Subheading>
        <FactList className="detail-facts">
          <Box><FactLabel>{t("discordListings")}</FactLabel><FactValue>{data.discord.listings.toLocaleString(locale)}</FactValue></Box>
          <Box><FactLabel>{t("discordGuilds")}</FactLabel><FactValue>{data.discord.communities.toLocaleString(locale)}</FactValue></Box>
          <Box><FactLabel>{t("discordMemberships")}</FactLabel><FactValue>{data.discord.memberships?.toLocaleString(locale) ?? "—"}</FactValue></Box>
        </FactList>
      </Section>
    </>}</Loaded>
  </>
}
