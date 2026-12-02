import { APPEARANCE_KEY, appearancePeriod } from '@/lib/appearance';
import { palettes } from '@/lib/appearancePalette';
import { jsonParaScript } from '@/lib/jsonParaScript';
import type { Metadata, Viewport } from "next";
import { Arvo, Geist, Geist_Mono, Montserrat, Noto_Serif, Roboto } from "next/font/google";
import AppShell from "@/components/layout/AppShell";
import { ToastProvider } from "@/components/ui/Toast";
import ServiceWorkerRegistrar from "@/components/pwa/ServiceWorkerRegistrar";
import ScriptDoServidor from "@/components/layout/ScriptDoServidor";
import "./globals.css";
import "@/components/ui/Field.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Fontes que o usuário pode escolher no mapa mental (FONTES em lib/mapaMental/estilo.ts). Sem
// pré-carga: o arquivo só é baixado quando um mapa usa a fonte.
const montserrat = Montserrat({ variable: "--font-mapa-montserrat", subsets: ["latin"], preload: false });
const roboto = Roboto({ variable: "--font-mapa-roboto", subsets: ["latin"], preload: false });
const arvo = Arvo({ variable: "--font-mapa-arvo", subsets: ["latin"], weight: ["400", "700"], preload: false });
const notoSerif = Noto_Serif({ variable: "--font-mapa-serifada", subsets: ["latin"], preload: false });

export const metadata: Metadata = {
  title: {
    default: "Operum",
    template: "%s | Operum",
  },
  description: "Gestão de projetos com Kanban",
  applicationName: "Operum",
  // Instalado na tela inicial do iPhone (PWA, MOB-18); o manifest vem de app/manifest.ts.
  appleWebApp: { capable: true, title: "Operum", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-icon-180.png", sizes: "180x180" }],
  },
};

// Sem viewportFit "cover": as áreas seguras (notch, barra inicial) ainda não
// são tratadas nas telas; isso entra com a navegação mobile (MOB-01).
export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} ${montserrat.variable} ${roboto.variable} ${arvo.variable} ${notoSerif.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Cor inicial da aparência antes da hidratação, sem piscar. Só no HTML do servidor
            (ScriptDoServidor): o React nunca cria a tag no cliente, então não há o aviso
            "Encountered a script tag while rendering React component". */}
        <ScriptDoServidor id="operum-appearance-initial" codigo={`(()=>{let mode='automatic';try{mode=localStorage.getItem(${jsonParaScript(APPEARANCE_KEY)})||mode}catch{}const pick=${appearancePeriod.toString()};const period=pick(mode,new Date().getHours(),matchMedia('(prefers-color-scheme: dark)').matches);const colors=${jsonParaScript(Object.fromEntries(Object.entries(palettes).map(([key, value]) => [key, { bg: value.bg, text: value.text }])))};const root=document.documentElement;root.style.setProperty('--operum-initial-bg',colors[period].bg);root.style.setProperty('--operum-initial-text',colors[period].text);root.dataset.appearanceInitial=period})()`} />
      </head>
      <body className="h-full flex flex-col" suppressHydrationWarning>
        <ToastProvider>
          <AppShell>{children}</AppShell>
          <ServiceWorkerRegistrar />
        </ToastProvider>
      </body>
    </html>
  );
}
