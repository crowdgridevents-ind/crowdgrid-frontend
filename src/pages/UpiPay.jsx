import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Lock, XCircle } from 'lucide-react';
import API, { errorMessage } from '../lib/api';
import { rupees } from '../lib/cart';
import Notice from '../components/Notice';

/**
 * Opened by scanning the test-mode UPI QR on the payment page. Works like the approval screen
 * of a UPI app: shows who is paid and how much, then Approve or Decline. No login needed; the
 * link itself is the permission and only works for one order for 10 minutes.
 */
export default function UpiPay() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');

  useEffect(() => {
    API.get(`/orders/upi-qr/${encodeURIComponent(token)}`)
      .then(({ data }) => {
        setInfo(data);
        if (data.status === 'PAID') setResult('PAID');
      })
      .catch((err) => setError(errorMessage(err)));
  }, [token]);

  const answer = async (decision) => {
    setBusy(decision);
    setError('');
    try {
      const { data } = await API.post(`/orders/upi-qr/${encodeURIComponent(token)}`, { decision });
      setResult(data.status);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="shell max-w-md space-y-5 py-10">
      <div className="panel space-y-5 p-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-ink-soft">UPI payment · test</p>
        {error && <Notice tone="error">{error}</Notice>}
        {!info && !error && <p className="text-ink-soft">Loading payment…</p>}
        {info && result === 'PAID' && (
          <div className="space-y-2">
            <CheckCircle2 className="mx-auto text-tulsi" size={56} aria-hidden />
            <p className="text-2xl font-bold">{rupees(info.amount)} paid</p>
            <p className="text-ink-soft">to {info.payee}. You can go back to the payment page; your passes are there.</p>
          </div>
        )}
        {info && result === 'DECLINED' && (
          <div className="space-y-2">
            <XCircle className="mx-auto text-kumkum" size={56} aria-hidden />
            <p className="text-2xl font-bold">Payment declined</p>
            <p className="text-ink-soft">Nothing was paid. Scan the QR code again to retry.</p>
          </div>
        )}
        {info && !result && (info.status === 'EXPIRED' || info.status === 'CANCELLED') && (
          <p className="font-semibold">This QR code has expired. Make a new one on the payment page.</p>
        )}
        {info && !result && info.status === 'PENDING' && (
          <>
            <div>
              <p className="text-ink-soft">Pay to</p>
              <p className="text-xl font-bold">{info.payee}</p>
              <p className="mt-3 text-4xl font-bold tabular-nums">{rupees(info.amount)}</p>
              <p className="mt-2 text-sm text-ink-soft">{info.items.join(', ')}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => answer('DECLINE')}>
                {busy === 'DECLINE' ? 'Declining…' : 'Decline'}
              </button>
              <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => answer('APPROVE')}>
                <Lock size={18} aria-hidden /> {busy === 'APPROVE' ? 'Paying…' : 'Approve'}
              </button>
            </div>
            <p className="text-xs text-ink-soft">Test mode: in a real UPI app you would enter your UPI PIN here. No real money moves.</p>
          </>
        )}
      </div>
    </div>
  );
}
