import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/layout/providers";
import { PRE_PAINT_LOCALE_SCRIPT } from "@/lib/session-keys";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "HLV — Plateforme multi-sites", template: "%s · HLV" },
  description: "Gestion multi-sites, RH, formation et LMS — HLV × ITgate",
  applicationName: "HLV",
  appleWebApp: { capable: true, title: "HLV", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f7b7b",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_LOCALE_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
