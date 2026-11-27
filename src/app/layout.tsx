import type { Metadata, Viewport } from "next";
import { Figtree, Geist_Mono } from "next/font/google";
import { AppLoadingProvider } from "@/components/ui/app-loading";
import { PwaRegister } from "./pwa-register";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "Hennder CRM",
  title: "Hennder CRM | Transforme clientes esquecidos em novas vendas",
  description:
    "Hennder CRM: transforme clientes esquecidos em novas vendas com inteligencia comercial e recompra.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Hennder CRM",
    statusBarStyle: "black-translucent",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "mobile-web-app-capable": "yes",
    "msapplication-TileColor": "#003b20",
    "msapplication-tap-highlight": "no",
  },
  icons: {
    icon: [
      { url: "/icons/hennder-icon-72.png", sizes: "72x72", type: "image/png" },
      { url: "/icons/hennder-icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/hennder-icon-128.png", sizes: "128x128", type: "image/png" },
      { url: "/icons/hennder-icon-144.png", sizes: "144x144", type: "image/png" },
      { url: "/icons/hennder-icon-152.png", sizes: "152x152", type: "image/png" },
      { url: "/icons/hennder-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/hennder-icon-384.png", sizes: "384x384", type: "image/png" },
      { url: "/icons/hennder-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f5ef" },
    { media: "(prefers-color-scheme: dark)", color: "#07130c" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${figtree.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link
          rel="preload"
          href="/lottie/carregando.json"
          as="fetch"
          type="application/json"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{const t=localStorage.getItem("henndercrm-theme")||localStorage.getItem("agrocrm-theme");document.documentElement.dataset.theme=t==="dark"?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}',
          }}
        />
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col">
        <PwaRegister />
        <AppLoadingProvider>{children}</AppLoadingProvider>
      </body>
    </html>
  );
}
