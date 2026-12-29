import type { Metadata } from "next";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "TourBracket — Platform Turnamen & Bracket Real-Time",
  description:
    "Buat bagan turnamen 4 hingga 128+ peserta dengan sistem eliminasi coret, acak bagan, token acak, dan ticket in-app.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="arena-grid min-h-screen antialiased">
        <ConvexClientProvider>
          <AppShell>{children}</AppShell>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
