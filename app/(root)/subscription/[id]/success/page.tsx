import { getSubscriptionById } from "@/lib/actions/subscription.actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const SuccessPage = async (props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment_intent?: string | string[] }>;
}) => {
  const { id } = await props.params;
  const { payment_intent: paymentIntentId } = await props.searchParams;
  const subscription = await getSubscriptionById(id);

  if (!subscription || !subscription.stripePaymentIntentId ||
      paymentIntentId !== subscription.stripePaymentIntentId) {
    notFound();
  }

  const intent = await stripe.paymentIntents.retrieve(subscription.stripePaymentIntentId);
  // Older PaymentIntents stored the subscription ID under orderId.
  const { subscriptionId, orderId } = intent.metadata;
  const amount = subscription.price.mul(100).toNumber();
  if (
    intent.id !== subscription.stripePaymentIntentId ||
    (subscriptionId ?? orderId) !== subscription.id ||
    (orderId != null && orderId !== subscription.id) ||
    intent.currency !== "usd" ||
    intent.amount !== amount
  ) {
    notFound();
  }

  if (intent.status !== "succeeded") {
    return <p>{intent.status === "processing"
      ? "Payment is being processed."
      : "Payment has not been completed."}</p>;
  }
  if (intent.amount_received !== amount) notFound();

  return (
    <div className="max-w-4xl w-full mx-auto space-y-8">
      <div className="flex flex-col gap-6 items-center">
        <h1 className="hero-title text-4xl">Thanks for subscribing!</h1>
        <p className="hero-text text-2xl text-green-400">Payment successful!</p>
        {subscription.status === "ACTIVE" && (
          <Link className="btn-primary" href="/teacher">Go To Teacher Panel</Link>
        )}
        {subscription.status === "PENDING" && (
          <p className="hero-text">Your subscription is being activated. Refresh this page in a moment.</p>
        )}
      </div>
    </div>
  );
};

export default SuccessPage;
