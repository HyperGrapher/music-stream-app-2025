import "@/styles/globals.css";
import { env } from "@/env";
import { type Metadata, type Viewport } from "next";
import { Anton, Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { Toaster } from "@/components/ui/sonner"
import { TRPCReactProvider } from "@/trpc/react";
import { getSessionUser } from "@/server/session-user";
import { VisitTracker } from "@/components/VisitTracker";
import { AuthProvider } from "@/components/AuthProvider";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f0d0b',
};

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL ?? env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: "Music Stream",
  description: "Stream and share music from independent creators.",
  openGraph: { siteName: "Music Stream", type: "website" },
  icons: [{ rel: "icon", url: "/favicon.ico" }],
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

// Ember identity fonts (docs/styling-prd.md 2.2). Self-hosted by next/font with size-adjusted fallbacks (no layout
// shift). Anton is preloaded because it is the landing page's largest above-the-fold text; the others swap in.
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton-face" });
const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: "italic", variable: "--font-instrument-serif-face", preload: false });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono-face", preload: false });

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();

  return (
    <html lang="en" className={`${geist.variable} ${anton.variable} ${instrumentSerif.variable} ${geistMono.variable}`}>
      <body className="dark">
        <TRPCReactProvider>
          <AuthProvider initialUser={user} />
          <VisitTracker />
          {children}
        </TRPCReactProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            unstyled: true,
            classNames: {
              toast: 'surface flex items-center gap-3 p-4 rounded-xl text-sm !bg-ink-850/95 shadow-card backdrop-blur-md',
              title: 'font-medium text-paper',
              description: 'text-paper-dim mt-1',
              actionButton: 'px-3 py-1.5 rounded-pad bg-ember-500 hover:bg-ember-400 text-ink-950 font-semibold shadow-pad-ember active:translate-y-px transition-colors',
              cancelButton: 'px-3 py-1.5 rounded-pad bg-zinc-800 hover:bg-zinc-700 text-paper font-medium shadow-pad active:translate-y-px transition-colors',
              closeButton: 'text-paper-mute hover:text-paper transition-colors',
              success: 'border-l-4 border-l-green-500 pl-3',
              error: 'border-l-4 border-l-red-500 pl-3',
              warning: 'border-l-4 border-l-amber-500 pl-3',
              info: 'border-l-4 border-l-paper-dim pl-3',
              loading: 'border-l-4 border-l-ember-500 pl-3',
            },
            duration: 5000,
          }}
        />
      </body>
    </html>
  );
}
