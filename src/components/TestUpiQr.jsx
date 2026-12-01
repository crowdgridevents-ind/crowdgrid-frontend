import { useEffect, useRef, useState } from 'react';
import API from '../lib/api';
import { rupees } from '../lib/cart';
import QrCode from './QrCode';

const APPS = [
  { id: 'GPAY', label: 'GPay' },
  { id: 'PHONEPE', label: 'PhonePe' },
  { id: 'PAYTM', label: 'Paytm' },
];

const left = (until) => Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000));
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Test-mode UPI QR (Razorpay test keys only). The QR links to /upi-pay/<token>, where the payer
 * approves or declines like in a UPI app. This page asks the server every 2 seconds whether the
 * order is paid, and hands the paid order to onPaid.
 */
export default function TestUpiQr({ order, qr, onPaid, onRenew, onApproveHere, onCancel }) {
  const [secs, setSecs] = useState(() => left(qr.expiresAt));
  const [declined, setDeclined] = useState('');
  const done = useRef(false);
  const paid = useRef(onPaid);
  paid.current = onPaid;
  const link = `${window.location.origin}/upi-pay/${qr.token}`;

  // Countdown
  useEffect(() => {
    setSecs(left(qr.expiresAt));
    const t = setInterval(() => setSecs(left(qr.expiresAt)), 1000);
    return () => clearInterval(t);
  }, [qr.expiresAt]);

  // Has the payer approved on their phone?
  useEffect(() => {
    done.current = false;
    setDeclined('');
    let alive = true;
    const expires = new Date(qr.expiresAt).getTime();
    const check = async () => {
      if (Date.now() > expires + 5000) return clearInterval(t); // expired: stop asking (a new QR restarts this)
      try {
        const { data } = await API.get(`/orders/${order._id}`);
        if (!alive || done.current) return;
        if (data.status === 'PAID') {
          done.current = true;
          paid.current(data);
        } else if (data.payment?.lastError) {
          setDeclined(data.payment.lastError);
        }
      } catch {
        /* a missed check is fine: the next one runs in 2 seconds */
      }
    };
    const t = setInterval(check, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [order._id, qr.token, qr.expiresAt]);

  const expired = secs === 0;

  return (
    <div className="space-y-4 rounded-xl border-2 border-marigold p-4 text-center" data-testid="upi-qr">
      <p className="text-lg font-bold">Scan to pay {rupees(order.total)}</p>
      {expired ? (
        <div className="space-y-3 py-6">
          <p className="font-semibold">This QR code has expired.</p>
          <button type="button" className="btn-primary" onClick={onRenew}>Make a new QR code</button>
        </div>
      ) : (
        <>
          <div className="mx-auto w-fit rounded-xl bg-white p-3 shadow-sm">
            <QrCode value={link} size={220} label={`UPI QR code to pay ${rupees(order.total)} to CrowdGrid`} />
          </div>
          <p className="text-sm text-ink-soft">
            Open your phone camera or any QR scanner and point it at the code, then approve the payment. This page updates by itself.
          </p>
          <p className="text-sm font-semibold tabular-nums" aria-live="polite">Expires in {mmss(secs)}</p>
        </>
      )}
      {declined && <p className="font-semibold text-kumkum" role="alert">{declined}. Scan again to retry, or choose another way.</p>}

      <div className="space-y-2 border-t border-line pt-3">
        <p className="text-sm font-semibold">Paying on this device?</p>
        <div className="grid grid-cols-3 gap-2">
          {APPS.map((a) => (
            <button key={a.id} type="button" className="min-h-12 rounded-xl border border-line bg-white font-semibold" onClick={() => onApproveHere(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
      <p className="rounded-xl bg-mist p-2 text-xs text-ink-soft">
        Test mode: this practice QR stands in for Razorpay's, which needs live keys. No real money moves.
      </p>
      <button type="button" className="btn-ghost w-full" onClick={onCancel}>Choose another way to pay</button>
    </div>
  );
}
