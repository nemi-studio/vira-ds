"use server";

import clientPromise from "@/lib/mongodb";
import Rule from "@/models/Rule";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache"; // 1. Added this missing import

export async function createRule(formData: FormData) {
  const session = await getServerSession();
  if (!session) throw new Error("Not authenticated");

  await clientPromise; 
  
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  // 2. Combined the logic to include category
  const name = formData.get("name");
  const category = formData.get("category");
  const property = formData.get("property");
  const value = formData.get("value");

  await Rule.create({
    name,
    category,
    property,
    value,
  });

  revalidatePath("/");
  return { success: true };
}

export async function deleteRule(id: string) {
  await clientPromise;
  
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  await Rule.findByIdAndDelete(id);
  
  revalidatePath("/"); 
}