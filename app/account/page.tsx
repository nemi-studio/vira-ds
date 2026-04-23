import { UserProfile } from "@clerk/nextjs";

export default function AccountPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-3">
        <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black dark:text-white">
          Account
        </h1>
        <p className="text-vira-body-sm font-bold text-vira-neutral-400 dark:text-zinc-500 uppercase tracking-widest mt-0.5">
          Manage your profile and settings
        </p>
      </div>

      <UserProfile 
        appearance={{
          elements: {
            rootBox: "w-full",
            card: "bg-white dark:bg-zinc-900 border border-vira-neutral-100 dark:border-white/5 shadow-none",
          },
        }}
      />
    </div>
  );
}