import {loadStripe} from '@stripe/stripe-js';
import {Elements, LinkAuthenticationElement, PaymentElement, useElements, useStripe} from '@stripe/react-stripe-js';
import { FormEvent, useState } from 'react';
import { SERVER_URL } from '@/lib/constants';
import { formatCurrency } from '@/lib/utils';

const StripeForm = ({subscriptionId, priceInCents}: {subscriptionId: string, priceInCents: number}) => {
    const stripe = useStripe();
    const elements = useElements();

    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [email, setEmail] = useState('');

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();

        if(stripe == null || elements == null || email == null ) return;
        
        setIsLoading(true);

        stripe.confirmPayment({
            elements,
            confirmParams: {
                return_url: `${SERVER_URL}/subscription/${subscriptionId}/stripe-payment-success`
            }
        }).then(({error}) => {
            if (error?.type === 'card_error' || error?.type === 'validation_error') {
                setErrorMessage(error?.message ?? 'An unknown error occured');
            } else if (error) {
                setErrorMessage('An unknown error occurred');
            }
        }).finally(() => setIsLoading(false));
    }

    return (
        <form className='space-y-4' onSubmit={handleSubmit}>
            <div className='hero-text text-xl'>
                Stripe Checkout
            </div>
            {errorMessage && 
            <div className='text-destructive'>{errorMessage}</div>
            }
            <PaymentElement />
            <div>
                <LinkAuthenticationElement
                onChange={(e) => setEmail(e.value.email)}
                />
            </div>
            <button
            className='w-full btn-primary'
            disabled={stripe == null || elements == null || isLoading}
            >
                {isLoading
                ? 'Purchasing...'
                : `Purchase ${formatCurrency(priceInCents / 100)}`
                }
            </button>
        </form>
    )

    }

const StripePayment = ({priceInCents, subscriptionId, clientSecret}: {
    priceInCents: number,
    subscriptionId: string,
    clientSecret: string,
}) => {

    const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY as string);



    return (
        <Elements
        options={{
            clientSecret,
        }}
        stripe={stripePromise}
        >

            <StripeForm subscriptionId={subscriptionId} priceInCents={priceInCents} />

        </Elements>
    );
}
 
export default StripePayment;