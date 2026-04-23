import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { ThemeProvider } from "next-themes";
import { plusJakarta } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
  description: "Design governance, enforced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning className={plusJakarta.variable}>
        <body suppressHydrationWarning className={plusJakarta.className}>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
            {children}
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}