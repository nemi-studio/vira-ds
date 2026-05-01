import Stripe from "stripe";

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("STRIPE_SECRET_KEY is not set");
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2026-04-22.dahlia",
});

export const STRIPE_PLANS = {
  free: {
    price: 0,
    projectLimit: 3, // Changed from 1 to 3
  },
  pro: {
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    projectLimit: 999,
  },
};