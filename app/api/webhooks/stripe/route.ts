import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import Stripe from "stripe";

export const runtime = "nodejs";

const planMonths = {
    MONTHLY: 1,
    THREE_MONTHS: 3,
    YEARLY: 12
} as const;

function getEndDate(start: Date, months: number) {
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + months + 1, 0);
    end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
    return end;
}

async function activateSubscription(intent: Stripe.PaymentIntent, startDate: Date) {
    const metadataId = intent.metadata.subscriptionId ?? intent.metadata.orderId;

    return prisma.$transaction(async (tx) => {
        const subscription = await tx.subscription.findUnique({
            where: {
                stripePaymentIntentId: intent.id
            },
        });

        if(!subscription) return "unlinked";
        if(subscription.status !== 'PENDING') return "already_handled";

        const priceInCents = Math.round(Number(subscription.price) * 100);
        if(
            metadataId !== subscription.id ||
            intent.status !== 'succeeded' || 
            intent.currency !== 'usd' ||
            intent.amount !== priceInCents ||
            intent.amount_received !== priceInCents
        ) {
            return "payment_mismatch";
        }

        const months = planMonths[subscription.plan];

        if(!months) throw new Error("Unknown subscription plan");

        const updated = await tx.subscription.updateMany({
            where: {
                id: subscription.id,
                userId: subscription.userId,
                stripePaymentIntentId: intent.id,
                status: 'PENDING',
                plan: subscription.plan,
                price: subscription.price,
            },
            data: {
                status: 'ACTIVE',
                startDate,
                endDate: getEndDate(startDate, months),
            },
        });

        if(updated.count === 0) return 'already_handled';

        await tx.user.updateMany({
            where: {
                id: subscription.userId,
                role: "user",
            },
            data: {
                role: "teacher",
            },
        });

        return "activated";
    });
}

export async function POST(req: Request) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const signature = req.headers.get('stripe-signature');

    if(!secret) {
        console.error("KidQuest: STRIPE_WEBHOOK_SECRET is missing");
        return NextResponse.json({
            error: "Webhook not configured"
        })
    }
    if(!signature) {
        return NextResponse.json({
            error: "Missing signature"
        })
    }

    let event: Stripe.Event;

    try {
        event = Stripe.webhooks.constructEvent(await req.text(), signature, secret);
    } catch {
        return NextResponse.json({
            error: "Invalid signature"
        })
    }
    if(event.livemode !== false || event.type !== 'payment_intent.succeeded') {
        return NextResponse.json({
            result: 'ignored'
        })
    }

    try {
        const startDate = new Date(event.created * 1000);
        const result = await activateSubscription(event.data.object, startDate);

        if(result === 'payment_mismatch') {
            console.error("KidQuest: payment mismatch", event.id);
            return NextResponse.json({
                error: result
            })
        }
        return NextResponse.json({result})
    } catch (error) {
        console.error("KidQuest: activation failed", event.id,
            error instanceof Error ? error.name : "UnknownError"
        );
        return NextResponse.json({
            error: "Activation failed"
        })
    }

}