import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";
import { Sidebar } from "@/components/Sidebar"; // Import our new component

// DESIGN SYSTEM HIERARCHY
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
      {/* Apply base font and content area background token */}
      <body className="font-sans antialiased min-h-screen bg-[var(--vira-content-bg)] text-vira-neutral-500">
        <Providers>
          
          {/* THE GRID: Anchors the layout structure seen in Figma */}
          <div className="grid grid-cols-[280px_1fr] h-screen w-screen overflow-hidden">
            
            {/* 1. Sidebar (Fixed on the left, handles its own scrolling) */}
            <Sidebar />

            {/* 2. Main Content Area (Fills remaining space, handles inner scrolling) */}
            <main className="flex-grow overflow-y-auto p-12">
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