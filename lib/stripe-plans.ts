// Plan limits and pricing constants. Safe to import from client or
// server code — contains no secrets. The Stripe SDK client (which
// requires STRIPE_SECRET_KEY) lives in lib/stripe.ts, which is
// server-only.

export const STRIPE_PLANS = {
  free: {
    price: 0,
    projectLimit: 1,
  },
  pro: {
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    projectLimit: 999,
  },
};
