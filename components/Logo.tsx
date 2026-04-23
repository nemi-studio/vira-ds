"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function Logo() {
  const [mounted, setMounted] = useState(false);
  const { theme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Show dark logo by default during loading
  const logoSrc = !mounted || theme === "dark" ? "/vira-logo-dark.svg" : "/vira-logo-light.svg";

  return (
    <img
      src={logoSrc}
      alt="Vira"
      className="h-8 w-auto"
    />
  );
}