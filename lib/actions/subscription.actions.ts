"use server";

import { requireAdmin } from "@/auth-guard";
import { auth, updateSession } from "@/auth";
import { prisma } from "../prisma";
import z from "zod";
import { subscriptionPlanSchema } from "../validators";
import { Prisma } from "../generated/prisma/client";
import { formatError } from "../format-error";
import { paypal } from "../paypal";
import { revalidatePath } from "next/cache";

export async function getSubscriptionById(id: string) {
  const userId = (await auth())?.user?.id;
  if (!userId || !z.uuid().safeParse(id).success) return null;

  return prisma.subscription.findFirst({
    where: { id, userId },
    select: { id: true, status: true, price: true, stripePaymentIntentId: true },
  });
}

export async function createUserSubscription(
  data: z.infer<typeof subscriptionPlanSchema>,
) {
  try {
    const session = await auth();

    if (!session?.user?.id) throw new Error("Unauthorized");
    const currentUser = await prisma.user.findFirst({
      where: { id: session.user.id },
    });

    if (!currentUser) throw new Error("User not found");

    const subscription = subscriptionPlanSchema.parse(data);

    const subscriptionPrices = {
      MONTHLY: new Prisma.Decimal("9.99"),
      THREE_MONTHS: new Prisma.Decimal("24.99"),
      YEARLY: new Prisma.Decimal("79.99"),
    };

    const createdSubscription = await prisma.subscription.create({
      data: {
        userId: currentUser.id,
        plan: subscription.plan,
        status: "PENDING",
        price: subscriptionPrices[subscription.plan],
      },
    });
    return {
      success: true,
      message: "Subscription selected successfully",
      subscriptionId: createdSubscription.id,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getMyPendingSubscription() {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) return undefined;

  const subscription = await prisma.subscription.findFirst({
    where: {
      userId,
      status: "PENDING",
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return subscription ?? undefined;
}

export async function createSubscriptionPayment() {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) return undefined;

    const latestSubscription = await getMyPendingSubscription();
    if (!latestSubscription) throw new Error("Subscription is not found");

    const marker = `creating:${latestSubscription.id}`;
    await prisma.subscription.updateMany({
      where: { id: latestSubscription.id, userId, status: "PENDING", providerPaymentId: null },
      data: { providerPaymentId: marker },
    });
    const pending = await prisma.subscription.findFirst({
      where: { id: latestSubscription.id, userId, status: "PENDING" },
    });
    if (!pending?.providerPaymentId) throw new Error("Subscription is not pending");
    let orderId = pending.providerPaymentId;
    if (orderId === marker) {
      // PayPal keeps create-order idempotency keys for a limited time. Never
      // retry an uncertain attempt after that window has nearly elapsed.
      if (Date.now() - pending.updatedAt.getTime() > 5 * 60 * 60 * 1000) {
        throw new Error("Payment creation requires manual reconciliation");
      }
      const created = z.object({ id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/) }).parse(
        await paypal.createOrder(pending.price.toNumber(), pending.id),
      );
      await prisma.subscription.updateMany({
        where: { id: pending.id, userId, status: "PENDING", providerPaymentId: marker },
        data: { providerPaymentId: created.id },
      });
      const saved = await prisma.subscription.findFirst({
        where: { id: pending.id, userId, status: "PENDING" },
        select: { providerPaymentId: true },
      });
      if (saved?.providerPaymentId !== created.id) throw new Error("Payment creation requires reconciliation");
      orderId = created.id;
    }

    return {
      success: true,
      subscriptionId: latestSubscription.id,
      paypalOrderId: orderId,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function approveSubscriptionPayment(data: { orderId: string }) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) return undefined;

    const orderId = z.string().regex(/^[A-Za-z0-9-]{1,64}$/).parse(data.orderId);
    const latestSubscription = await prisma.subscription.findFirst({
      where: { userId, providerPaymentId: orderId },
    });
    if (!latestSubscription) throw new Error("Subscription is not found");

    if (latestSubscription.status === "ACTIVE") {
      await updateSession({});
      return { success: true, message: "Subscription already activated" };
    }
    if (latestSubscription.status !== "PENDING") throw new Error("Subscription is not pending");
    let captureData;
    try { captureData = await paypal.capturePayment(orderId); }
    catch { captureData = await paypal.getOrder(orderId); }
    const order = z.object({
      id: z.string(), status: z.literal("COMPLETED"),
      purchase_units: z.array(z.object({ payments: z.object({ captures: z.array(z.object({ status: z.literal("COMPLETED"), amount: z.object({ currency_code: z.literal("USD"), value: z.string() }) })).length(1) }) })).length(1),
    }).parse(captureData);
    if (order.id !== latestSubscription.providerPaymentId || !new Prisma.Decimal(order.purchase_units[0].payments.captures[0].amount.value).equals(latestSubscription.price)) throw new Error("PayPal payment details do not match subscription");

    const startDate = new Date();
    const endDate = new Date(startDate);

    if (latestSubscription.plan === "MONTHLY") {
      endDate.setMonth(endDate.getMonth() + 1);
    } else if (latestSubscription.plan === "THREE_MONTHS") {
      endDate.setMonth(endDate.getMonth() + 3);
    } else if (latestSubscription.plan === "YEARLY") {
      endDate.setFullYear(endDate.getFullYear() + 1);
    }

    await prisma.$transaction(async (tx) => {
      const activated = await tx.subscription.updateMany({
        where: { id: latestSubscription.id, status: "PENDING", providerPaymentId: orderId }, 
        data: {
          status: 'ACTIVE',
          startDate,
          endDate,
        },
      });

      if (activated.count === 0) {
        const current = await tx.subscription.findFirst({ where: { id: latestSubscription.id, userId, status: "ACTIVE", providerPaymentId: orderId } });
        if (!current) throw new Error("Subscription activation failed");
        return;
      }
      await tx.user.updateMany({
        where: {
          id: userId,
          role: "user",
        },
        data: {
          role: "teacher"
        }
      })

    })

    await updateSession({});

    return {
      success: true,
      message: "Subscription activated successfully",
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getMySubscriptions() {
  const session = await auth();
    if(!session?.user?.id) throw new Error('User is not authenticated');

    const data = await prisma.subscription.findMany({
        where: {
          userId: session?.user?.id, 
          status: {
            not: "PENDING"
          } },
        orderBy: {createdAt: 'desc'},
    })

    return {
      data
    }
}

export async function getAllSubscriptions({
  query
}: {
  query: string
}) {

  await requireAdmin();
  const queryFilter = query && query !== 'all' ? {
    user: {
      name: {
        contains: query,
        mode: 'insensitive'
      } as Prisma.StringFilter
    }
  } : {};

  const data = await prisma.subscription.findMany({
    where: {
      ...queryFilter,
      status: {
        not: 'PENDING'
      }
    },
    orderBy: {
      createdAt: 'desc'
    },
    include: {
      user: {
        select: {
          name: true
        }
      }
    },
  });

  const dataCount = await prisma.subscription.count({
    where: {
      status: {
        not: 'PENDING'
      }
    }
  });

  return {
    data,
    dataCount
  }

}

export async function deleteSubscription(id: string) {
  try {
    await requireAdmin();
    await prisma.subscription.delete({
      where: {
        id,
      }
    });

    revalidatePath('/admin/subscriptions')

    return {
      success: true,
      message: 'Subscription deleted successfully'
    }
  } catch (error) {
    return {
      success: false,
      message: formatError(error)
    }
  }
}
