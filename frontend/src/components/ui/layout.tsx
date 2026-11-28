import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Link } from "react-router-dom"

// Semantic layout and typography for composing shadcn/ui components.
export function Header(props: ComponentProps<"header">) { return <header {...props} /> }
export function Main(props: ComponentProps<"main">) { return <main {...props} /> }
export function BrandImage() { return <img src="/brand.svg" width={28} height={28} alt="" /> }
export function Nav(props: ComponentProps<"nav">) { return <nav {...props} /> }
export function Section(props: ComponentProps<"section">) { return <section {...props} /> }
export function Box(props: ComponentProps<"div">) { return <div {...props} /> }
export function Form(props: ComponentProps<"form">) { return <form {...props} /> }
export function PageHeader({ title, description, actions }: {
  title: string; description?: ReactNode; actions?: ReactNode
}) {
  return <header className="page-header" data-slot="page-header">
    <Box className="page-title"><h1>{title}</h1>{description}</Box>
    {actions}
  </header>
}
export function PageSection({ title, description, actions, level = 2, className, children, ...props }:
  ComponentProps<"section"> & { title: string; description?: ReactNode; actions?: ReactNode; level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3"
  return <section {...props} aria-label={title} className={cn("page-section", className)} data-slot="page-section" data-level={level}>
    <Box className="section-heading" data-slot="section-heading">
      <Box>
        <Heading>{title}</Heading>
        {description}
      </Box>
      {actions}
    </Box>
    {children}
  </section>
}
export function Subheading(props: ComponentProps<"h2">) { return <h2 {...props} /> }
export function Text(props: ComponentProps<"p">) { return <p {...props} /> }
export function Inline(props: ComponentProps<"span">) { return <span {...props} /> }
export function Code(props: ComponentProps<"code">) { return <code {...props} /> }
export function Caption(props: ComponentProps<"small">) { return <small {...props} /> }
export function FactList(props: ComponentProps<"dl">) { return <dl {...props} /> }
export function FactLabel(props: ComponentProps<"dt">) { return <dt {...props} /> }
export function FactValue(props: ComponentProps<"dd">) { return <dd {...props} /> }
export function ExternalLink(props: ComponentProps<"a">) { return <a {...props} /> }

export { Link }
