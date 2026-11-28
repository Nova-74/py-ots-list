import { ModelPicker, type PickerOption } from "@/components/ui/model-picker"
import { PromptBox } from "@/components/ui/prompt-box"
import { SearchingStatus } from "@/components/ui/ai-status"
import { DiscordIcon } from "@/components/ui/discord-icon"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Caption, ExternalLink, Form, Inline, Link, Nav, PageHeader, Section } from "@/components/ui/layout"
import { Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, Gamepad2, Globe2, Swords, X } from "lucide-react"
import { type FormEvent } from "react"
import { trackListingLink, useDirectoryTraffic } from "./traffic"
import { DirectoryFaq } from "./directory-faq"
import { useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type Directory, useResource } from "./api"
import { pvpTypes, region, type Key } from "./i18n"
import { address, Loaded, serverPath, Totals, type Ui } from "./shared"

const columns = [
  { name: "name", defaultDirection: "asc" },
  { name: "players", defaultDirection: "desc" },
  { name: "discordMembers", label: "discord", defaultDirection: "desc" },
  { name: "uptime", defaultDirection: "desc" },
  { name: "client", defaultDirection: "asc" },
  { name: "country", defaultDirection: "asc" },
  { name: "pvp", defaultDirection: "asc" },
  { name: "exp", defaultDirection: "desc" },
] as const

export function DirectoryPage({ t, locale, trackTraffic }: Ui & { trackTraffic: boolean }) {
  const [params, setParams] = useSearchParams()
  const filter = params.toString()
  const sort = params.get("sort")
  const requestParams = new URLSearchParams(params)
  if (sort === "country") requestParams.set("lang", locale)
  const directory = useResource<Directory>("/servers?" + requestParams, locale)
  const traffic = useDirectoryTraffic(trackTraffic ? directory.data : undefined)
  const facets = directory.latest
  const results = { ...directory, data: directory.data ?? facets }
  const updating = !directory.data && !directory.error
  const query = params.get("q") ?? ""
  const all = { id: "", label: t("all") }
  const options = (ids: readonly Key[]) => ids.map((id) => ({ id, label: t(id) }))
  const byLabel = new Intl.Collator(locale, { numeric: true }).compare
  const percentage = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })
  const filters = [
    { name: "country", icon: Globe2, options: [all, ...(facets?.countries ?? []).map((id) => ({ id, label: region(locale, id)! })).sort((a, b) => byLabel(a.label, b.label))] },
    { name: "pvp", icon: Swords, options: [all, ...options(pvpTypes)] },
    { name: "client", icon: Gamepad2, options: [all, ...[...(facets?.clients ?? [])].sort(byLabel).map((id) => ({ id, label: id }))] },
    { name: "status", icon: Activity, options: [all, ...options(["online", "offline", "stale"])] },
  ] as const satisfies readonly { name: Key; icon: typeof Activity; options: PickerOption[] }[]
  const hasFilters = filters.some(({ name }) => Boolean(params.get(name)))
  const searching = Boolean(query || hasFilters) && updating
  const sortedColumn = columns.find(({ name }) => name === sort)
  const direction = params.get("direction")
  const sortedDirection = direction === "asc" || direction === "desc"
    ? direction
    : sortedColumn?.defaultDirection

  function changeSort({ name, defaultDirection }: typeof columns[number]) {
    const next = new URLSearchParams(params)
    if (name === sort && sortedDirection !== defaultDirection) {
      next.delete("sort")
      next.delete("direction")
    } else {
      next.set("sort", name)
      next.set("direction", name === sort ? (defaultDirection === "asc" ? "desc" : "asc") : defaultDirection)
    }
    next.delete("page")
    setParams(next)
  }

  function change(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    if (name !== "page") next.delete("page")
    setParams(next)
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get("q")).trim()
    change("q", query)
  }

  function clearFilters() {
    const next = new URLSearchParams(params)
    for (const { name } of filters) next.delete(name)
    next.delete("page")
    setParams(next)
  }

  return <>
    <PageHeader title={t("title")} />
    <Section className="search-dock" aria-label={t("apply")}>
      <Form className="search-form" onSubmit={search}>
        <PromptBox
          key={query}
          query={query}
          placeholder={t("search")}
          submitLabel={t("apply")}
          status={searching && <SearchingStatus label={t("searching")} />}
          actions={<>
            {filters.map(({ name, icon, options }) => <ModelPicker
              key={name}
              label={t(name)}
              searchLabel={t("searchOptions")}
              emptyLabel={t("noOptions")}
              icon={icon}
              options={options}
              value={params.get(name) ?? ""}
              onChange={(value) => change(name, value)}
            />)}
            {hasFilters && <Button type="button" variant="ghost" size="icon-sm" className="clear-filters"
              aria-label={t("reset")} title={t("reset")} onClick={clearFilters}>
              <X aria-hidden="true" />
            </Button>}
          </>}
        />
      </Form>
    </Section>
    <Section ref={traffic.root} className="directory-results" aria-busy={updating}>
      <Loaded load={results} t={t}>{(data) => <>
        <Totals summary={data.summary} t={t} locale={locale} />
        <Table aria-label={t("directory")}>
          <TableHeader><TableRow>
            {columns.map((column) => {
              const active = sort === column.name
              const Icon = active ? (sortedDirection === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown
              return <TableHead key={column.name} scope="col"
                aria-sort={active ? (sortedDirection === "asc" ? "ascending" : "descending") : undefined}>
                <Button variant="ghost" size="sm" className="sort-header" onClick={() => changeSort(column)}>
                  {t("label" in column ? column.label : column.name)}<Icon aria-hidden="true" />
                </Button>
              </TableHead>
            })}
          </TableRow></TableHeader>
          <TableBody>{data.items.map((server) => <TableRow key={server.id} data-status={server.status}>
            <TableCell data-impression-id={server.id}><Link className="server-link" to={serverPath(server.listing)}
              onClick={(event) => traffic.openListing(event, server.id)} onAuxClick={(event) => traffic.openListing(event, server.id)}>{server.name}</Link><Caption>{address(server)}</Caption><Inline className="sr-only">{t(server.status)}</Inline></TableCell>
            <TableCell className="number">
              {server.players ?? "—"} <Caption className="inline">/ {server.maximum || "∞"}</Caption>
              {server.dailyPlayerChange != null && <Caption className="player-change"
                data-direction={Math.sign(server.dailyPlayerChange)} title={t("dailyComparison")}>
                <Inline className="sr-only">{t("dailyComparison")} </Inline>{percentage.format(server.dailyPlayerChange)}
              </Caption>}
            </TableCell>
            <TableCell className="number" title={server.discord?.checkedAt
              ? `${t("checkedAt")} ${new Date(server.discord.checkedAt).toLocaleString(locale)}` : undefined}>
              <Inline className="server-discord">
                {server.discord?.members == null ? "—" : `≈${server.discord.members.toLocaleString(locale)}`}
                {server.discord?.url && <ExternalLink href={server.discord.url} target="_blank" rel="nofollow noopener noreferrer"
                  onClick={(event) => trackListingLink(event, "discordClicks", server.id)} onAuxClick={(event) => trackListingLink(event, "discordClicks", server.id)}
                  className="server-discord-link" aria-label={t("joinDiscord")} title={t("joinDiscord")}><DiscordIcon /></ExternalLink>}
              </Inline>
            </TableCell>
            <TableCell className="number">{server.uptime.toLocaleString(locale)}%</TableCell><TableCell>{server.client || "—"}</TableCell>
            <TableCell>{server.country ? region(locale, server.country) : "—"}</TableCell>
            <TableCell>{server.pvp ? t(server.pvp) : "—"}</TableCell><TableCell>{server.experience || "—"}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
        {data.items.length === 0 && <Empty>
          <EmptyHeader>
            <EmptyTitle>{t(filter ? "noMatches" : "noListingsYet")}</EmptyTitle>
            <EmptyDescription>{t(filter ? "adjustFilters" : "emptyDirectory")}</EmptyDescription>
          </EmptyHeader>
        </Empty>}
        {data.pages > 1 && <Nav className="pagination" aria-label={t("page")}>
          <Button variant="outline" disabled={data.page === 1} onClick={() => change("page", String(data.page - 1))}><ArrowLeft size={16} />{t("prev")}</Button>
          <Inline>{t("page")} {data.page} / {data.pages}</Inline>
          <Button variant="outline" disabled={data.page === data.pages} onClick={() => change("page", String(data.page + 1))}>{t("next")}<ArrowRight size={16} /></Button>
        </Nav>}
    </>}</Loaded></Section>
    <DirectoryFaq t={t} />
  </>
}
