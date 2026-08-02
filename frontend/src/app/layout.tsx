import type { Metadata } from "next";
import { Syne, Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  variable: "--font-vazirmatn",
  display: "swap",
});

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-syne",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pouya Cloud",
  description: "فروشگاه هوشمند پویا کلود",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={`dark ${vazirmatn.variable} ${syne.variable}`}>
      <body className="font-sans">
        {children}
      </body>
    </html>
  );
}
