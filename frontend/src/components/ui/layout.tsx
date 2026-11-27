import type { ComponentProps } from "react"
import { Link, NavLink } from "react-router-dom"

// Semantic layout and typography for composing shadcn/ui components.
export function Header(props: ComponentProps<"header">) { return <header {...props} /> }
export function Main(props: ComponentProps<"main">) { return <main {...props} /> }
export function Footer(props: ComponentProps<"footer">) { return <footer {...props} /> }
export function Nav(props: ComponentProps<"nav">) { return <nav {...props} /> }
export function Section(props: ComponentProps<"section">) { return <section {...props} /> }
export function Box(props: ComponentProps<"div">) { return <div {...props} /> }
export function Form(props: ComponentProps<"form">) { return <form {...props} /> }
export function Heading(props: ComponentProps<"h1">) { return <h1 {...props} /> }
export function Subheading(props: ComponentProps<"h2">) { return <h2 {...props} /> }
export function Text(props: ComponentProps<"p">) { return <p {...props} /> }
export function Inline(props: ComponentProps<"span">) { return <span {...props} /> }
export function Caption(props: ComponentProps<"small">) { return <small {...props} /> }
export function FactList(props: ComponentProps<"dl">) { return <dl {...props} /> }
export function FactLabel(props: ComponentProps<"dt">) { return <dt {...props} /> }
export function FactValue(props: ComponentProps<"dd">) { return <dd {...props} /> }
export function List(props: ComponentProps<"ul">) { return <ul {...props} /> }
export function ListItem(props: ComponentProps<"li">) { return <li {...props} /> }
export function ExternalLink(props: ComponentProps<"a">) { return <a {...props} /> }

export { Link, NavLink }
