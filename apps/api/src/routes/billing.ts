import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import Stripe from "stripe";
import { prisma } from "@spottie/db";
import { env } from "../env";
import { AppError } from "../lib/errors";
import { requireUser, type AppEnv } from "./context";
import { track } from "../lib/analytics";

/**
 * Pro subscription through Stripe. Checkout collects card, billing address and VAT ID; the billing portal
 * handles card changes, invoices and cancelling. The webhook is the only place that changes `user.plan`.
 * Without STRIPE_SECRET_KEY + STRIPE_PRICE_PRO billing is off and the UI falls back to "contact us".
 */
const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
export const billingEnabled = Boolean(stripe && env.STRIPE_PRICE_PRO);
/** Extra storage (100 GB blocks) can be bought on top of Pro. */
export const storageAddonEnabled = billingEnabled && Boolean(env.STRIPE_PRICE_STORAGE);
const MAX_EXTRA_BLOCKS = 50;

/** Subscription states that keep Pro. past_due keeps it while Stripe retries the card. */
const PRO_STATUSES: Stripe.Subscription.Status[] = ["active", "trialing", "past_due"];

const settingsUrl = (query = "") => `${env.APP_URL.replace(/\/$/, "")}/settings${query}`;

function requireStripe(): Stripe {
  if (!stripe || !env.STRIPE_PRICE_PRO) throw new HTTPException(503, { message: "Billing is not set up" });
  return stripe;
}

/** The user's Stripe customer, created on first use and remembered. */
async function customerFor(s: Stripe, user: { id: string; email: string; name: string; stripeCustomerId: string | null }) {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await s.customers.create({ email: user.email, name: user.name, metadata: { userId: user.id } });
  await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

export const billing = new Hono<AppEnv>()
  /** Start a Pro subscription: returns the Stripe Checkout URL (or the portal, if already subscribed). */
  .post("/checkout", async (c) => {
    const s = requireStripe();
    const sessionUser = requireUser(c);
    if (sessionUser.isAnonymous) throw new HTTPException(403, { message: "Create an account before upgrading" });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });
    const customer = await customerFor(s, user);

    if (user.stripeSubscriptionId && user.subscriptionStatus && PRO_STATUSES.includes(user.subscriptionStatus as Stripe.Subscription.Status)) {
      const portal = await s.billingPortal.sessions.create({ customer, return_url: settingsUrl() });
      return c.json({ url: portal.url });
    }

    const checkout = await s.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price: env.STRIPE_PRICE_PRO!, quantity: 1 }],
      // Billing details for invoices: address (required) and an optional VAT / tax ID, saved on the customer.
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      customer_update: { name: "auto", address: "auto" },
      ...(env.STRIPE_AUTOMATIC_TAX ? { automatic_tax: { enabled: true } } : {}),
      allow_promotion_codes: true,
      subscription_data: { metadata: { userId: user.id } },
      metadata: { userId: user.id },
      success_url: settingsUrl("?billing=success"),
      cancel_url: settingsUrl("?billing=cancelled"),
    });
    if (!checkout.url) throw new HTTPException(502, { message: "Stripe did not return a checkout URL" });
    return c.json({ url: checkout.url });
  })
  /** Set how many extra 100 GB storage blocks the Pro subscription carries (0 removes the add-on). Prorated. */
  .post("/storage", async (c) => {
    const s = requireStripe();
    if (!env.STRIPE_PRICE_STORAGE) throw new HTTPException(503, { message: "Extra storage is not set up" });
    const body = (await c.req.json().catch(() => ({}))) as { blocks?: unknown };
    const blocks = Number(body.blocks);
    if (!Number.isInteger(blocks) || blocks < 0 || blocks > MAX_EXTRA_BLOCKS) throw new HTTPException(400, { message: "Choose 0 to 50 blocks" });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: requireUser(c).id } });
    if (user.plan !== "PRO" || !user.stripeSubscriptionId) throw new AppError(402, "STORAGE_NEEDS_PRO", "Extra storage is available on Pro.");
    const sub = await s.subscriptions.retrieve(user.stripeSubscriptionId);
    const item = sub.items.data.find((i) => i.price.id === env.STRIPE_PRICE_STORAGE);
    if (blocks === 0 && item) await s.subscriptionItems.del(item.id, { proration_behavior: "create_prorations" });
    else if (item) await s.subscriptionItems.update(item.id, { quantity: blocks, proration_behavior: "create_prorations" });
    else if (blocks > 0) await s.subscriptionItems.create({ subscription: sub.id, price: env.STRIPE_PRICE_STORAGE, quantity: blocks, proration_behavior: "create_prorations" });
    // The webhook confirms it too; update now so the new space shows straight away.
    await prisma.user.update({ where: { id: user.id }, data: { extraStorageBlocks: blocks } });
    track(user.id, "storage_changed", { blocks });
    return c.json({ blocks });
  })
  /** Stripe's customer portal: card, billing details, invoices, cancel. */
  .post("/portal", async (c) => {
    const s = requireStripe();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: requireUser(c).id } });
    if (!user.stripeCustomerId) throw new HTTPException(404, { message: "No billing account yet" });
    const portal = await s.billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: settingsUrl() });
    return c.json({ url: portal.url });
  });

/** Copy a subscription onto its user: plan, status, renewal date, cancel flag. */
async function syncSubscription(sub: Stripe.Subscription, userIdHint?: string | null) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = sub.metadata?.userId || userIdHint;
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId } })
    : await prisma.user.findUnique({ where: { stripeCustomerId: customerId } });
  if (!user) {
    console.warn(`[billing] no user for subscription ${sub.id} (customer ${customerId})`);
    return;
  }
  // A newer subscription replaced this one (e.g. re-subscribed): ignore events about the old one.
  if (user.stripeSubscriptionId && user.stripeSubscriptionId !== sub.id && sub.status === "canceled") return;

  // The billing period end moved from the subscription to its items in newer Stripe API versions.
  // The Pro item (a subscription may also carry the storage add-on).
  const items = sub.items?.data ?? [];
  const item = (items.find((i) => i.price.id === env.STRIPE_PRICE_PRO) ?? items[0]) as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const storageItem = env.STRIPE_PRICE_STORAGE ? items.find((i) => i.price.id === env.STRIPE_PRICE_STORAGE) : undefined;
  const periodEnd = item?.current_period_end ?? (sub as Stripe.Subscription & { current_period_end?: number }).current_period_end;
  const pro = PRO_STATUSES.includes(sub.status);
  // Funnel: the moment an account starts or stops paying (Pro set by hand never passes through here).
  const price = item?.price;
  const value = { plan: "pro", value: (price?.unit_amount ?? 0) / 100, currency: price?.currency?.toUpperCase() };
  if (pro && user.plan !== "PRO") track(user.id, "subscription_started", { ...value, status: sub.status });
  if (!pro && user.plan === "PRO" && user.stripeSubscriptionId === sub.id) track(user.id, "subscription_canceled", { ...value, status: sub.status });
  await prisma.user.update({
    where: { id: user.id },
    data: {
      plan: pro ? "PRO" : "FREE",
      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,
      subscriptionStatus: sub.status,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end || sub.cancel_at),
      extraStorageBlocks: pro ? (storageItem?.quantity ?? 0) : 0,
    },
  });
  console.info(`[billing] ${user.id}: ${sub.status} → ${pro ? "PRO" : "FREE"}`);
}

/** POST /api/billing/webhook: Stripe events, verified with STRIPE_WEBHOOK_SECRET. Mounted before the session middleware. */
export async function stripeWebhook(c: Context) {
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) return c.json({ error: "Billing is not set up" }, 503);
  const signature = c.req.header("stripe-signature");
  if (!signature) return c.json({ error: "Missing signature" }, 400);
  let event: Stripe.Event;
  try {
    // The signature covers the exact raw body, so read it as text before anything parses it.
    event = await stripe.webhooks.constructEventAsync(await c.req.text(), signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    console.warn("[billing] webhook signature check failed:", e instanceof Error ? e.message : e);
    return c.json({ error: "Invalid signature" }, 400);
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode === "subscription" && session.subscription) {
        const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
        await syncSubscription(await stripe.subscriptions.retrieve(subId), session.client_reference_id);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object);
      break;
  }
  return c.json({ received: true });
}
