import { lazy, Suspense, useRef, useState } from "react"
import { ChevronDown, Moon, Sun } from "lucide-react"
import { Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Box, BrandImage, ExternalLink, Header, Link, Main, Text } from "@/components/ui/layout"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { GooeyNav } from "@/components/ui/gooey-nav"
import { DirectoryPage } from "./directory"
import { AccountDialog, AccountPage, type AuthSwitch, type DialogAction } from "./account"
import { type Session, useResource, write } from "./api"
import { translator, type Locale } from "./i18n"
import { applyLocale, applyTheme, localeKey, preferredLocale, preferredTheme, themeKey } from "./preferences"
import { Pending } from "./shared"

const DetailPage = lazy(() => import("./detail"))
const StatsPage = lazy(() => import("./statistics"))
const ChartsPage = lazy(() => import("./charts"))

const directActions = new Map<string, DialogAction>([
  ["/account/add", "add"], ["/account/sign-in", "sign-in"], ["/account/sign-up", "sign-up"],
  ["/account/reset", "reset"], ["/account/reset-confirm", "reset-confirm"],
])

export function App() {
  const [locale, setLocale] = useState(preferredLocale)
  const [theme, setTheme] = useState(preferredTheme)
  const [session, setSession] = useState<Session>()
  const [accountError, setAccountError] = useState(false)
  const [dialog, setDialog] = useState<{ action: DialogAction; addAfter: boolean }>()
  const opener = useRef<HTMLElement>(null)
  const load = useResource<Session>("/session")
  const active = session ?? load.data
  const t = translator(locale)
  const ui = { t, locale }
  const navigate = useNavigate()
  const location = useLocation()
  const direct = directActions.get(location.pathname)
  const action = dialog?.action ?? direct
  const next = new URLSearchParams(location.search).get("next")
  const addAfter = dialog?.addAfter ?? (action === "add" || next === "add")
  const account = { ...ui, session: active, resetSession: load.retry, sessionError: load.error }

  async function signOut() {
    try {
      setSession(await write<Session>("/account/sign-out", "POST", {}, active!.csrf, locale))
      setAccountError(false)
      navigate("/")
    } catch {
      setAccountError(true)
    }
  }

  function changeTheme() {
    const selected = theme === "dark" ? "light" : "dark"
    localStorage.setItem(themeKey, selected)
    setTheme(selected)
    applyTheme(selected)
  }

  function changeLocale(selected: string) {
    localStorage.setItem(localeKey, selected)
    setLocale(selected as Locale)
    applyLocale(selected as Locale)
  }

  function openDialog(action: DialogAction, addAfter: boolean) {
    opener.current = document.activeElement as HTMLElement
    setDialog({ action, addAfter })
  }

  function dismiss(path?: string) {
    setDialog(undefined)
    if (path || direct) navigate(path ?? "/", { replace: !!direct })
  }

  function signedIn(value: Session) {
    setSession(value)
    if (addAfter) setDialog({ action: "add", addAfter: true })
    else dismiss(next === "listings" ? "/account/listings" : undefined)
  }

  function switchDialog(mode: AuthSwitch) {
    setDialog({ action: mode, addAfter })
    if (direct) navigate({
      pathname: "/account/" + mode,
      search: next ? new URLSearchParams({ next }).toString() : "",
    }, { replace: true })
  }

  const directory = <DirectoryPage {...ui} />

  return <>
    <ExternalLink className="skip" href="#content">{t("skip")}</ExternalLink>
    <Header className="site-header">
      <Box className="frame header-row">
        <Link className="brand" to="/"><BrandImage />OTS List</Link>
        <GooeyNav label={t("mainNavigation")} items={[
          { href: "/", label: t("directory") },
          { href: "/statistics", label: t("stats") },
          { href: "/charts", label: t("charts") },
        ]} />
        <Box className="preferences">
            <Button type="button" variant="ghost" size="icon-sm" onClick={changeTheme} aria-label={t(theme === "dark" ? "useLight" : "useDark")}>
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="locale-trigger" aria-label={t("language")}>
                  {locale.toUpperCase()}<ChevronDown aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" aria-label={t("language")}>
                <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
                  <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="pl">Polski</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
        </Box>
        <Box className="actions">
          {active?.email ? <>
            <Button variant="ghost" size="sm" asChild><Link to="/account/listings">{t("myServers")}</Link></Button>
            <Button variant="outline" size="sm" onClick={signOut}>{t("signOut")}</Button>
          </> : <>
            <Button variant="ghost" size="sm" onClick={() => openDialog("sign-in", false)}>{t("signIn")}</Button>
            <Button size="sm" onClick={() => openDialog("sign-up", false)}>{t("signUp")}</Button>
          </>}
        </Box>
      </Box>
    </Header>
    <Main className="frame main" id="content">
      {accountError && <Alert><AlertDescription>{t("failed")}</AlertDescription></Alert>}
      <Suspense fallback={<Pending t={t} />}>
        <Routes>
          <Route index element={directory} />
          <Route path="servers/:listing" element={<DetailPage {...ui} />} />
          <Route path="statistics" element={<StatsPage {...ui} />} />
          <Route path="charts" element={<ChartsPage {...ui} />} />
          {Array.from(directActions.keys(), (path) => <Route key={path} path={path} element={directory} />)}
          <Route path="account/:action" element={<AccountPage {...account} onNew={() => openDialog("add", false)} />} />
          <Route path="*" element={<Text className="message">{t("not_found")}</Text>} />
        </Routes>
      </Suspense>
    </Main>
    {action && <AccountDialog
      {...account} action={action}
      onClose={() => dismiss()}
      onClosed={() => opener.current?.focus()}
      onNavigate={dismiss}
      onSignedIn={signedIn}
      onSwitch={switchDialog}
    />}
  </>
}
