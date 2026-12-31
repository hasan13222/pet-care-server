type TFakeIntent = {
  id: string;
  client_secret: string;
  status: string;
  amount: number;
  currency: string;
  metadata: Record<string, string>;
};

/** Every payment created in the current test. Set `status` to act as Stripe. */
export const fakeIntents: TFakeIntent[] = [];

export class FakeStripe {
  paymentIntents = {
    create: async (
      params: Pick<TFakeIntent, 'amount' | 'currency' | 'metadata'>,
    ) => {
      const id = `pi_${fakeIntents.length + 1}`;
      const intent = {
        ...params,
        id,
        client_secret: `${id}_secret`,
        status: 'requires_payment_method',
      };
      fakeIntents.push(intent);
      return { ...intent };
    },
    retrieve: async (id: string) => {
      const intent = fakeIntents.find((item) => item.id === id);
      if (!intent) throw new Error(`No such payment_intent: ${id}`);
      return { ...intent };
    },
  };
}
