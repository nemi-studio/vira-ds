"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function Logo() {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-8 w-24" />;
  }

  return (
    <img
      src={resolvedTheme === "dark" ? "/vira-logo-light.svg" : "/vira-logo-dark.svg"}
      alt="Vira"
      className="h-8 w-auto"
    />
  );
}