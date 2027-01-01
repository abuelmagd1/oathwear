// Same wallet number for both the e-wallet and InstaPay transfers, and
// for the "send a screenshot" WhatsApp step in Checkout.jsx — one number
// to remember and check, not two.
export const PAYMENT_CONFIG = {
  paymentNumber: '01204543576'
}

export const PAYMENT_METHODS = [
  {
    id: 'cod',
    label: 'Cash on Delivery',
    note: 'Pay in cash when your order arrives. No card or transfer needed.'
  },
  {
    // id stays 'orange_cash' on purpose even though the label no longer
    // says Orange Cash: it's the value already written into the
    // payment_method column of every past order, so renaming it would
    // leave those historical orders showing a raw, unrecognised id in
    // the admin panel instead of a readable label. Only the customer-
    // facing label changed.
    id: 'orange_cash',
    label: 'E-Wallet',
    manualTransfer: true
  },
  {
    id: 'instapay',
    label: 'InstaPay',
    manualTransfer: true
  }
]

export function paymentMethodLabel(id) {
  return PAYMENT_METHODS.find(m => m.id === id)?.label || id
}
