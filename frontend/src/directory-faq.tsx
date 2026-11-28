import { Faq } from "@/components/ui/faq"
import { Box, Code, ExternalLink, Inline, PageSection, Text } from "@/components/ui/layout"
import type { Translate } from "./shared"

export function DirectoryFaq({ t }: { t: Translate }) {
  return <Box className="prose directory-faq">
    <PageSection id="faq" title={t("faqTitle")}>
      <Faq items={[
        { id: "docker", question: t("faqDocker"), answer: <>
          <Text>{t("faqDockerAnswer")}</Text>
          <Code><Inline>docker compose up</Inline>{" "}<Inline>--build</Inline>{" "}<Inline>--detach</Inline>{" "}<Inline>--wait</Inline></Code>
          <Text>{t("faqOpenAt")} <ExternalLink href="http://localhost:8080">localhost:8080</ExternalLink>.</Text>
        </> },
        { id: "demo", question: t("faqDemo"), answer: t("faqDemoAnswer") },
        { id: "storage", question: t("faqStorage"), answer: t("faqStorageAnswer") },
        { id: "project", question: t("faqProject"), answer: t("faqProjectAnswer") },
        { id: "listing", question: t("faqListing"), answer: t("faqListingAnswer") },
        { id: "contribute", question: t("faqContribute"), answer: <>
          <Text>{t("faqContributeAnswer")}</Text>
          <Code>python scripts/check.py</Code>
          <Text>{t("faqCoverage")}</Text>
        </> },
      ]} />
    </PageSection>
  </Box>
}
