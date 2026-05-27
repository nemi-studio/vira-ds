import { useNavIcon } from "@/lib/hooks/useNavIcon";

export function NavIcon({
  iconName,
  isActive,
  size = 20,
}: {
  iconName: string;
  isActive: boolean;
  size?: number;
}) {
  const fontVariationSettings = useNavIcon(iconName, isActive);
  return (
    <span
      className="material-symbols-rounded"
      style={{
        fontSize: size,
        lineHeight: 1,
        fontVariationSettings,
        transition: "font-variation-settings 0.15s",
      }}
      aria-hidden="true"
    >
      {iconName}
    </span>
  );
}
