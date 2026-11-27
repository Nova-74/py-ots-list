import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { PromptBox } from "@/components/ui/prompt-box"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Caption, Form, Heading, Inline, Link, Nav, Section } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { ArrowLeft, ArrowRight, ChevronDown, Plus, SlidersHorizontal } from "lucide-react"
import { type FormEvent } from "react"
import { useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type Directory, useResource } from "./api"
import { pvpTypes, region } from "./i18n"
import { address, Loaded, ServerStatus, Totals, type Ui } from "./shared"

export function DirectoryPage({ t, locale, onAdd }: Ui & { onAdd: () => void }) {
  const [params, setParams] = useSearchParams()
  const filter = params.toString()
  const directory = useResource<Directory>("/servers?" + filter)
  const facets = directory.latest

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const [key, value] of data) {
      const term = String(value).trim()
      if (term) next.set(key, term)
    }
    setParams(next)
  }

  function toPage(page: number) {
    const next = new URLSearchParams(params)
    next.set("page", String(page))
    setParams(next)
  }

  return <>
    <Section className="directory-heading">
      <Heading>{t("title")}</Heading>
      <Button type="button" variant="outline" onClick={onAdd}><Plus aria-hidden="true" />{t("add")}</Button>
    </Section>
    <Collapsible className="search">
      <Form onSubmit={search} key={filter}>
        <PromptBox query={params.get("q") ?? ""} placeholder={t("search")} submitLabel={t("apply")} actions={<>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" type="button" className="advanced-trigger">
              <SlidersHorizontal aria-hidden="true" />{t("advanced")}<ChevronDown aria-hidden="true" className="advanced-chevron" />
            </Button>
          </CollapsibleTrigger>
          {filter && <Button type="button" variant="ghost" size="sm" onClick={() => setParams({})}>{t("reset")}</Button>}
        </>} />
        <CollapsibleContent forceMount className="advanced-filters">
            <Label>{t("country")}<NativeSelect name="country" defaultValue={params.get("country") ?? ""}><NativeSelectOption value="">{t("all")}</NativeSelectOption>
              {(facets?.countries ?? []).map((country) => <NativeSelectOption value={country} key={country}>{region(locale, country)}</NativeSelectOption>)}</NativeSelect></Label>
            <Label>{t("pvp")}<NativeSelect name="pvp" defaultValue={params.get("pvp") ?? ""}><NativeSelectOption value="">{t("all")}</NativeSelectOption>
              {pvpTypes.map((type) => <NativeSelectOption value={type} key={type}>{t(type)}</NativeSelectOption>)}</NativeSelect></Label>
            <Label>{t("client")}<NativeSelect name="client" defaultValue={params.get("client") ?? ""}><NativeSelectOption value="">{t("all")}</NativeSelectOption>
              {(facets?.clients ?? []).map((client) => <NativeSelectOption key={client}>{client}</NativeSelectOption>)}</NativeSelect></Label>
            <Label>{t("status")}<NativeSelect name="status" defaultValue={params.get("status") ?? ""}><NativeSelectOption value="">{t("all")}</NativeSelectOption>
              <NativeSelectOption value="online">{t("online")}</NativeSelectOption><NativeSelectOption value="offline">{t("offline")}</NativeSelectOption><NativeSelectOption value="stale">{t("stale")}</NativeSelectOption></NativeSelect></Label>
            <Label>{t("sort")}
              <NativeSelect name="sort" defaultValue={params.get("sort") ?? ""}><NativeSelectOption value="">{t("players")}</NativeSelectOption><NativeSelectOption value="uptime">{t("uptime")}</NativeSelectOption><NativeSelectOption value="newest">{t("newest")}</NativeSelectOption></NativeSelect></Label>
        </CollapsibleContent>
      </Form>
    </Collapsible>
    <Loaded load={directory} t={t}>{(data) => <>
      <Totals summary={data.summary} t={t} locale={locale} />
        <Table aria-label={t("directory")}>
          <TableHeader><TableRow>
            <TableHead>{t("name")}</TableHead><TableHead>{t("players")}</TableHead><TableHead>{t("status")}</TableHead>
            <TableHead>{t("uptime")}</TableHead><TableHead>{t("client")}</TableHead><TableHead>{t("country")}</TableHead>
            <TableHead>{t("pvp")}</TableHead><TableHead>{t("exp")}</TableHead>
          </TableRow></TableHeader>
          <TableBody>{data.items.map((server) => <TableRow key={server.id}>
            <TableCell><Link className="server-link" to={`/servers/${server.id}`}>{server.name}</Link><Caption>{address(server)}</Caption></TableCell>
            <TableCell className="number">{server.players ?? "—"} <Caption className="inline">/ {server.maximum || "∞"}</Caption></TableCell>
            <TableCell><ServerStatus server={server} t={t} /></TableCell>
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
          <Button variant="outline" disabled={data.page === 1} onClick={() => toPage(data.page - 1)}><ArrowLeft size={16} />{t("prev")}</Button>
          <Inline>{t("page")} {data.page} / {data.pages}</Inline>
          <Button variant="outline" disabled={data.page === data.pages} onClick={() => toPage(data.page + 1)}>{t("next")}<ArrowRight size={16} /></Button>
        </Nav>}
    </>}</Loaded>
  </>
}
