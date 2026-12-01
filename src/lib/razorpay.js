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
/** True on phones and tablets, where UPI apps (GPay, PhonePe, Paytm) can be opened straight from the browser. */
export const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

// UPI Collect ("type your UPI ID") was switched off by NPCI on 28 Feb 2026. UPI now works as:
//   phones  -> intent: tap GPay / PhonePe / Paytm, the app opens to approve
//   laptops -> QR code: scan it with any UPI app
// A bare { method: 'upi' } instrument means Collect, which is why the UPI block came out empty.
const UPI_APPS = ['google_pay', 'phonepe', 'paytm'];
const UPI_INSTRUMENT = { method: 'upi', flows: ['intent', 'qr'], apps: UPI_APPS };
const HIDE_COLLECT = [{ method: 'upi', flows: ['collect'] }];

const displayConfig = (choice) =>
  choice === 'OTHER'
    ? {
        blocks: { other: { name: 'Card, net banking or wallet', instruments: [{ method: 'card' }, { method: 'netbanking' }, { method: 'wallet' }] } },
        sequence: ['block.other'],
        preferences: { show_default_blocks: false },
      }
    : {
        // UPI on top; Razorpay's other methods stay below it as a fallback
        blocks: { upi: { name: 'Pay with UPI: GPay, PhonePe, Paytm', instruments: [UPI_INSTRUMENT] } },
        sequence: ['block.upi'],
        hide: HIDE_COLLECT,
        preferences: { show_default_blocks: true },
      };

// choice: 'UPI' = UPI block first (live keys); 'OTHER' = cards, net banking, wallets only;
// 'ALL' = Razorpay's own list for the account (test keys: Razorpay offers no UPI there).
export const openRazorpay = async (start, { payer, choice = 'UPI', onSuccess, onFailure, onClose }) => {
  const Razorpay = await loadRazorpay();
  // Details checked on our payment page: Razorpay shows them filled in and locked
  const prefill = { ...start.prefill, ...(payer || {}), ...(choice === 'UPI' ? { method: 'upi' } : {}) };
  const checkout = new Razorpay({
    key: start.keyId,
    order_id: start.gatewayOrderId,
    amount: start.amount,
    currency: start.currency,
    name: start.name,
    description: start.description,
    prefill,
    readonly: { name: Boolean(prefill.name), contact: Boolean(prefill.contact), email: Boolean(prefill.email) },
    ...(choice === 'ALL' ? {} : { config: { display: displayConfig(choice) } }),
    theme: { color: '#cf2a44' }, // brand red
    retry: { enabled: true },
    modal: { confirm_close: true, ondismiss: onClose },
    handler: onSuccess,
  });
  checkout.on('payment.failed', (r) => onFailure(r?.error?.description || 'The payment did not go through. You can try again.'));
  checkout.open();
  return checkout;
};
