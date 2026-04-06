import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";

// 🎨 DESIGN SYSTEM HIERARCHY
import "./globals.css";             // 1. Tailwind & Base Resets
import "../styles/brand.css";       // 2. Marketing / Webflow Source of Truth
import "../styles/product.css";     // 3. Vira Product / UI Specifics

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
  description: "Eliminating design drift through automated governance.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${jakarta.variable} scroll-smooth`}>
      <body className="font-sans bg-vira-bone text-vira-neutral-500 antialiased min-h-screen">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}