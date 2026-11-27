import "./globals.css";
import { TopNav } from "@/components/top-nav";
import { ClickPress } from "@/components/click-press";
import { RouteLoader } from "@/components/route-loader";
import { Inter } from "next/font/google";
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-inter" });
export const metadata = { title: "FORM — Fitness tracker", description: "Local-first fitness and physique tracker" };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`(()=>{try{const m=localStorage.getItem("form-mode");const f=localStorage.getItem("form-font");const light=m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.classList.toggle("light",light);document.documentElement.style.colorScheme=light?"light":"dark";document.documentElement.dataset.accent="purple";document.documentElement.dataset.font=f==="inter"||f==="mono"||f==="system"?f:"system"}catch{}})()`}} /></head><body className={inter.variable}><ClickPress /><RouteLoader /><div className="min-h-screen"><header className="site-header"><TopNav /></header><main className="w-full"><div className="page-content mx-auto w-full max-w-none px-5 pb-10 pt-[116px] md:w-4/5 md:px-0 md:pb-16 md:pt-[132px]">{children}</div></main></div></body></html> }
