import Stripe from "stripe";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-11-20.acacia",
});

export const STRIPE_PLANS = {
  free: {
    name: "Free",
    price: 0,
    priceId: null,
    projectLimit: 1,
    features: [
      "1 project",
      "Unlimited rules",
      "Unlimited assets",
      "Vira Console access",
      "Basic audit reports",
    ],
  },
  pro: {
    name: "Pro",
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    projectLimit: 999,
    features: [
      "Unlimited projects",
      "Everything in Free",
      "GitHub integration",
      "Figma sync",
      "Export audit reports",
      "Priority support",
    ],
  },
};