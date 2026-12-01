/**
 * Razorpay Checkout in the browser.
 *
 * 1. POST /orders/:id/razorpay  -> the Razorpay order to open Checkout with (created on the server)
 * 2. Razorpay's own window takes the payment (UPI, cards, net banking, wallets)
 * 3. POST /orders/:id/pay with what Checkout returns; the server checks the signature and with
 *    Razorpay before issuing passes. Card and UPI details never touch CrowdGrid.
 */
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;

/** Loads Razorpay's checkout.js once. */
export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay did not load')));
    s.onerror = () => {
      loading = null; // allow a retry
      s.remove();
      reject(new Error('Could not load Razorpay. Check your internet connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return loading;
};

/**
 * Opens Checkout. Calls onSuccess with { razorpay_payment_id, razorpay_order_id, razorpay_signature },
 * onFailure with a message when a payment attempt fails (the window stays open for a retry),
 * and onClose when the person closes the window without paying.
 */
// UPI first (UPI ID, QR code, or a UPI app on phones), then cards, net banking and wallets.
const PAYMENT_BLOCKS = {
  display: {
    blocks: {
      upi: { name: 'Pay with UPI', instruments: [{ method: 'upi' }] },
      other: { name: 'Cards, net banking and wallets', instruments: [{ method: 'card' }, { method: 'netbanking' }, { method: 'wallet' }] },
    },
    sequence: ['block.upi', 'block.other'],
    preferences: { show_default_blocks: false },
  },
};

export const openRazorpay = async (start, { payer, onSuccess, onFailure, onClose }) => {
  const Razorpay = await loadRazorpay();
  // Details checked on our payment page: Razorpay shows them filled in and locked
  const prefill = { ...start.prefill, ...(payer || {}) };
  const checkout = new Razorpay({
    key: start.keyId,
    order_id: start.gatewayOrderId,
    amount: start.amount,
    currency: start.currency,
    name: start.name,
    description: start.description,
    prefill,
    readonly: { name: Boolean(prefill.name), contact: Boolean(prefill.contact), email: Boolean(prefill.email) },
    method: { upi: true, card: true, netbanking: true, wallet: true },
    config: PAYMENT_BLOCKS,
    theme: { color: '#e36f1e' }, // marigold
    retry: { enabled: true },
    modal: { confirm_close: true, ondismiss: onClose },
    handler: onSuccess,
  });
  checkout.on('payment.failed', (r) => onFailure(r?.error?.description || 'The payment did not go through. You can try again.'));
  checkout.open();
  return checkout;
};
