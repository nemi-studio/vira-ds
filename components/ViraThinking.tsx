import { PulsingDots } from "@/components/ui/PulsingDots";

export default function ViraThinking() {
  return (
    <div className="flex items-center py-2">
      <PulsingDots size="md" color="var(--color-vira-primary-500)" />
    </div>
  );
}
