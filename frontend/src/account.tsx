import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Box, BrandImage, Caption, FactLabel, FactList, FactValue, Form, Link, PageHeader, PageSection, Section, Subheading, Text } from "@/components/ui/layout"
import { HookSidebar } from "@/components/ui/hook-sidebar"
import { DeleteButton } from "@/components/ui/delete-button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Toaster, toast } from "@/components/ui/toast"
import { lazy, Suspense, useEffect, useId, useState, type FormEvent, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { CheckCircle2, Eye, EyeOff, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type DescriptionDocument, type ListingTraffic, type OwnedListing, type Server, type Session, useResource, write } from "./api"
import { errorKey, pvpTypes } from "./i18n"
import { address, Loaded, Pending, serverPath, type Ui } from "./shared"

type Context = Ui & { session?: Session; sessionError?: string }
type ListingProps = Ui & { session: Session }
const DescriptionEditor = lazy(() => import("@/components/ui/minimal-tiptap"))

const titles = {
  "sign-in": "signIn", "sign-up": "signUp", reset: "resetTitle", "reset-confirm": "savePassword", add: "add",
} as const
const hints = { "sign-in": "signInHint", "sign-up": "signUpHint", reset: "resetHint", "reset-confirm": "resetConfirmHint" } as const
export type DialogAction = keyof typeof titles
type AuthAction = Exclude<DialogAction, "add">
export type AuthSwitch = Exclude<AuthAction, "reset-confirm">

const fieldErrors: Record<string, string> = {
  email: "invalid_email", password: "weak_password", host: "invalid_endpoint",
  port: "invalid_endpoint", discordInvite: "invalid_discord",
}

function useFormErrors(t: Ui["t"]) {
  const id = useId()
  useEffect(() => () => { toast.dismiss(id) }, [id])

  function show(error: string) {
    toast.error(t(errorKey(error)), { id, closeLabel: t("dismissNotification") })
  }

  function onInvalid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = event.target as HTMLInputElement
    const firstInvalid = Array.from(event.currentTarget.querySelectorAll("input")).find((input) => !input.validity.valid)
    if (firstInvalid !== field) return
    field.focus()
    show(field.name === "password" && field.validity.valueMissing ? "required_password" : fieldErrors[field.name])
  }

  return { show, onInvalid, clear: () => toast.dismiss(id) }
}

function ListingFields({ t, server, onDescriptionChange, onError }: Pick<Ui, "t"> & {
  server?: Server; onDescriptionChange: (value: DescriptionDocument | null) => void; onError: (code: string) => void;
}) {
  return <>
    <Label>{t("pvp")}<NativeSelect name="pvp" defaultValue={server?.pvp ?? ""}><NativeSelectOption value="">—</NativeSelectOption>
      {pvpTypes.map((type) => <NativeSelectOption key={type} value={type}>{t(type)}</NativeSelectOption>)}</NativeSelect></Label>
    <Label>{t("discordInvite")}<Input type="url" name="discordInvite" maxLength={240}
      placeholder="https://discord.gg/…" defaultValue={server?.discord?.url ?? ""} /></Label>
    {server?.discord && <Caption>{t(server.discord.status === "pending" ? "discordPending" : server.discord.status === "verified" ? "discordVerified" : "discordExpired")}</Caption>}
    <Suspense fallback={<Pending t={t} />}>
      <DescriptionEditor t={t} document={server?.descriptionDocument} plain={server?.description ?? ""}
        onChange={onDescriptionChange} onError={onError} />
    </Suspense>
  </>
}

function EditListing({ server, onSaved, onWithdraw, t, session, locale }: ListingProps & {
  server: Server; onSaved: (server: Server) => void; onWithdraw: () => void
}) {
  const [message, setMessage] = useState("")
  const [description, setDescription] = useState<DescriptionDocument | null | undefined>(server.descriptionDocument ?? undefined)
  const errors = useFormErrors(t)
  const [busy, setBusy] = useState(false)

  async function change(method: string, data: object) {
    setBusy(true)
    setMessage("")
    try {
      const updated = await write<Server>(`/servers/${server.id}/manage`, method, data, session.csrf, locale)
      errors.clear()
      if (method === "DELETE") onWithdraw()
      else {
        onSaved(updated)
        setMessage(t("saved"))
      }
    } catch (failure) {
      errors.show((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <PageSection title={t("editListing")} className="listing-edit-section"><Form className="form-panel edit-listing" onInvalid={errors.onInvalid} onSubmit={(event) => {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    void change("PATCH", { ...fields, descriptionDocument: description, description: description === undefined ? server.description : "" })
  }}>
    <ListingFields t={t} server={server} onDescriptionChange={setDescription} onError={errors.show} />
    <Box className="button-row listing-edit-actions">
      <Button disabled={busy} type="submit">{t("save")}</Button>
      <DeleteButton label={t("withdraw")} confirmLabel={t("confirmWithdraw")} cancelLabel={t("cancel")}
        disabled={busy} onConfirm={() => void change("DELETE", {})} />
    </Box>
    {message && <Text role="status">{message}</Text>}
  </Form></PageSection>
}

const trafficMetrics = ["impressions", "listingClicks", "discordClicks", "websiteClicks"] as const

function TrafficOverview({ traffic, t, locale, demo }: Ui & { traffic: ListingTraffic; demo: boolean }) {
  const count = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 })
  return <PageSection title={t("listingTraffic")} description={<Text>{t(demo ? "sampleTraffic" : "trafficSinceStart")}</Text>}>
    <FactList className="listing-metrics">
      {trafficMetrics.map((metric) => <Box key={metric}><FactLabel>{t(metric)}</FactLabel><FactValue>{count.format(traffic[metric])}</FactValue></Box>)}
      <Box title={t("clickRateHint")}><FactLabel>{t("clickRate")}</FactLabel><FactValue>{traffic.impressions ? percent.format(traffic.listingClicks / traffic.impressions) : "—"}</FactValue></Box>
    </FactList>
  </PageSection>
}

function MyListings(props: ListingProps) {
  const { t, locale, session } = props
  const [selected, setSelected] = useState<number>()
  const [edits, setEdits] = useState<Record<number, Server>>({})
  const load = useResource<{ items: OwnedListing[] }>("/servers/mine", locale)
  return <Loaded load={load} t={t}>{({ items }) => {
    const server = items.find(({ id }) => id === selected) ?? items[0]
    if (!server) return <Text>{t("noListings")}</Text>

    return <Box className="listing-workspace">
      <HookSidebar label={t("myServers")} items={items.map(({ id, name }) => ({ id, label: name }))} value={server.id} onChange={setSelected} />
      <Box className="listing-detail" key={server.id}>
        <Box className="listing-heading">
          <Box><Subheading>{server.name}</Subheading><Caption>{address(server)}</Caption></Box>
          <Button variant="outline" size="sm" asChild><Link to={serverPath(server.listing)}>{t("viewListing")}</Link></Button>
        </Box>
        <TrafficOverview traffic={server.traffic} t={t} locale={locale} demo={session.demo} />
        {!session.demo && <EditListing server={edits[server.id] ?? server} onWithdraw={load.retry}
          onSaved={(updated) => setEdits((current) => ({ ...current, [updated.id]: updated }))} {...props} />}
      </Box>
    </Box>
  }}</Loaded>
}

function SessionContent({ session, sessionError, t, children }: Context & {
  children: (active: Session) => ReactNode
}) {
  if (session) return children(session)
  if (sessionError) return null
  return <Pending t={t} />
}

type ModalHandlers = {
  onSignedIn: (session: Session) => void
  onNavigate: (path: string) => void
  onSwitch: (mode: AuthSwitch) => void
}

export function AccountDialog({ action, onClose, onClosed, ...props }: Context & ModalHandlers & {
  action: DialogAction; onClose: () => void; onClosed: () => void
}) {
  const [email, setEmail] = useState("")
  const form = action === "add" && !props.session?.email ? "sign-up" : action
  const hint = form === "add" ? (props.session?.demo ? "demo_read_only" : "addHint") : hints[form]
  return <Dialog open onOpenChange={onClose}>
    <DialogContent closeLabel={props.t("close")} onClosed={onClosed} notifications={<Toaster label={props.t("notifications")} />}>
      <Box className="account-dialog-heading">
        <BrandImage />
        <DialogTitle className="dialog-title">{props.t(titles[form])}</DialogTitle>
        <DialogDescription>{props.t(hint)}</DialogDescription>
      </Box>
      <SessionContent {...props}>{(session) => form === "add"
        ? <AddListingForm {...props} session={session} />
        : <AuthForm {...props} key={form} action={form} session={session} email={email} onEmailChange={setEmail} />}
      </SessionContent>
    </DialogContent>
  </Dialog>
}

export function AccountPage(props: Context & { onNew: () => void }) {
  const { t, locale } = props
  return <Section className="account">
    <PageHeader title={t("myServers")} />
    <SessionContent {...props}>{(session) => session.email
      ? <>
        <Button type="button" variant="outline" onClick={props.onNew}>{t("newListing")}</Button>
        <MyListings session={session} t={t} locale={locale} />
      </>
      : <Button asChild><Link to="/account/sign-in?next=listings">{t("signIn")}</Link></Button>
    }</SessionContent>
  </Section>
}

function AddListingForm({ t, locale, session, onNavigate }: ListingProps & Pick<ModalHandlers, "onNavigate">) {
  const [busy, setBusy] = useState(false)
  const [description, setDescription] = useState<DescriptionDocument | null>()
  const errors = useFormErrors(t)

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const listing = await write<Server>("/servers/submit", "POST", { ...fields, port: Number(fields.port), descriptionDocument: description }, session.csrf, locale)
      onNavigate(serverPath(listing.listing))
    } catch (failure) {
      errors.show((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <Form className="form-panel" onInvalid={errors.onInvalid} onSubmit={send}>
    <Box className="endpoint-fields">
      <Label>{t("host")}<Input required name="host" placeholder="status.example.com" autoCapitalize="none" maxLength={253} /></Label>
      <Label>{t("port")}<Input required name="port" type="number" min={1024} max={65535} defaultValue={7171} /></Label>
    </Box>
    <ListingFields t={t} onDescriptionChange={setDescription} onError={errors.show} />
    <Button type="submit" disabled={busy || session.demo}>{t(busy ? "loading" : "verify")}</Button>
  </Form>
}

function PasswordField({ action, t, busy, onReset }: Pick<Ui, "t"> & {
  action: Exclude<AuthAction, "reset">; busy: boolean; onReset: () => void
}) {
  const id = useId()
  const [revealed, setRevealed] = useState(false)
  const signingIn = action === "sign-in"
  return <Box className="auth-field">
    <Box className="auth-label-row">
      <Label htmlFor={id}>{t(action === "reset-confirm" ? "newPassword" : "password")}</Label>
      {signingIn && <Button className="auth-link" variant="link" type="button" disabled={busy} onClick={onReset}>{t("forgot")}</Button>}
    </Box>
    <Box className="password-input">
      <Input id={id} name="password" required type={revealed ? "text" : "password"} minLength={signingIn ? 1 : 12}
        maxLength={128} autoComplete={signingIn ? "current-password" : "new-password"}
        autoFocus={action === "reset-confirm"} aria-describedby={signingIn ? undefined : `${id}-hint`} />
      <Button className="password-toggle" type="button" variant="ghost" size="icon-sm" aria-controls={id}
        aria-label={t(revealed ? "hidePassword" : "showPassword")} onClick={() => setRevealed(!revealed)}>
        {revealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </Box>
    {!signingIn && <Caption id={`${id}-hint`}>{t("passwordMinimum")}</Caption>}
  </Box>
}

function AuthForm({ action, t, locale, session, email, onEmailChange, onSignedIn, onSwitch }: ListingProps
  & Pick<ModalHandlers, "onSignedIn" | "onSwitch">
  & { action: AuthAction; email: string; onEmailChange: (value: string) => void }) {
  const [params] = useSearchParams()
  const emailId = useId()
  const [busy, setBusy] = useState(false)
  const errors = useFormErrors(t)
  const [complete, setComplete] = useState(false)
  const reset = action === "reset"
  const confirm = action === "reset-confirm"
  const signingIn = action === "sign-in"

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      if (action === "sign-in" || action === "sign-up") {
        onSignedIn(await write<Session>("/account/" + action, "POST", fields, session.csrf, locale))
      } else {
        const data = confirm ? { ...fields, uid: params.get("uid"), token: params.get("token") } : fields
        await write(confirm ? "/account/reset/confirm" : "/account/reset", "POST", data, session.csrf, locale)
        errors.clear()
        setComplete(true)
      }
    } catch (failure) {
      errors.show((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (complete) return <Box className="auth-form">
    <Box className="auth-result" role="status">
      {reset ? <MailCheck size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
      <Box>
        <Subheading>{t(reset ? "checkInbox" : "resetDone")}</Subheading>
        {reset && <Text>{t("resetSent")}</Text>}
      </Box>
    </Box>
    <Button type="button" className="auth-submit" onClick={() => onSwitch("sign-in")}>{t("backToSignIn")}</Button>
  </Box>

  return <Form className="auth-form" onInvalid={errors.onInvalid} onSubmit={send}>
    {!confirm && <Box className="auth-field">
      <Label htmlFor={emailId}>{t("email")}</Label>
      <Input id={emailId} name="email" required type="email" autoComplete={reset ? "email" : "username"}
        autoFocus autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onChange={(event) => onEmailChange(event.target.value)} />
    </Box>}
    {action !== "reset" && <PasswordField action={action} t={t} busy={busy} onReset={() => onSwitch("reset")} />}
    <Button className="auth-submit" type="submit" disabled={busy}>{t(busy ? "loading" : reset ? "sendReset" : titles[action])}</Button>
    {!confirm && <Box className="auth-footer">
      {!reset && <Text>{t(signingIn ? "newAccountPrompt" : "existingAccountPrompt")}</Text>}
      <Button className="auth-link" type="button" variant="link" disabled={busy}
        onClick={() => onSwitch(signingIn ? "sign-up" : "sign-in")}>
        {t(reset ? "backToSignIn" : signingIn ? "signUp" : "signIn")}
      </Button>
    </Box>}
  </Form>
}
