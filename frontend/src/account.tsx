import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent } from "@/components/ui/card"
import { Box, Caption, Form, Heading, Link, Section, Subheading, Text } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { useState, type FormEvent } from "react"
import { useNavigate, useSearchParams, useParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type Server, type Session, useResource, write } from "./api"
import { errorKey, pvpTypes } from "./i18n"
import { address, Loaded, Pending, ReadError, type Ui } from "./shared"

type Props = Ui & {
  session?: Session; sessionError?: string; resetSession: () => void; onSession: (session: Session) => void
}
type ListingProps = Ui & { session: Session }

const titles = {
  "sign-in": "signIn", "sign-up": "signUp", reset: "sendReset", "reset-confirm": "savePassword",
  add: "add", listings: "myServers",
} as const
type Action = keyof typeof titles

function ListingFields({ t, server }: Pick<Ui, "t"> & { server?: Server }) {
  return <>
    <Label>{t("pvp")}<NativeSelect name="pvp" defaultValue={server?.pvp ?? ""}><NativeSelectOption value="">—</NativeSelectOption>
      {pvpTypes.map((type) => <NativeSelectOption key={type} value={type}>{t(type)}</NativeSelectOption>)}</NativeSelect></Label>
    <Label>{t("description")}<Textarea name="description" rows={4} maxLength={2000} defaultValue={server?.description ?? ""} /></Label>
  </>
}

function EditListing({ server, onWithdraw, t, session, locale }: ListingProps & {
  server: Server; onWithdraw: () => void
}) {
  const [message, setMessage] = useState("")
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  async function change(method: string, data: object) {
    setBusy(true)
    setMessage("")
    try {
      await write(`/servers/${server.id}/manage`, method, data, session.csrf, locale)
      if (method === "DELETE") onWithdraw()
      else {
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

  return <Card className="account-card"><Form className="form-panel" onSubmit={(event) => {
    event.preventDefault()
    void change("PATCH", Object.fromEntries(new FormData(event.currentTarget)))
  }}>
    <Box><Subheading><Link to={`/servers/${server.id}`}>{server.name}</Link></Subheading><Caption>{address(server)}</Caption></Box>
    <ListingFields t={t} server={server} />
    <Box className="button-row">
      <Button disabled={busy} type="submit">{t("save")}</Button>
      <Button disabled={busy} type="button" variant="outline" onClick={() => setConfirm(!confirm)}>{t("withdraw")}</Button>
    </Box>
    {confirm && <Box className="button-row">
      <Text>{t("confirmWithdraw")}</Text><Button disabled={busy} type="button" variant="destructive" onClick={() => void change("DELETE", {})}>{t("withdraw")}</Button>
    </Box>}
    {message && <Text role={error ? "alert" : "status"}>{message}</Text>}
  </Form></Card>
}

function MyListings(props: ListingProps) {
  const load = useResource<{ items: Server[] }>("/servers/mine")
  return <Loaded load={load} t={props.t}>{({ items }) => items.length ?
    items.map((server) => <EditListing key={server.id} server={server} onWithdraw={load.retry} {...props} />)
    : <Text>{props.t("noListings")}</Text>}</Loaded>
}

export function AccountPage(props: Props) {
  const { action } = useParams()
  if (!action || !Object.hasOwn(titles, action)) return <Text className="message">{props.t("not_found")}</Text>
  return <AccountForm key={action} action={action as Action} {...props} />
}

function AccountForm({ action, session, onSession, t, locale, sessionError, resetSession }: Props & { action: Action }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [complete, setComplete] = useState(false)
  const adding = action === "add"
  const listings = action === "listings"
  const reset = action === "reset"
  const confirm = action === "reset-confirm"
  const emailForm = !adding && !confirm

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError("")
    try {
      if (adding) {
        const listing = await write<Server>("/servers/submit", "POST", { ...fields, port: Number(fields.port) }, session!.csrf, locale)
        navigate(`/servers/${listing.id}`)
      } else if (reset || confirm) {
        const data = confirm ? { ...fields, uid: params.get("uid"), token: params.get("token") } : fields
        await write(confirm ? "/account/reset/confirm" : "/account/reset", "POST", data, session!.csrf, locale)
        setComplete(true)
      } else {
        onSession(await write<Session>("/account/" + action, "POST", fields, session!.csrf, locale))
        const next = params.get("next")
        const destination = new Map([["add", "/account/add"], ["listings", "/account/listings"]])
        navigate(destination.get(next!) ?? "/")
      }
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <Section className="account">
    <Heading>{t(titles[action])}</Heading>
    {sessionError && !session ? <ReadError error={sessionError} retry={resetSession} t={t} />
      : !session ? <Pending t={t} />
      : (adding || listings) && !session.email ? <Card className="account-card"><CardContent className="form-panel">
        <Text>{t("sign_in_required")}</Text><Box className="button-row">
          <Button asChild><Link to={`/account/sign-in?next=${action}`}>{t("signIn")}</Link></Button>
          <Button asChild variant="outline"><Link to={`/account/sign-up?next=${action}`}>{t("signUp")}</Link></Button>
        </Box></CardContent></Card>
      : listings ? <MyListings session={session} t={t} locale={locale} />
      : complete ? <Card className="account-card"><CardContent className="form-panel"><Text role="status">{t(confirm ? "resetDone" : "resetSent")}</Text>
          <Link to="/account/sign-in">{t("signIn")}</Link></CardContent></Card>
      : <Card className="account-card"><Form className="form-panel" onSubmit={send}>
        {adding && <><Text>{t("addHint")}</Text><Box className="endpoint-fields">
          <Label>{t("host")}<Input required name="host" placeholder="status.example.com" autoCapitalize="none" maxLength={253} /></Label>
          <Label>{t("port")}<Input required name="port" type="number" min={1024} max={65535} defaultValue={7171} /></Label>
        </Box><ListingFields t={t} /></>}
        {emailForm && <Label>{t("email")}<Input name="email" required type="email" autoComplete="email" maxLength={254} /></Label>}
        {!adding && !reset && <Label>{t(confirm ? "newPassword" : "password")}
          <Input name="password" required type="password" minLength={action === "sign-in" ? 1 : 12} maxLength={128}
            autoComplete={action === "sign-in" ? "current-password" : "new-password"} /></Label>}
        {error && <Alert variant="destructive"><AlertDescription>{t(errorKey(error))}</AlertDescription></Alert>}
        <Box className="button-row"><Button type="submit" disabled={busy}>{t(busy ? "loading" : adding ? "verify" : titles[action])}</Button>
          {action === "sign-in" && <><Link to="/account/sign-up">{t("signUp")}</Link><Link to="/account/reset">{t("forgot")}</Link></>}
        </Box>
      </Form></Card>}
  </Section>
}
