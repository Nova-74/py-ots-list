import type { Locale } from "./i18n"

export const themeKey = "ots-list.theme"
export const localeKey = "ots-list.locale"
export type Theme = "light" | "dark"

export function preferredTheme(): Theme {
  return localStorage.getItem(themeKey) === "light" ? "light" : "dark"
}

export function preferredLocale(): Locale {
  return localStorage.getItem(localeKey) === "pl" ? "pl" : "en"
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
}

export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale
}
