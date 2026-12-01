import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CreditCard, Lock, ShoppingCart, Smartphone, Trash2 } from 'lucide-react';
import API, { errorMessage } from '../lib/api';
import { rupees, useCart } from '../lib/cart';
import { cachePass } from '../lib/passCache';
import { isPhone, openRazorpay } from '../lib/razorpay';
import { useAuth } from '../lib/auth';
import {
  cardNumberError, cleanText, cvvError, emailError, expiryError, firstError, payerNameError, upiIdError,
} from '../lib/validate';
import { phoneError } from '../lib/phone';
import Notice from '../components/Notice';
import PassCard from '../components/PassCard';
import PageTitle from '../components/PageTitle';
import PhoneField from '../components/PhoneField';
import TestUpiQr from '../components/TestUpiQr';
import { useCelebrate } from '../components/SuccessSplash';

const PAID_WITH = { UPI: 'UPI', CARD: 'Card', NETBANKING: 'Net banking', WALLET: 'Wallet' };

/** One labelled input with its error shown under it once the field was left or Pay was pressed. */
function Field({ id, label, error, show, hint, optional, ...input }) {
  const visible = Boolean(error && show);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}{optional && <span className="font-normal text-ink-soft"> (optional)</span>}
      </label>
      <input id={id} className={`field ${visible ? 'border-kumkum' : ''}`} aria-invalid={visible ? 'true' : 'false'} aria-describedby={`${id}-help`} {...input} />
      <p id={`${id}-help`} className={`mt-1 text-sm ${visible ? 'font-semibold text-kumkum' : 'text-ink-soft'}`} role={visible ? 'alert' : undefined}>
        {visible ? error : hint}
      </p>
    </div>
  );
}

const cardDigits = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
const expiryFmt = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

const NAMED_KINDS = ['EVENT', 'TRANSIT', 'PREBOOK']; // camps ask for guest names when they are added
const peopleOf = (i) => Math.max(1, Number(i.input?.people) || 1);

/** Names for each person on a ticket or bus pass, Person 1 filled with the account holder's name. */
const namesOf = (i, me) => {
  const n = peopleOf(i);
  const have = Array.isArray(i.input?.guestNames) ? i.input.guestNames : [];
  return Array.from({ length: n }, (_, k) => have[k] ?? (k === 0 ? me : ''));
};

function CartStep({ onContinue, busy }) {
  const cart = useCart();
  const { user } = useAuth();
  const me = cleanText(user?.name || '', 'personName');
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState({});
  const named = cart.items.filter((i) => NAMED_KINDS.includes(i.kind));
  const nameErrors = Object.fromEntries(named.flatMap((i) => namesOf(i, me).map((n, k) => [`${i.key}#${k}`, payerNameError(n).replace(/^Full name/, 'Name').replace('Enter your name as on your ID', 'Enter the name as on their ID')])));
  const firstBad = Object.values(nameErrors).find(Boolean);
  const setName = (i, k, value) => {
    const names = namesOf(i, me);
    names[k] = cleanText(value, 'personName');
    cart.setInput(i.key, { guestNames: names });
  };
  const next = () => {
    setTried(true);
    if (firstBad) {
      document.querySelector('[data-guest-names] [aria-invalid="true"]')?.focus();
      return;
    }
    // Save Person 1's prefilled name too, so the server gets one name per person. The order is made
    // from these lines directly: the cart's saved copy only updates on the next render.
    const lines = cart.items.map((i) => (NAMED_KINDS.includes(i.kind) ? { ...i, input: { ...i.input, guestNames: namesOf(i, me).map((n) => n.trim()) } } : i));
    lines.forEach((i) => NAMED_KINDS.includes(i.kind) && cart.setInput(i.key, { guestNames: i.input.guestNames }));
    onContinue(lines);
  };
  if (cart.count === 0) {
    return (
      <div className="panel space-y-3 p-6 text-center">
        <ShoppingCart className="mx-auto text-ink-soft" size={40} aria-hidden />
        <p className="text-lg font-semibold">Your cart is empty</p>
        <p className="text-ink-soft">Paid camps and bus passes appear here. Free services are booked straight away.</p>
        <Link to="/yatra/simhastha-kumbh-2027" className="btn-primary">Browse services</Link>
      </div>
    );
  }
  return (
    <div className="panel p-5">
      <ul className="divide-y divide-line">
        {cart.items.map((i) => (
          <li key={i.key} className="flex flex-wrap items-start gap-3 py-3">
            <div className="flex-1">
              <p className="font-bold">{i.label}</p>
              <p className="text-ink-soft">{i.detail}</p>
            </div>
            <p className="font-semibold tabular-nums">{rupees(i.estimate)}</p>
            <button type="button" className="grid size-11 flex-none place-items-center rounded-lg text-ink-soft hover:bg-kumkum-wash hover:text-kumkum" aria-label={`Remove ${i.label}`} onClick={() => cart.remove(i.key)}>
              <Trash2 size={20} />
            </button>
            {NAMED_KINDS.includes(i.kind) && (
              <fieldset className="mt-3 w-full basis-full space-y-3 rounded-xl bg-mist p-3" data-guest-names>
                <legend className="sr-only">Who {peopleOf(i) === 1 ? 'is this pass' : 'are these passes'} for?</legend>
                <p className="text-sm font-semibold">Who {peopleOf(i) === 1 ? 'is this pass' : 'are these passes'} for? <span className="font-normal text-ink-soft">Full name as on their ID</span></p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {namesOf(i, me).map((n, k) => {
                    const id = `guest-${i.key}-${k}`.replace(/[^A-Za-z0-9_-]/g, '-');
                    return (
                      <Field
                        key={id} id={id} label={peopleOf(i) === 1 ? 'Name' : `Person ${k + 1}${k === 0 ? ' (you?)' : ''}`}
                        autoComplete={k === 0 ? 'name' : 'off'} autoCapitalize="words" maxLength={80} placeholder="e.g. Sunita Deshmukh"
                        value={n} onChange={(e) => setName(i, k, e.target.value)} onBlur={() => setTouched((t) => ({ ...t, [`${i.key}#${k}`]: true }))}
                        error={nameErrors[`${i.key}#${k}`]} show={tried || touched[`${i.key}#${k}`]} hint="Letters and spaces only" required
                      />
                    );
                  })}
                </div>
              </fieldset>
            )}
            {i.kind === 'LODGING' && i.input?.guestNames?.length > 0 && (
              <p className="basis-full text-sm text-ink-soft">Guests: {i.input.guestNames.join(', ')}</p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-lg">
        <span className="font-semibold">Estimated total</span>
        <span className="font-bold tabular-nums">{rupees(cart.total)}</span>
      </div>
      {tried && firstBad && <p className="mt-3 font-semibold text-kumkum" role="alert">Please enter a real name for every person.</p>}
      <button type="button" className="btn-primary mt-4 w-full text-lg" disabled={busy} onClick={next}>
        {busy ? 'Checking prices and availability…' : 'Continue to payment'}
      </button>
    </div>
  );
}

function PayStep({ order, onPaid, onBack }) {
  const [method, setMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Which gateway the server uses: Razorpay when its keys are set, otherwise the demo form below
  const [gw, setGw] = useState(null);
  useEffect(() => {
    API.get('/orders/payment-config')
      .then(({ data }) => setGw(data))
      .catch(() => setGw({ provider: 'UNKNOWN' }));
  }, []);
  const razorpay = gw?.provider === 'RAZORPAY';
  // Razorpay completes UPI QR and app payments only with live keys. With test keys, UPI is practised
  // on this page instead (the server allows it only while the keys are test keys).
  const testUpi = razorpay && gw?.testUpi === true && method === 'UPI';
  const [upiApp, setUpiApp] = useState(''); // GPAY | PHONEPE | PAYTM: the app chosen for "pay on this device"
  const [approving, setApproving] = useState(false); // the practice "approve in your UPI app" step
  const [qr, setQr] = useState(null); // { token, expiresAt } once Pay made the UPI QR

  // Payer details for Razorpay, filled from the account and checked before its window opens
  const { user } = useAuth();
  const [payer, setPayer] = useState(() => ({
    name: cleanText(user?.name || '', 'personName'),
    countryCode: user?.countryCode || '91',
    phone: user?.phone || '',
    email: user?.email || '',
  }));
  const [touched, setTouched] = useState({});
  const [tried, setTried] = useState(false); // Pay was pressed: show every error
  const touch = (f) => () => setTouched((t) => ({ ...t, [f]: true }));
  const show = (f) => tried || touched[f];

  const errors = razorpay
    ? {
        name: payerNameError(payer.name),
        phone: phoneError(payer.countryCode, payer.phone),
        email: emailError(payer.email),
      }
    : method === 'UPI'
      ? { upi: upiIdError(upiId) }
      : { number: cardNumberError(card.number), expiry: expiryError(card.expiry), cvv: cvvError(card.cvv) };
  const invalid = firstError(...Object.values(errors));

  const checkFields = () => {
    setTried(true);
    if (invalid) {
      setError('Please correct the highlighted details.');
      document.querySelector('[aria-invalid="true"]')?.focus();
      return false;
    }
    return true;
  };

  // Razorpay: open its window; when it reports success, the server checks the payment and issues passes
  const payWithRazorpay = async (e) => {
    e.preventDefault();
    if (!checkFields()) return;
    setBusy(true);
    setError('');
    try {
      const { data: start } = await API.post(`/orders/${order._id}/razorpay`);
      await openRazorpay(start, {
        choice: method === 'UPI' ? 'UPI' : 'OTHER',
        payer: {
          name: payer.name.trim(),
          contact: `+${payer.countryCode}${payer.phone}`,
          ...(payer.email.trim() ? { email: payer.email.trim() } : {}),
        },
        onSuccess: async (response) => {
          try {
            const { data } = await API.post(`/orders/${order._id}/pay`, response);
            onPaid(data);
          } catch (err) {
            setError(`${errorMessage(err)} If money was taken, check your passbook in a few minutes.`);
          } finally {
            setBusy(false);
          }
        },
        onFailure: (message) => setError(message),
        onClose: () => setBusy(false),
      });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  // Test UPI: an app button leads to a practice approval step; a typed UPI ID is paid straight away
  const TEST_HANDLES = { GPAY: 'test@okaxis', PHONEPE: 'test@ybl', PAYTM: 'test@paytm' };
  const sendTestUpi = async (id) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await API.post(`/orders/${order._id}/pay`, { method: 'UPI', upiId: id, testUpi: true });
      onPaid(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setApproving(false);
    }
  };
  // Pay -> the server makes a QR for this order; the QR panel waits for the phone to approve
  const makeQr = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await API.post(`/orders/${order._id}/upi-qr`);
      setQr(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const payTestUpi = (e) => {
    e.preventDefault();
    if (!checkFields()) return;
    makeQr();
  };

  const pay = async (e) => {
    e.preventDefault();
    if (!checkFields()) return;
    setBusy(true);
    setError('');
    try {
      const body = method === 'UPI' ? { method, upiId } : { method, cardNumber: card.number, expiry: card.expiry, cvv: card.cvv };
      const { data } = await API.post(`/orders/${order._id}/pay`, body);
      onPaid(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={testUpi ? payTestUpi : razorpay ? payWithRazorpay : pay} className="space-y-5" noValidate>
      <div className="panel p-5">
        <h2 className="text-lg font-bold">Order summary</h2>
        {order.expiresAt && (
          <p className="text-sm text-ink-soft">
            Please pay by {new Date(order.expiresAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}. After 15 minutes the order lapses and places are rechecked.
          </p>
        )}
        <ul className="mt-2 divide-y divide-line">
          {order.items.map((i) => (
            <li key={i._id} className="flex justify-between gap-3 py-2">
              <span>
                <span className="font-semibold">{i.label}</span>
                <span className="block text-sm text-ink-soft">{i.detail}</span>
              </span>
              <span className="font-semibold tabular-nums">{rupees(i.amount)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t border-line pt-3 text-xl font-bold">
          <span>To pay</span>
          <span className="tabular-nums">{rupees(order.total)}</span>
        </div>
      </div>

      <div className="panel space-y-4 p-5">
        {!gw ? (
          <p className="text-sm text-ink-soft">Loading payment options…</p>
        ) : gw.provider === 'UNKNOWN' ? (
          <Notice tone="error">Could not load payment options. Check your internet connection and reload this page.</Notice>
        ) : razorpay ? (
          <div className="space-y-2" data-testid="razorpay-pay">
            <p className="flex items-center gap-2 font-semibold"><Lock size={18} aria-hidden /> Secure payment by Razorpay</p>
            <p className="text-sm text-ink-soft">CrowdGrid never sees your card or UPI details.</p>

            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="How do you want to pay?">
              {[
                { id: 'UPI', label: 'UPI', sub: 'GPay, PhonePe, Paytm', icon: Smartphone },
                { id: 'CARD', label: 'Card, net banking or wallet', sub: 'Debit or credit card, any bank', icon: CreditCard },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={method === m.id}
                  onClick={() => setMethod(m.id)}
                  className={`flex min-h-16 items-center gap-3 rounded-xl border px-4 text-left ${
                    method === m.id ? 'border-terracotta bg-marigold-wash text-ink' : 'border-line bg-white text-ink-soft'
                  }`}
                >
                  <m.icon size={22} aria-hidden />
                  <span>
                    <span className="block font-semibold">{m.label}</span>
                    <span className="block text-sm">{m.sub}</span>
                  </span>
                </button>
              ))}
            </div>
            {testUpi && !qr && (
              <p className="rounded-xl bg-marigold-wash p-3 text-sm" data-testid="test-upi">
                Press <b>Pay</b> and a UPI QR code appears. Scan it with your phone camera and approve, or pay with GPay, PhonePe or Paytm on this device.
              </p>
            )}
            {method === 'UPI' && !testUpi && (
              <p className="rounded-xl bg-marigold-wash p-3 text-sm" data-testid="upi-how">
                {isPhone()
                  ? 'Tap GPay, PhonePe or Paytm in the next window. Your UPI app opens; approve the payment there with your UPI PIN, then come back here.'
                  : 'A QR code opens in the next window. Scan it with GPay, PhonePe, Paytm or any UPI app on your phone and approve with your UPI PIN.'}
              </p>
            )}

            <fieldset className="space-y-3 pt-2">
              <legend className="mb-2 font-semibold">Payer details</legend>
              <Field
                id="payer-name" label="Full name" autoComplete="name" autoCapitalize="words" maxLength={80}
                placeholder="As on your ID, e.g. Ramesh Patil" value={payer.name}
                onChange={(e) => setPayer({ ...payer, name: cleanText(e.target.value, 'personName') })}
                onBlur={touch('name')} error={errors.name} show={show('name')} hint="Letters and spaces only" required
              />
              <PhoneField
                id="payer-phone" countryCode={payer.countryCode} phone={payer.phone}
                onChange={({ countryCode, phone }) => setPayer({ ...payer, countryCode, phone })}
                touched={touched.phone} onBlur={touch('phone')} showErrors={tried}
                hint="For your UPI request and payment updates"
              />
              <Field
                id="payer-email" label="Email" type="email" inputMode="email" autoComplete="email" maxLength={120} optional
                placeholder="name@gmail.com" value={payer.email}
                onChange={(e) => setPayer({ ...payer, email: e.target.value.replace(/\s/g, '') })}
                onBlur={touch('email')} error={errors.email} show={show('email')} hint="Razorpay sends the receipt here"
              />
            </fieldset>

            {gw.testMode && (
              <p className="rounded-xl bg-mist p-3 text-sm text-ink-soft">
                <b>Test mode, no real money.</b> UPI is paid on this page (Test UPI above). For cards, Razorpay's window opens: use 4111 1111 1111 1111 with any future expiry and any CVV.
              </p>
            )}
            {gw.ready === false && <Notice tone="error">Online payments are not set up yet. Please try again later.</Notice>}
          </div>
        ) : (
        <>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
          {[
            { id: 'UPI', label: 'UPI', icon: Smartphone },
            { id: 'CARD', label: 'Debit / credit card', icon: CreditCard },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={method === m.id}
              onClick={() => setMethod(m.id)}
              className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border font-semibold ${
                method === m.id ? 'border-terracotta bg-marigold-wash text-ink' : 'border-line bg-white text-ink-soft'
              }`}
            >
              <m.icon size={20} aria-hidden /> {m.label}
            </button>
          ))}
        </div>

        {method === 'UPI' ? (
          <Field
            id="upi" label="UPI ID" type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100}
            placeholder="name@okaxis" value={upiId}
            onChange={(e) => setUpiId(e.target.value.replace(/[^a-zA-Z0-9.@_-]/g, ''))}
            onBlur={touch('upi')} error={errors.upi} show={show('upi')} hint="e.g. ramesh@okaxis, 98xxxxxx10@ybl" required
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-[1fr_7rem_6rem]">
            <Field
              id="cardno" label="Card number" inputMode="numeric" autoComplete="cc-number" maxLength={19}
              placeholder="4242 4242 4242 4242" value={card.number}
              onChange={(e) => setCard({ ...card, number: cardDigits(e.target.value) })}
              onBlur={touch('number')} error={errors.number} show={show('number')} hint="16 digits on the front" required
            />
            <Field
              id="exp" label="Expiry" inputMode="numeric" autoComplete="cc-exp" maxLength={5} placeholder="MM/YY" value={card.expiry}
              onChange={(e) => setCard({ ...card, expiry: expiryFmt(e.target.value) })}
              onBlur={touch('expiry')} error={errors.expiry} show={show('expiry')} hint="MM/YY" required
            />
            <Field
              id="cvv" label="CVV" type="password" inputMode="numeric" autoComplete="cc-csc" maxLength={3} value={card.cvv}
              onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              onBlur={touch('cvv')} error={errors.cvv} show={show('cvv')} hint="3 digits" required
            />
          </div>
        )}

        <p className="rounded-xl bg-mist p-3 text-sm text-ink-soft">
          <b>Demo mode, no real money.</b>{' '}
          {method === 'UPI' ? 'Any UPI ID like ramesh@okaxis is approved; fail@upi is declined.' : 'Card 4242 4242 4242 4242 is approved; 4000 0000 0000 0002 is declined. Any future expiry and any 3-digit CVV.'}
        </p>
        </>
        )}
        <Notice tone="error">{error}</Notice>
        {qr && !approving && (
          <TestUpiQr
            order={order}
            qr={qr}
            onPaid={onPaid}
            onRenew={makeQr}
            onApproveHere={(app) => { setUpiApp(app); setApproving(true); }}
            onCancel={() => setQr(null)}
          />
        )}
        {approving && (
          <div className="space-y-3 rounded-xl border-2 border-marigold p-4 text-center" role="dialog" aria-label="Approve the payment" data-testid="test-upi-approve">
            <p className="font-semibold">
              {({ GPAY: 'GPay', PHONEPE: 'PhonePe', PAYTM: 'Paytm' })[upiApp]} (test): pay {rupees(order.total)} to CrowdGrid?
            </p>
            <p className="text-sm text-ink-soft">In live mode your UPI app opens here and you approve with your UPI PIN.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => sendTestUpi('fail@upi')}>Decline</button>
              <button type="button" className="btn-primary" disabled={busy} onClick={() => sendTestUpi(TEST_HANDLES[upiApp])}>
                {busy ? 'Paying…' : 'Approve'}
              </button>
            </div>
          </div>
        )}
        <button type="submit" className={`btn-primary w-full text-lg ${approving || qr ? 'hidden' : ''}`} disabled={busy || approving || Boolean(qr) || !gw || gw.provider === 'UNKNOWN' || gw.ready === false}>
          <Lock size={18} aria-hidden />{' '}
          {busy ? (razorpay && !testUpi ? 'Waiting for payment…' : 'Processing payment…') : `Pay ${rupees(order.total)}`}
        </button>
        <button type="button" className="btn-ghost w-full" disabled={busy} onClick={onBack}>Back to cart</button>
      </div>
    </form>
  );
}

function Receipt({ order }) {
  const failed = order.items.filter((i) => i.status === 'FAILED');
  const prebooked = order.items.filter((i) => i.kind === 'PREBOOK' && i.status === 'ISSUED');
  return (
    <div className="space-y-5">
      <div className="panel space-y-2 p-6">
        <p className="flex items-center gap-2 text-2xl font-bold text-tulsi">
          <span className="cg-celebrate"><CheckCircle2 size={28} aria-hidden /></span> {order.total === 0 ? 'Booking confirmed' : 'Payment successful'}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
          <dt className="text-ink-soft">Amount</dt>
          <dd className="font-semibold">{rupees(order.total)}</dd>
          <dt className="text-ink-soft">Paid with</dt>
          <dd>{order.payment.method === 'FREE' ? 'Free, no payment needed' : `${PAID_WITH[order.payment.method] || order.payment.method} · ${order.payment.account}`}</dd>
          <dt className="text-ink-soft">Reference</dt>
          <dd className="font-mono">{order.payment.reference}</dd>
        </dl>
        {failed.length > 0 && (
          <Notice tone="error">
            {failed.map((i) => `${i.label}: ${i.error}`).join(' · ')}. {rupees(order.refunded)} has been refunded to the same account.
          </Notice>
        )}
        {prebooked.length > 0 && (
          <Notice tone="success">
            Pre-booked: {prebooked.map((i) => i.label.replace(/ \(pre-booking\)$/, '')).join(', ')}. Your seats are held. When booking opens, pay the rest from your passbook within 48 hours to get your entry pass.
          </Notice>
        )}
      </div>
      {order.passes.length > 0 && (
        <>
          <h2 className="text-xl font-bold">Your passes</h2>
          <ul className="space-y-4">
            {order.passes.map((p) => (
              <li key={p._id}><PassCard pass={p} /></li>
            ))}
          </ul>
        </>
      )}
      <Link to="/passbook" className="btn-ink">Open my passbook</Link>
    </div>
  );
}

export default function Checkout() {
  const celebrate = useCelebrate();
  const cart = useCart();
  const [order, setOrder] = useState(null);
  const [paid, setPaid] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const createOrder = async (lines = cart.items) => {
    setBusy(true);
    setError('');
    try {
      const items = lines.map(({ kind, refId, input, label }) => ({ kind, refId, input, label }));
      const { data } = await API.post('/orders', { items });
      if (data.total === 0) {
        // Nothing to pay (free items only): confirm straight away, no payment step
        const { data: done } = await API.post(`/orders/${data._id}/pay`, {});
        onPaid(done);
        return;
      }
      setOrder(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onPaid = (data) => {
    data.passes.forEach(cachePass);
    cart.clear();
    setPaid(data);
    const onlyPrebooked = data.passes.length === 0 && data.items.some((i) => i.kind === 'PREBOOK' && i.status === 'ISSUED');
    celebrate({
      title: data.total > 0 ? 'Payment successful' : 'Booking confirmed',
      line: onlyPrebooked ? 'Your seats are held. Pay the rest when booking opens.' : 'Your passes are in your passbook.',
    });
  };

  const step = paid ? 2 : order ? 1 : 0;

  return (
    <div className="shell max-w-2xl space-y-5 py-8">
      <div className="cg-pagehead">
        <PageTitle
          kicker="Attendee"
          tone="saffron"
          title={paid ? 'Booking complete' : order ? 'Payment' : 'Your cart'}
          lead={paid ? undefined : 'Pay once for everything in your cart. Your passes arrive right after payment.'}
        />
      </div>
      {/* Where the visitor is in the three-step flow */}
      <ol className="cg-progress" aria-label="Checkout steps">
        {['Cart', 'Payment', 'Passes'].map((label, i) => (
          <li key={label} data-state={i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <Notice tone="error">{error}</Notice>
      {paid ? <Receipt order={paid} /> : order ? <PayStep order={order} onPaid={onPaid} onBack={() => setOrder(null)} /> : <CartStep onContinue={createOrder} busy={busy} />}
    </div>
  );
}
