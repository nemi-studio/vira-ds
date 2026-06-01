import "server-only";
import Stripe from "stripe";

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("STRIPE_SECRET_KEY is not set");
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2026-04-22.dahlia",
});

// Plan constants moved to lib/stripe-plans.ts so they can be imported
// from client components without pulling in the secret-key check.
// Re-export here for backwards compatibility with any code that
// already imports STRIPE_PLANS from "@/lib/stripe" — note that doing
// so still pulls this server-only module into the importing file.
// Prefer importing from "@/lib/stripe-plans" directly.
export { STRIPE_PLANS } from "./stripe-plans";
