import AssetsClient from "@/components/AssetsClient";

export default function AssetsPage() {
  return (
    <div className="p-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-h1 text-black dark:text-white mb-2">Assets</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Your visual asset vault. Upload logos, icons, and brand materials.
          </p>
        </div>
        <AssetsClient />
      </div>
    </div>
  );
}