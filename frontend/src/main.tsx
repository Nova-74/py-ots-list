import React from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router-dom"
import "@fontsource-variable/inter"
import { App } from "./app"
import { applyLocale, applyTheme, preferredLocale, preferredTheme } from "./preferences"
import "./styles.css"

applyTheme(preferredTheme())
applyLocale(preferredLocale())
createRoot(document.getElementById("root")!).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>)
