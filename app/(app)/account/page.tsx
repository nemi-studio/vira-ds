import { UserProfile } from "@clerk/nextjs";

export default function AccountPage() {
  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      
      {/* Page header */}
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
        <h1 className="text-h1 text-black dark:text-white mb-1">
          Account
        </h1>
        <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
          Manage your profile and settings
        </p>
      </div>

      {/* Clerk UserProfile */}
      <div className="w-full">
        <UserProfile
          appearance={{
            elements: {
              rootBox: "w-full",
              card: "w-full border border-vira-neutral-200 dark:border-white/5 shadow-sm bg-white dark:bg-zinc-900",
              navbar: "bg-vira-neutral-50 dark:bg-zinc-800",
              navbarButton: "text-black dark:text-white hover:bg-vira-neutral-100 dark:hover:bg-zinc-700",
              headerTitle: "text-black dark:text-white",
              headerSubtitle: "text-vira-neutral-500 dark:text-zinc-500",
              formButtonPrimary: "bg-vira-primary-500 hover:bg-vira-primary-600",
              formFieldLabel: "text-black dark:text-white",
              formFieldInput: "bg-white dark:bg-zinc-800 border-vira-neutral-200 dark:border-white/10 text-black dark:text-white",
              footerAction: "hidden",
            },
          }}
        />
      </div>
      
    </div>
  );
}