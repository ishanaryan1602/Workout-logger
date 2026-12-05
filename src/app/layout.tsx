import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { ClickPress } from "@/components/click-press";
import { QueryProvider } from "@/components/query-provider";
import { PwaRegister } from "@/components/pwa-register";
import { RouteLoader } from "@/components/route-loader";
import { Toaster } from "@/components/toaster";
import "@fontsource/poppins/latin-300.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/inter/latin-300.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/roboto/latin-300.css";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-600.css";

export const metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Workout Logger", statusBarStyle: "default" as const },
  icons: { apple: "/apple-touch-icon.png" },
  title: "FORM — Fitness tracker",
  description: "PPL hypertrophy workout and physique measurement tracker",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className="light"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(()=>{try{const m=localStorage.getItem("form-mode");const f=localStorage.getItem("form-font");const light=m==="system"?matchMedia("(prefers-color-scheme: light)").matches:m!=="dark";document.documentElement.classList.toggle("light",light);document.documentElement.style.colorScheme=light?"light":"dark";document.documentElement.dataset.accent="emerald";document.documentElement.dataset.font=f==="poppins"||f==="inter"||f==="roboto"?f:"poppins"}catch{}})()`,
          }}
        />
      </head>
      <body>
        <QueryProvider>
          <PwaRegister />
          <ClickPress />
          <RouteLoader />
          <Toaster />
          <AppShell>{children}</AppShell>
        </QueryProvider>
      </body>
    </html>
  );
}
