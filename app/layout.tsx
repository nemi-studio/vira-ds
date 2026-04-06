// app/layout.tsx
import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";
import { Sidebar } from "@/components/Sidebar";

import "./globals.css";
import "../styles/brand.css";
import "../styles/product.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${jakarta.variable} scroll-smooth`}>
      <body className="font-sans antialiased min-h-screen text-vira-neutral-500">
        <Providers>
          
          {/* 🚨 THE FIX: Switched to flex layout */}
          <div className="flex h-screen w-screen overflow-hidden bg-[var(--vira-content-bg)]">
            
            <Sidebar />

            {/* 🚨 THE FIX: flex-1 forces this to fill the remaining space */}
            <main className="flex-1 overflow-y-auto p-12">
              <div className="max-w-7xl mx-auto">
                {children}
              </div>
            </main>

          </div>
        </Providers>
      </body>
    </html>
  );
}