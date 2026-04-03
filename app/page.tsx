import { getServerSession } from "next-auth";
import { redirect } from "next/navigation"; 
import clientPromise from "@/lib/mongodb";
import Rule from "@/models/Rule";
import mongoose from "mongoose";

// THE FIX: Pointing to the components folder where Dashboard.tsx actually lives!
import DashboardClient from "@/components/Dashboard";

export default async function Home() {
  const session = await getServerSession();

  // If not logged in, show the Vira-branded landing state
  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-vira-bone p-v-3 font-sans text-center">
        <div className="space-y-v-1">
          <h1 className="text-vira-display-lg font-black tracking-tighter uppercase text-vira-neutral-500">
            Vira <span className="text-vira-primary-500 italic">Vault</span>
          </h1>
          <p className="text-vira-body-md font-bold text-vira-neutral-300 uppercase tracking-widest max-w-xs mx-auto">
            Authorized Access Only // Please sign in to engage the engine.
          </p>
        </div>
        
        <a 
          href="/api/auth/signin" 
          className="mt-v-4 px-v-4 py-v-1.5 bg-vira-neutral-500 text-white rounded-full font-black uppercase text-vira-body-sm tracking-[0.2em] hover:bg-vira-primary-500 transition-all shadow-lg active:scale-95"
        >
          Identify Yourself
        </a>
      </main>
    );
  }

  // Fetch the rules from MongoDB
  await clientPromise;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }
  
  // Get rules and convert them to plain objects for Next.js
  const rulesData = await Rule.find({}).sort({ createdAt: -1 });
  const rules = JSON.parse(JSON.stringify(rulesData));

  return <DashboardClient session={session} rules={rules} />;
}