import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from 'next/font/google';
import "./globals.css";
import { Providers } from "@/components/Providers"; 

// Initialize the font
const jakarta = Plus_Jakarta_Sans({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jakarta', 
});

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
  description: "The Accountability Engine for Design Systems",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="font-sans bg-vira-bone text-vira-neutral-500 antialiased">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}