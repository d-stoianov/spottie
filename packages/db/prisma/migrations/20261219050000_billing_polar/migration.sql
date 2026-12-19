-- Billing moved from Stripe to Polar: customers are keyed by user id, so the Stripe customer id goes.
DROP INDEX IF EXISTS "user_stripeCustomerId_key";
ALTER TABLE "user" DROP COLUMN "stripeCustomerId";
ALTER TABLE "user" RENAME COLUMN "stripeSubscriptionId" TO "subscriptionId";
ALTER TABLE "user" ADD COLUMN "storageSubscriptionId" TEXT;
