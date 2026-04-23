"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import Image from "next/image";

export function Logo() {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme } = useTheme();

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="w-24 h-8" />; // Placeholder to prevent layout shift
  }

  return (
    <Image
      src={resolvedTheme === "dark" ? "/vira-logo-dark.svg" : "/vira-logo-light.svg"}
      alt="Vira"
      width={96}
      height={32}
      className="w-auto h-8"
      priority
    />
  );
}