import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { parseSiteOrigin } from "@/config/site-origin";
import { storeConfig } from "@/config/store";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: parseSiteOrigin(process.env.SAJED_SITE_URL),
  title: {
    default: `${storeConfig.name} | Dein Online-Shop`,
    template: `%s | ${storeConfig.name}`,
  },
  description: storeConfig.description,
  applicationName: storeConfig.name,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={storeConfig.language}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
