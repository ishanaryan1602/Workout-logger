import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { ClickPress } from "@/components/click-press";
import { RouteLoader } from "@/components/route-loader";
import { Toaster } from "@/components/toaster";
import { Inter, Poppins, Roboto } from "next/font/google";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-poppins",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-inter",
});
const roboto = Roboto({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-roboto",
});

export const metadata = {
  title: "FORM — Fitness tracker",
  description: "PPL hypertrophy workout and physique measurement tracker",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${poppins.variable} ${inter.variable} ${roboto.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(()=>{try{const m=localStorage.getItem("form-mode");const f=localStorage.getItem("form-font");const light=m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.classList.toggle("light",light);document.documentElement.style.colorScheme=light?"light":"dark";document.documentElement.dataset.accent="red";document.documentElement.dataset.font=f==="poppins"||f==="inter"||f==="roboto"?f:"poppins"}catch{}})()`,
          }}
        />
      </head>
      <body>
        <ClickPress />
        <RouteLoader />
        <Toaster />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
