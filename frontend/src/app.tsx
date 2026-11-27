import { Alert, AlertDescription } from "@/components/ui/alert"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Box, ExternalLink, Footer, Header, Inline, Link, Main, Nav, NavLink, Text } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { lazy, Suspense, useState } from "react"
import { Plus, Settings2, Swords } from "lucide-react"
import { Route, Routes, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import ThemeSelector, { DEFAULT_THEMES } from "@/components/ui/theme-selector"
import { DirectoryPage } from "./directory"
import { AccountPage } from "./account"
import { type Session, useResource, write } from "./api"
import { translator } from "./i18n"
import { applyLocale, applyTheme, localeKey, preferredLocale, preferredTheme, themeKey, type Theme } from "./preferences"
import { Pending } from "./shared"

const DetailPage = lazy(() => import("./detail"))
const StatsPage = lazy(() => import("./statistics"))

export function App() {
  const [locale, setLocale] = useState(preferredLocale)
  const [theme, setTheme] = useState(preferredTheme)
  const [session, setSession] = useState<Session>()
  const [accountError, setAccountError] = useState(false)
  const load = useResource<Session>("/session")
  const active = session ?? load.data
  const t = translator(locale)
  const ui = { t, locale }
  const navigate = useNavigate()

  async function signOut() {
    try {
      setSession(await write<Session>("/account/sign-out", "POST", {}, active!.csrf, locale))
      setAccountError(false)
      navigate("/")
    } catch {
      setAccountError(true)
    }
  }

  function changeTheme(value: string) {
    const selected = value as Theme
    localStorage.setItem(themeKey, selected)
    setTheme(selected)
    applyTheme(selected)
  }

  return <>
    <ExternalLink className="skip" href="#content">{t("skip")}</ExternalLink>
    <Header className="site-header">
      <Box className="frame header-grid">
        <Link className="brand" to="/"><Inline className="mark"><Swords size={19} aria-hidden="true" /></Inline> OTS List</Link>
        <Nav className="navigation" aria-label={t("directory")}>
          <NavLink to="/" end>{t("directory")}</NavLink>
          <NavLink to="/statistics">{t("stats")}</NavLink>
        </Nav>
        <Box className="actions">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" aria-label={t("appearance")}><Settings2 size={17} aria-hidden="true" /></Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="appearance-menu" aria-label={t("appearance")}>
              <Label className="appearance-language">{t("language")}
                <NativeSelect value={locale} onChange={(event) => {
                  const value = event.target.value as "en" | "pl"
                  localStorage.setItem(localeKey, value)
                  setLocale(value)
                  applyLocale(value)
                }}><NativeSelectOption value="en">English</NativeSelectOption><NativeSelectOption value="pl">Polski</NativeSelectOption></NativeSelect>
              </Label>
              <ThemeSelector aria-label={t("theme")} value={theme} onChange={changeTheme}
                themes={DEFAULT_THEMES.map((option) => ({ ...option, label: t(option.value as Theme) }))} />
            </PopoverContent>
          </Popover>
          {active?.email ? <>
            <Link className="header-session" to="/account/listings">{t("myServers")}</Link>
            <Button variant="ghost" className="sign-out" onClick={signOut}>{t("signOut")}</Button>
          </> : <Link className="header-session" to="/account/sign-in">{t("signIn")}</Link>}
          <Button asChild className="add-button"><Link to="/account/add"><Plus size={17} aria-hidden="true" />{t("add")}</Link></Button>
        </Box>
      </Box>
    </Header>
    <Main className="frame main" id="content">
      {accountError && <Alert><AlertDescription>{t("failed")}</AlertDescription></Alert>}
      <Suspense fallback={<Pending t={t} />}>
        <Routes>
          <Route index element={<DirectoryPage {...ui} />} />
          <Route path="servers/:id" element={<DetailPage {...ui} />} />
          <Route path="statistics" element={<StatsPage {...ui} />} />
          <Route path="account/:action" element={<AccountPage {...ui} session={active} resetSession={load.retry} sessionError={load.error} onSession={setSession} />} />
          <Route path="*" element={<Text className="message">{t("not_found")}</Text>} />
        </Routes>
      </Suspense>
    </Main>
    <Footer className="frame footer">
      <Button variant="link" asChild><ExternalLink href="https://www.rareui.com/">{t("attribution")}</ExternalLink></Button>
    </Footer>
  </>
}
