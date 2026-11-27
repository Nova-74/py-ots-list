import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Box, Caption, Form, Link, PageHeader, Section, Subheading, Text } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { useState, type FormEvent, type ReactNode } from "react"
import { useSearchParams, useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type Server, type Session, useResource, write } from "./api"
import { errorKey, pvpTypes } from "./i18n"
import { address, Loaded, Pending, ReadError, serverPath, type Ui } from "./shared"

type Context = Ui & { session?: Session; sessionError?: string; resetSession: () => void }
type ListingProps = Ui & { session: Session }

const titles = {
  "sign-in": "signIn", "sign-up": "signUp", reset: "sendReset", "reset-confirm": "savePassword",
  add: "add", listings: "myServers",
} as const
export type DialogAction = "sign-in" | "sign-up" | "add"
type ResetAction = "reset" | "reset-confirm"

function ListingFields({ t, server }: Pick<Ui, "t"> & { server?: Server }) {
  return <>
    <Label>{t("pvp")}<NativeSelect name="pvp" defaultValue={server?.pvp ?? ""}><NativeSelectOption value="">—</NativeSelectOption>
      {pvpTypes.map((type) => <NativeSelectOption key={type} value={type}>{t(type)}</NativeSelectOption>)}</NativeSelect></Label>
    <Label>{t("discordInvite")}<Input type="url" name="discordInvite" maxLength={240}
      placeholder="https://discord.gg/…" defaultValue={server?.discord?.url ?? ""} /></Label>
    {server?.discord && <Caption>{t(server.discord.status === "pending" ? "discordPending" : server.discord.status === "verified" ? "discordVerified" : "discordExpired")}</Caption>}
    <Label>{t("description")}<Textarea name="description" rows={4} maxLength={2000} defaultValue={server?.description ?? ""} /></Label>
  </>
}

function EditListing({ server, onWithdraw, t, session, locale }: ListingProps & {
  server: Server; onWithdraw: () => void
}) {
  const [message, setMessage] = useState("")
  const [current, setCurrent] = useState(server)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  async function change(method: string, data: object) {
    setBusy(true)
    setMessage("")
    try {
      const updated = await write<Server>(`/servers/${server.id}/manage`, method, data, session.csrf, locale)
      if (method === "DELETE") onWithdraw()
      else {
        setCurrent(updated)
        setMessage(t("saved"))
        setError(false)
      }
    } catch (failure) {
      setMessage(t(errorKey((failure as Error).message)))
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <Form className="form-panel edit-listing" onSubmit={(event) => {
    event.preventDefault()
    void change("PATCH", Object.fromEntries(new FormData(event.currentTarget)))
  }}>
    <Box><Subheading><Link to={serverPath(server.listing)}>{server.name}</Link></Subheading><Caption>{address(server)}</Caption></Box>
    <ListingFields t={t} server={current} />
    <Box className="button-row">
      <Button disabled={busy} type="submit">{t("save")}</Button>
      <Button disabled={busy} type="button" variant="outline" onClick={() => setConfirm(!confirm)}>{t("withdraw")}</Button>
    </Box>
    {confirm && <Box className="button-row">
      <Text>{t("confirmWithdraw")}</Text><Button disabled={busy} type="button" variant="destructive" onClick={() => void change("DELETE", {})}>{t("withdraw")}</Button>
    </Box>}
    {message && <Text role={error ? "alert" : "status"}>{message}</Text>}
  </Form>
}

function MyListings(props: ListingProps) {
  const load = useResource<{ items: Server[] }>("/servers/mine")
  return <Loaded load={load} t={props.t}>{({ items }) => items.length ?
    items.map((server) => <EditListing key={server.id} server={server} onWithdraw={load.retry} {...props} />)
    : <Text>{props.t("noListings")}</Text>}</Loaded>
}


function SessionContent({ session, sessionError, resetSession, t, children }: Context & {
  children: (active: Session) => ReactNode
}) {
  if (session) return children(session)
  if (sessionError) return <ReadError error={sessionError} retry={resetSession} t={t} />
  return <Pending t={t} />
}

type ModalHandlers = {
  onSignedIn: (session: Session) => void
  onNavigate: (path: string) => void
  onSwitch: (mode: "sign-in" | "sign-up") => void
}

export function AccountDialog({ action, onClose, onClosed, ...props }: Context & ModalHandlers & {
  action: DialogAction; onClose: () => void; onClosed: () => void
}) {
  const form = action === "add" && !props.session?.email ? "sign-up" : action
  return <Dialog open onOpenChange={onClose}>
    <DialogContent closeLabel={props.t("close")} onClosed={onClosed}>
      <DialogTitle className="dialog-title">{props.t(titles[form])}</DialogTitle>
      <SessionContent {...props}>{(session) =>
        <AccountForm {...props} key={form} action={form} session={session} />}</SessionContent>
    </DialogContent>
  </Dialog>
}

export function AccountPage(props: Context & { onNew: () => void }) {
  const { action } = useParams()
  const { t, locale } = props
  if (action === "listings") return <Section className="account">
    <PageHeader title={t("myServers")} />
    <SessionContent {...props}>{(session) => session.email
      ? <>
        <Button type="button" variant="outline" onClick={props.onNew}>{t("newListing")}</Button>
        <MyListings session={session} t={t} locale={locale} />
      </>
      : <Button asChild><Link to="/account/sign-in?next=listings">{t("signIn")}</Link></Button>
    }</SessionContent>
  </Section>
  if (action !== "reset" && action !== "reset-confirm") return <Text className="message">{t("not_found")}</Text>
  return <Section className="account">
    <PageHeader title={t(titles[action])} />
    <SessionContent {...props}>{(session) =>
      <AccountForm key={action} action={action} session={session} t={t} locale={locale} />}
    </SessionContent>
  </Section>
}

type FormProps = ListingProps & (
  { action: ResetAction } | ({ action: DialogAction } & ModalHandlers)
)

function AccountForm(props: FormProps) {
  const { action, t, locale, session } = props
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [complete, setComplete] = useState(false)
  const adding = action === "add"
  const reset = action === "reset"
  const confirm = action === "reset-confirm"
  const blocked = adding && session.demo
  const signingIn = props.action === "sign-in"
  const signingUp = props.action === "sign-up"

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError("")
    try {
      if (props.action === "add") {
        const listing = await write<Server>("/servers/submit", "POST", { ...fields, port: Number(fields.port) }, session.csrf, locale)
        props.onNavigate(serverPath(listing.listing))
      } else if ("onSignedIn" in props) {
        props.onSignedIn(await write<Session>("/account/" + action, "POST", fields, session.csrf, locale))
      } else {
        const data = confirm ? { ...fields, uid: params.get("uid"), token: params.get("token") } : fields
        await write(confirm ? "/account/reset/confirm" : "/account/reset", "POST", data, session.csrf, locale)
        setComplete(true)
      }
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (complete) return <Box className="form-panel"><Text role="status">{t(confirm ? "resetDone" : "resetSent")}</Text>
    <Button asChild variant="outline"><Link to="/account/sign-in">{t("signIn")}</Link></Button></Box>

  return <Form className="form-panel" onSubmit={send}>
    {adding && <>
      <Text className="text-muted-foreground text-sm">{t(blocked ? "demo_read_only" : "addHint")}</Text>
      <Box className="endpoint-fields">
        <Label>{t("host")}<Input required name="host" placeholder="status.example.com" autoCapitalize="none" maxLength={253} /></Label>
        <Label>{t("port")}<Input required name="port" type="number" min={1024} max={65535} defaultValue={7171} /></Label>
      </Box>
      <ListingFields t={t} />
    </>}
    {!adding && !confirm && <Label>{t("email")}<Input name="email" required type="email" autoComplete="email" maxLength={254} /></Label>}
    {!adding && !reset && <Label>{t(confirm ? "newPassword" : "password")}
      <Input name="password" required type="password" minLength={signingIn ? 1 : 12} maxLength={128}
        autoComplete={signingIn ? "current-password" : "new-password"} /></Label>}
    {error && <Alert variant="destructive"><AlertDescription>{t(errorKey(error))}</AlertDescription></Alert>}
    <Button type="submit" disabled={busy || blocked}>{t(busy ? "loading" : adding ? "verify" : titles[action])}</Button>
    {signingIn && <Box className="account-links">
      <Button type="button" variant="link" onClick={() => props.onSwitch("sign-up")}>{t("signUp")}</Button>
      <Button type="button" variant="link" onClick={() => props.onNavigate("/account/reset")}>{t("forgot")}</Button>
    </Box>}
    {signingUp && <Button type="button" variant="link" onClick={() => props.onSwitch("sign-in")}>{t("signIn")}</Button>}
  </Form>
}
