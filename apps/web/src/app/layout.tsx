import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: {
    default: messages.appName,
    template: `%s · ${messages.appName}`,
  },
  description: "Back office POS bengkel: transaksi jasa, suku cadang, dan outlet.",
};

const themeScript = `(function(){try{var key="workshop-pos-theme";var stored=window.localStorage.getItem(key);var dark=stored?stored==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",dark);}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-svh bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
