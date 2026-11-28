"use server";

import { auth, updateSession } from "@/auth";
import { prisma } from "../prisma";
import z from "zod";
import { subscriptionPlanSchema } from "../validators";
import { Prisma } from "../generated/prisma/client";
import { formatError } from "../format-error";
import { paypal } from "../paypal";
import { revalidatePath } from "next/cache";

export async function createUserSubscription(
  data: z.infer<typeof subscriptionPlanSchema>,
) {
  try {
    const session = await auth();

    const currentUser = await prisma.user.findFirst({
      where: { id: session?.user?.id },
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

    const paypalOrder = await paypal.createOrder(
      latestSubscription.price.toNumber(),
    );

    await prisma.subscription.update({
      where: {
        id: latestSubscription.id,
      },
      data: {
        providerPaymentId: paypalOrder.id,
      },
    });

    return {
      success: true,
      subscriptionId: latestSubscription.id,
      paypalOrderId: paypalOrder.id,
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

    const latestSubscription = await prisma.subscription.findFirst({
      where: {
        userId,
        providerPaymentId: data.orderId,
        status: "PENDING",
      },
    });
    if (!latestSubscription) throw new Error("Subscription is not found");

    const captureData = await paypal.capturePayment(data.orderId);

    if (
      !captureData ||
      captureData.id !== latestSubscription.providerPaymentId ||
      captureData.status !== "COMPLETED"
    ) {
      throw new Error("Error in PayPal payment");
    }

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
      await tx.subscription.update({
        where: {
          id: latestSubscription.id,
        }, 
        data: {
          status: 'ACTIVE',
          startDate,
          endDate,
        },
      });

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
    if(!session) throw new Error('User is not authenticated');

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
