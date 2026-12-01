import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API, { errorMessage } from '../lib/api';
import { rupees, useCart } from '../lib/cart';
import { addBalanceToCart } from '../lib/prebook';
import { useConfirm } from '../lib/confirm';

const PREBOOK_STATUS = { HELD: 'Pre-booked', CONFIRMED: 'Confirmed', LAPSED: 'Lapsed', CANCELLED: 'Cancelled' };
import { loadPasses, savePasses } from '../lib/passCache';
import { fmtDateTime } from '../lib/format';
import Notice, { Loading } from '../components/Notice';
import PassCard, { PASS_META, PASS_STATE, TONE, detailRows } from '../components/PassCard';
import { Download } from 'lucide-react';
import { downloadPassbookPdf } from '../lib/passbookPdf';
import { qrLink } from '../lib/qrLink';
import MyQrCard from '../components/MyQrCard';
import CancelPassDialog from '../components/CancelPassDialog';
import { useAuth } from '../lib/auth';
import PageTitle from '../components/PageTitle';
import { useCelebrate } from '../components/SuccessSplash';

/**
 * My Yatra Passbook (FR-11). Loads passes from the API and caches them; with no
 * network it falls back to the cached copy so QR codes still show at the ghat.
 */
export default function Passbook() {
  const cached = useMemo(() => loadPasses(), []);
  const [passes, setPasses] = useState(cached?.passes || null);
  const [offlineSince, setOfflineSince] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [showPast, setShowPast] = useState(false);
  const [now] = useState(() => Date.now());
  const [showEach, setShowEach] = useState(false);
  const { user } = useAuth();
  const [cancelling, setCancelling] = useState(null); // pass shown in the cancel pop-up
  const [done, setDone] = useState('');
  const [prebookings, setPrebookings] = useState([]);
  const celebrate = useCelebrate();
  const cart = useCart();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [preError, setPreError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Pre-booked event tickets (25% paid); needs the network, so it simply stays hidden offline
  const loadPrebookings = () =>
    API.get('/events/prebookings/mine').then(({ data }) => setPrebookings(Array.isArray(data) ? data : [])).catch(() => {});
  useEffect(() => {
    loadPrebookings();
  }, []);
  // More than 45 days before the event the 25% comes back; after that it is kept
  const cancelPrebooking = async (p) => {
    const ok = await confirm({
      title: 'Cancel this pre-booking?',
      message: p.refundIfCancelled > 0
        ? `Your ${rupees(p.refundIfCancelled)} deposit will be refunded in full, and the seats are released.`
        : 'The event is 45 days away or less, so the 25% deposit is not refunded. The seats are released.',
      confirmLabel: 'Cancel pre-booking',
      cancelLabel: 'Keep it',
      tone: 'danger',
    });
    if (!ok) return;
    setPreError('');
    try {
      const { data } = await API.post(`/events/prebookings/${p._id}/cancel`);
      setDone(data.message);
      loadPrebookings();
    } catch (e) {
      setPreError(errorMessage(e));
    }
  };
  const payRest = (p) => {
    addBalanceToCart(cart, p);
    navigate('/checkout');
  };

  const load = () =>
    API.get('/passes/mine')
      .then(({ data }) => {
        setPasses(data);
        savePasses(data);
        setOfflineSince(null);
      })
      .catch((e) => {
        if (cached) setOfflineSince(cached.savedAt);
        else setError(errorMessage(e));
      });
  useEffect(() => {
    load();
  }, [cached]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="shell py-10"><Notice tone="error">{error}</Notice></div>;
  if (!passes) return <Loading label="Opening your passbook" />;

  // Recompute state on the device too, so an offline pass shows "Expired" correctly
  const withState = passes.map((p) => {
    if (p.status !== 'ACTIVE') return p;
    if (new Date(p.validUntil).getTime() < now) return { ...p, state: 'EXPIRED' };
    if (new Date(p.validFrom).getTime() > now) return { ...p, state: 'UPCOMING' };
    return { ...p, state: 'ACTIVE' };
  });
  const usable = withState.filter((p) => p.state === 'ACTIVE' || p.state === 'UPCOMING');
  const past = withState.filter((p) => !(p.state === 'ACTIVE' || p.state === 'UPCOMING'));
  const types = [...new Set(usable.map((p) => p.type))];
  const shown = usable.filter((p) => filter === 'ALL' || p.type === filter);
  const printable = usable.filter((p) => p.qr);

  // Every scannable pass (active and upcoming) in one PDF: QR on the left, details on the right
  const downloadPdf = () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      const name = user?.name || 'Pilgrim';
      const cards = printable.map((p) => ({
        label: (PASS_META[p.type] || PASS_META.PUBLIC).label,
        status: (PASS_STATE[p.state] || PASS_STATE.ACTIVE).text,
        statusTone: p.state === 'UPCOMING' ? '#b45309' : '#138a43',
        title: p.title,
        subtitle: p.subtitle,
        tone: TONE[p.type] || TONE.PUBLIC,
        qr: qrLink(p.qr),
        rows: [...detailRows(p), ['Valid', `${fmtDateTime(p.validFrom)} to ${fmtDateTime(p.validUntil)}`]],
      }));
      const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const safeName = name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'Pilgrim';
      downloadPassbookPdf({ cards, name }, `CrowdGrid-Passbook-${safeName}-${date}.pdf`);
    } catch {
      setPdfError('Could not make the PDF. Please try again.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="shell space-y-6 py-6">
      <div className="cg-pagehead">
        <PageTitle kicker="Attendee" tone="saffron" title="My passbook" lead="Every pass in one place. Opens without network." />
      </div>
      {user && <MyQrCard name={user.name} photoUrl={user.photoUrl} activeCount={withState.filter((p) => p.state === 'ACTIVE').length} />}
      {printable.length > 0 && (
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end" data-testid="passbook-pdf">
          <p className="text-sm text-ink-soft sm:mr-auto">Keep a printed or saved copy of every pass QR, in case your phone dies.</p>
          <button type="button" className="btn-primary min-h-11 gap-2" onClick={downloadPdf} disabled={pdfBusy}>
            <Download size={18} aria-hidden />
            {pdfBusy ? 'Preparing PDF…' : `Download all passes (PDF, ${printable.length})`}
          </button>
        </div>
      )}
      {pdfError && <Notice tone="error">{pdfError}</Notice>}
      {done && <Notice tone="success">{done}</Notice>}
      {offlineSince && <Notice>Showing passes saved on {fmtDateTime(offlineSince)}. You're offline, but these QR codes still work at the gate.</Notice>}

      {prebookings.length > 0 && (
        <section aria-labelledby="prebook-head" data-testid="prebookings">
          <h2 id="prebook-head" className="text-xl font-bold">Pre-bookings</h2>
          <p className="text-sm text-ink-soft">25% paid. Pay the rest within 48 hours of booking opening to get your entry pass. Cancel more than 45 days before the event and the 25% is refunded.</p>
          {preError && <div className="mt-3"><Notice tone="error">{preError}</Notice></div>}
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {prebookings.map((p) => (
              <li key={p._id} className="panel space-y-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-bold">{p.event?.slug ? <Link to={`/event/${p.event.slug}`} className="underline">{p.event.title}</Link> : p.event?.title || 'Event'}</p>
                  <span className={p.status === 'CONFIRMED' ? 'pill-ok' : p.status === 'LAPSED' || p.status === 'CANCELLED' ? 'pill-out' : 'pill-low'}>{PREBOOK_STATUS[p.status]}</span>
                </div>
                <p className="text-sm text-ink-soft">
                  {p.people} {p.people === 1 ? 'ticket' : 'tickets'} · {rupees(p.deposit)} paid of {rupees(p.total)}
                  {p.event?.startDate && <> · event on {fmtDateTime(p.event.startDate)}</>}
                </p>
                {p.status === 'HELD' && p.canPayBalance && (
                  <>
                    <p className="text-sm">Pay by <b>{fmtDateTime(p.balanceDueAt)}</b> or the seats are released.</p>
                    <button type="button" className="btn-primary w-full" onClick={() => payRest(p)}>Pay the rest · {rupees(p.balance)}</button>
                  </>
                )}
                {p.status === 'HELD' && !p.canPayBalance && p.waitingReason && <p className="text-sm text-ink-soft">{p.waitingReason}.</p>}
                {p.status === 'CONFIRMED' && <p className="text-sm text-ink-soft">Paid in full. Your entry pass is below.</p>}
                {p.status === 'HELD' && p.canCancel && (
                  <>
                    <p className="text-sm text-ink-soft">
                      {p.refundIfCancelled > 0
                        ? <>Cancel before <b>{fmtDateTime(p.refundableUntil)}</b> for a full refund of {rupees(p.refundIfCancelled)}.</>
                        : 'Cancelling now keeps the 25%: the event is 45 days away or less.'}
                    </p>
                    <button type="button" className="btn-ghost min-h-11 w-full" onClick={() => cancelPrebooking(p)}>Cancel pre-booking</button>
                  </>
                )}
                {p.status === 'LAPSED' && <p className="text-sm text-ink-soft">The rest was not paid in time, so the seats were released. The 25% is not refunded.</p>}
                {p.status === 'CANCELLED' && (
                  <p className="text-sm text-ink-soft">
                    {p.refunded > 0 ? `Cancelled. ${rupees(p.refunded)} refunded.` : 'Cancelled within 45 days of the event. The 25% was not refunded.'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {usable.length === 0 ? (
        <div className="rounded-2xl border-[1.5px] border-dashed border-edge p-8 text-center sm:p-12">
          <h2 className="text-xl font-bold">No active passes yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-ink-soft">Book a ticket, a bed, a meal token or a shuttle seat, and the pass appears here.</p>
          <Link to="/events" className="btn-primary mt-5">Find an event</Link>
        </div>
      ) : (
        <>
          {types.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter passes">
              <button type="button" aria-pressed={filter === 'ALL'} className={`pill min-h-11 px-4 transition-colors ${filter === 'ALL' ? 'bg-blue text-white' : 'bg-sand text-ink-soft hover:text-ink'}`} onClick={() => setFilter('ALL')}>
                All ({usable.length})
              </button>
              {types.map((t) => (
                <button key={t} type="button" aria-pressed={filter === t} className={`pill min-h-11 px-4 transition-colors ${filter === t ? 'bg-blue text-white' : 'bg-sand text-ink-soft hover:text-ink'}`} onClick={() => setFilter(t)}>
                  {PASS_META[t]?.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Your passes</h2>
            <button type="button" className="btn-ghost min-h-11 text-sm" aria-pressed={showEach} onClick={() => setShowEach(!showEach)}>
              {showEach ? 'Hide individual QR codes' : 'Show individual QR codes (backup)'}
            </button>
          </div>
          <ul className="grid gap-5 md:grid-cols-2">
            {shown.map((p) => <li key={p._id}><PassCard pass={p} expanded={showEach} onCancel={offlineSince ? undefined : setCancelling} /></li>)}
          </ul>
        </>
      )}

      {past.length > 0 && (
        <section>
          <button type="button" className="btn-ghost" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
            {showPast ? 'Hide' : 'Show'} used, expired and cancelled passes ({past.length})
          </button>
          {showPast && (
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {past.map((p) => <li key={p._id}><PassCard pass={p} expanded={false} /></li>)}
            </ul>
          )}
        </section>
      )}

      {cancelling && (
        <CancelPassDialog
          pass={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(res) => {
            setCancelling(null);
            setDone(res.message);
            celebrate({ tone: 'cancel', title: 'Booking cancelled', line: 'The pass no longer works at the gate.' });
            setShowPast(true);
            load();
          }}
        />
      )}
    </div>
  );
}
