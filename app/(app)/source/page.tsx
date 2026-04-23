import SourceClient from "@/components/SourceClient";

export default function SourcePage() {
  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      
      {/* Page header */}
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
        <h1 className="text-h1 text-black dark:text-white mb-1">
          Source
        </h1>
        <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
          Your design token vault. Define the rules that govern your system.
        </p>
      </div>

      {/* Token management */}
      <SourceClient />
      
    </div>
  );
}