import { setRequestLocale } from "next-intl/server";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { PatientPanelRoot } from "@/components/panel/patient-panel-root";
import { AiAssistantHost } from "@/components/ai-assistant/ai-assistant-host";

export default async function PublicLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <PatientPanelRoot />
      {/* Owner §4 — public-site AI assistant (floating glass trigger +
          chat window). Sits below the panel overlay / sheet layers. */}
      <AiAssistantHost />
    </div>
  );
}
