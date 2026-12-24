"use client";

import { approveSubscriptionPayment, createSubscriptionPayment } from "@/lib/actions/subscription.actions";
import {PayPalButtons, PayPalScriptProvider, usePayPalScriptReducer} from '@paypal/react-paypal-js'
import { toast } from "sonner";
import StripePayment from "./stripe-payment";

function PrintLoadingState() {
    const [{isPending, isRejected}] = usePayPalScriptReducer();

    if(isPending ) {
        return (
            <p>Loading PayPal...</p>
        )
    } 
    if(isRejected) {
        return (
            <p>Error loading PayPal</p>
        )
    }
    return null;
}

export function ReviewSubscriptionButton({
    paypalClientId, 
    stripeClientSecret,
    paymentMethod,
    subscriptionId,
    priceInCents
}: {
    paypalClientId: string, 
    stripeClientSecret: string | null,
    paymentMethod: string | null,
    subscriptionId: string,
    priceInCents: number
}) {
    const handleCreatePayPalOrder = async () => {
        const result = await createSubscriptionPayment();

        if(!result?.success || !result.paypalOrderId) {
            toast.error(result?.message)
            throw new Error(result?.message)
        } 

        return result.paypalOrderId

    };

    const handleApprovePayPalOrder = async (data: {orderID: string}) => {
        const result = await approveSubscriptionPayment({orderId: data.orderID});

        if (result?.success) {
            toast.success(result.message);
        } else {
            toast.error(
                result?.message ?? "Could not activate subscription"
            );
        }
    }

    return (
        <div className="w-full min-w-0 wrap-anywhere">
        {paymentMethod === 'PayPal' && (
            <PayPalScriptProvider options={{clientId: paypalClientId, currency: 'USD'}}>
                <PrintLoadingState/>
                <PayPalButtons className="w-full min-w-0" style={{layout: 'vertical', height: 45}} createOrder={handleCreatePayPalOrder} onApprove={handleApprovePayPalOrder}/>
        </PayPalScriptProvider>
        )}
        {paymentMethod === 'Stripe' && stripeClientSecret && (
            <StripePayment 
                priceInCents={priceInCents}
                subscriptionId={subscriptionId}
                clientSecret={stripeClientSecret}
            />
        )}
        </div>
    );
}
