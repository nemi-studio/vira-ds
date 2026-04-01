import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import clientPromise from "@/lib/mongodb";
import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { DashboardClient } from "@/components/Dashboard";

export default async function Home() {
  const session = await getServerSession();

  // If not logged in, show a simple landing state
  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-white">
        <h1 className="text-6xl font-black mb-4">Vira</h1>
        <p className="text-gray-500 mb-8">Please sign in to access the engine.</p>
        <a href="/api/auth/signin" className="px-8 py-3 bg-black text-white rounded-full font-medium">
          Sign In
        </a>
      </main>
    );
  }

  // Fetch the rules from MongoDB
  await clientPromise;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }
  
  // Get rules and convert them to simple objects so Next.js doesn't complain
  const rulesData = await Rule.find({}).sort({ createdAt: -1 });
  const rules = JSON.parse(JSON.stringify(rulesData));

  return <DashboardClient session={session} rules={rules} />;
}