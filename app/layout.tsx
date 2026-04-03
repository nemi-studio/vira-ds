import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";

// 🚨 THIS LINE IS CRITICAL. If it's missing, add it! 🚨
import "./globals.css";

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
    <html lang="en" className={jakarta.variable}>
      <body className="font-sans bg-vira-bone text-vira-neutral-500 antialiased min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}