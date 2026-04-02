"use server";

import clientPromise from "@/lib/mongodb";
import Rule from "@/models/Rule";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache"; // 1. Added this missing import

export async function createRule(formData: FormData) {
  const name = formData.get("name") as string;
  const property = formData.get("property") as string;
  const value = formData.get("value") as string;
  const category = formData.get("category") as string;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  // Look for existing rule to update, otherwise create new
  await Rule.findOneAndUpdate(
    { name, property }, 
    { name, property, value, category },
    { upsert: true, new: true }
  );

  revalidatePath("/dashboard");
}

export async function deleteRule(id: string) {
  await clientPromise;
  
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  await Rule.findByIdAndDelete(id);
  
  revalidatePath("/"); 
}