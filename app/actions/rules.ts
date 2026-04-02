"use server";

import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";

export async function createRule(formData: FormData) {
  const name = formData.get("name") as string;
  const property = formData.get("property") as string;
  const value = formData.get("value") as string;
  const category = formData.get("category") as string;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  // Smart Upsert: Update if Name+Property exists, else Create
  await Rule.findOneAndUpdate(
    { name, property }, 
    { name, property, value, category },
    { upsert: true, new: true }
  );

  revalidatePath("/dashboard");
}

export async function deleteRule(id: string) {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  await Rule.findByIdAndDelete(id);
  
  // Changed from "/" to "/dashboard" to match your UI
  revalidatePath("/dashboard"); 
}