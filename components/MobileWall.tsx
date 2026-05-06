import Image from "next/image";

export default function MobileWall() {
  return (
    <div
      className="mobile-only fixed inset-0 flex-col items-center justify-center gap-6 p-8 text-center z-[9999]"
      style={{ backgroundColor: "var(--ui-bg-2)" }}
    >
      <Image
        src="/vira-logo-dark.svg"
        alt="Vira"
        width={96}
        height={38}
        className="dark:hidden"
      />
      <Image
        src="/vira-logo-light.svg"
        alt="Vira"
        width={96}
        height={38}
        className="hidden dark:block"
      />
      <div>
        <h1 className="text-2xl font-bold mb-2" style={{ color: "var(--ui-text-1)" }}>
          Desktop only
        </h1>
        <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>
          Vira is designed for desktop. Open it on a larger screen to get started.
        </p>
      </div>
    </div>
  );
}
