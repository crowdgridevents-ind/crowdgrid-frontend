import PeopleStepper from '../components/PeopleStepper';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, CalendarDays, ExternalLink, MapPin, Phone, ShieldCheck, Ticket, Users } from 'lucide-react';
import API, { errorMessage } from '../lib/api';
import { canBook, useAuth } from '../lib/auth';
import { rupees, useCart } from '../lib/cart';
import { categoryLabel, fmtDate, fmtDateTime, fmtTime, googleMapsUrl } from '../lib/format';
import Notice, { Loading } from '../components/Notice';
import { cachePass } from '../lib/passCache';
import { addTicketToCart, placesLeft } from '../components/EventCards';
import { MAX_PER_ACCOUNT } from '../lib/limits';
import { PREBOOK_MAX, PAY_WINDOW_HOURS, addPrebookToCart, balanceDueAt, bookingOpensAt, inPrebooking, notYetOpen, prebookOpensAt, splitPrice, takesPrebooking } from '../lib/prebook';
import PageHero from '../components/PageHero';
import { DEFAULT_EVENTS } from '../data/defaultEvents';

/** Everything about one paid public event, with Register (cart) and the map. */
export default function EventDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const defaultMatch = DEFAULT_EVENTS.find((e) => e.slug === slug || e._id === slug) || null;
  const [event, setEvent] = useState(defaultMatch);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const [registering, setRegistering] = useState(false); // one free registration at a time
  const [freeMsg, setFreeMsg] = useState(null);
  const [people, setPeople] = useState(1);
  const [mine, setMine] = useState(null); // { held, left } tickets this account already has
  const [pre, setPre] = useState(null); // { held, left } tickets this account has pre-booked
  const [preAdded, setPreAdded] = useState(false);

  const loadMine = (id) =>
    API.get(`/events/${id}/my-tickets`).then(({ data }) => setMine(data)).catch(() => setMine(null));
  const loadPre = (id) =>
    API.get(`/events/${id}/my-prebooked`).then(({ data }) => setPre(data)).catch(() => setPre(null));

  const userId = user?._id;
  useEffect(() => {
    let alive = true;
    // a different event or account: never keep the previous one's counts on screen
    setEvent(defaultMatch);
    setError('');
    setMine(null);
    setPre(null);
    setAdded(false);
    setPreAdded(false);
    setFreeMsg(null);
    API.get(`/events/${slug}`)
      .then(({ data }) => {
        if (alive && data) {
          setEvent(data);
          setError('');
          if (userId && data.kind === 'PUBLIC') loadMine(data._id);
          if (userId && takesPrebooking(data)) loadPre(data._id);
        }
      })
      .catch((e) => {
        if (!alive) return;
        // a sample event the server no longer has is gone, so say so instead of offering it
        if (!defaultMatch || e?.response?.status === 404) {
          setEvent(null);
          setError(errorMessage(e));
        }
      });
    return () => { alive = false; };
  }, [slug, userId]);
  // sample data shows while the server wakes up; it cannot be booked
  const isSample = String(event?._id || '').startsWith('sample-');

  if (error && !event) return <div className="shell py-10"><Notice tone="error">{error}</Notice></div>;
  if (!event) return <Loading label="Loading event" />;
  if (event.kind !== 'PUBLIC') return <div className="shell py-10"><Notice>This event is not open to the public.</Notice></div>;

  const placesOpen = placesLeft(event);
  // the cart holds one line per event; adding again replaces it, so it does not reduce what is left
  const inCart = (cart.items || []).find((i) => i.key === `EVENT:${event._id}`)?.input?.people || 0;
  const accountLeft = mine ? mine.left : MAX_PER_ACCOUNT;
  const left = Math.min(placesOpen, accountLeft);
  const over = new Date(event.endDate) < new Date();
  const loc = event.location;
  const bbox = loc ? `${loc.lng - 0.006},${loc.lat - 0.004},${loc.lng + 0.006},${loc.lat + 0.004}` : null;

  const free = !(event.ticketPrice > 0);
  // 60 to 45 days before the event only pre-booking (25% now) is possible; before that, nothing yet
  const preOpen = !free && inPrebooking(event);
  const tooEarly = !free && notYetOpen(event);
  const preLeft = Math.min(placesOpen, pre ? pre.left : PREBOOK_MAX);
  const preInCart = (cart.items || []).find((i) => i.key === `PREBOOK:${event._id}`)?.input?.people || 0;
  const preCount = Math.min(people, Math.max(preLeft, 1));
  const preSplit = splitPrice(event.ticketPrice, preCount);
  const prebookNow = () => {
    if (!user) return navigate('/login', { state: { from: `/event/${slug}` } });
    addPrebookToCart(cart, event, Math.min(people, preLeft));
    setPreAdded(true);
  };

  const register = async () => {
    if (!user) return navigate('/login', { state: { from: `/event/${slug}` } });
    if (free) {
      if (registering) return;
      setRegistering(true);
      try {
        const { data } = await API.post(`/events/${event._id}/register`, { people: Math.min(people, left) });
        cachePass(data.pass);
        setFreeMsg({ tone: 'success', text: `${data.message} Your entry pass is in your passbook.` });
        setEvent((e) => ({ ...e, attendeesCount: data.attendeesCount }));
        setPeople(1);
        loadMine(event._id);
      } catch (e) {
        setFreeMsg({ tone: 'error', text: errorMessage(e) });
      } finally {
        setRegistering(false);
      }
      return;
    }
    addTicketToCart(cart, event, Math.min(people, left));
    setAdded(true);
  };

  return (
    <div className="pb-6">
      <PageHero
        kind="public"
        back={{ to: '/events?tab=public', label: 'All public events' }}
        label={event.category ? categoryLabel(event.category) : 'Public event'}
        title={event.title}
        lead={`Organised by ${event.organiserName || event.hostName || 'CrowdGrid'}`}
      />

      <div className="shell grid gap-6 py-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <section>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">About this event</h2>
            <p className="mt-3 max-w-prose whitespace-pre-line text-base sm:text-lg text-ink-soft leading-relaxed">{event.description}</p>
          </section>

          <section className="panel space-y-4 p-6 sm:p-7 shadow-xs" aria-label="Details">
            {event.organiserVerified && (
              <p className="flex items-start gap-3">
                <BadgeCheck size={22} className="mt-0.5 shrink-0 text-tulsi" aria-hidden />
                <span>
                  <b translate="no">{event.organiserName}</b>
                  <span className="block text-ink-soft">Verified organiser: CrowdGrid checked this organisation's registration.</span>
                </span>
              </p>
            )}
            <p className="flex items-start gap-3">
              <CalendarDays size={22} className="mt-0.5 shrink-0 text-blue" aria-hidden />
              <span>
                <b>{fmtDate(event.startDate, { weekday: 'long' })}</b>
                <span className="block text-ink-soft">{fmtTime(event.startDate)} to {fmtTime(event.endDate)} (IST)</span>
              </span>
            </p>
            <p className="flex items-start gap-3">
              <MapPin size={22} className="mt-0.5 shrink-0 text-blue" aria-hidden />
              <span>
                <b>{event.venue}</b>
                <span className="block text-ink-soft">{[event.address, (event.address || '').toLowerCase().includes((event.city || '').toLowerCase()) ? null : event.city, event.pincode].filter(Boolean).join(', ')}</span>
              </span>
            </p>
            {event.minAge > 0 && (
              <p className="flex items-start gap-3">
                <ShieldCheck size={22} className="mt-0.5 shrink-0 text-blue" aria-hidden /> Age {event.minAge}+ only
              </p>
            )}
            {event.contactPhone && (
              <p className="flex items-start gap-3">
                <Phone size={22} className="mt-0.5 shrink-0 text-blue" aria-hidden />
                <a className="font-semibold underline" href={`tel:+91${event.contactPhone}`}>+91 {event.contactPhone}</a>
              </p>
            )}
          </section>

          <section className="panel overflow-hidden" aria-label="Map">
            {bbox ? (
              <iframe
                title={`Map of ${event.venue}`}
                className="h-64 w-full border-0"
                loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${loc.lat},${loc.lng}`}
              />
            ) : (
              <div className="flex h-32 items-center justify-center bg-mist text-ink-soft">No map pin for this venue</div>
            )}
            <a className="flex items-center justify-center gap-2 p-3 font-semibold underline" href={googleMapsUrl(loc, `${event.venue}, ${event.city}`)} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden /> Open in Google Maps
            </a>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="panel space-y-5 border-t-[6px] border-t-marigold p-6 sm:p-8 shadow-md">
            {free ? (
              <p className="font-display text-3xl sm:text-4xl font-bold text-tulsi">Free entry</p>
            ) : (
              <p className="font-display text-3xl sm:text-4xl font-bold text-ink">{rupees(event.ticketPrice)}<span className="font-sans text-base font-normal text-ink-soft"> per person</span></p>
            )}
            {freeMsg && <Notice tone={freeMsg.tone}>{freeMsg.text}</Notice>}
            <p className="flex items-center gap-2 text-ink-soft">
              <Users size={18} aria-hidden />
              <span>
                {event.attendeesCount > 0 && <><b className="text-ink">{event.attendeesCount.toLocaleString('en-IN')} registered</b> · </>}
                {over ? 'This event is over' : placesOpen === 0 ? 'Sold out' : `${placesOpen} of ${event.capacity} places left`}
              </span>
            </p>
            {added && (
              <Notice tone="success">
                {people > 1 ? `${people} tickets added.` : 'Ticket added.'} <Link to="/checkout" className="font-bold underline">Go to checkout</Link>
              </Notice>
            )}
            {canBook(user) && (mine?.held > 0 || inCart > 0) && (
              <p className="rounded-xl bg-tulsi-wash p-3 text-sm" data-testid="my-tickets">
                {mine?.held > 0 ? (
                  <>
                    You have booked <b>{mine.held}</b> {mine.held === 1 ? 'ticket' : 'tickets'} for this event.{' '}
                    {accountLeft > 0 ? `You can book ${accountLeft} more.` : `That is the most one account can book (${MAX_PER_ACCOUNT}).`}
                  </>
                ) : null}
                {inCart > 0 && (
                  <>
                    {mine?.held > 0 ? ' ' : ''}<b>{inCart}</b> {inCart === 1 ? 'ticket is' : 'tickets are'} in your cart. Change the number below and add again to update it.
                  </>
                )}
              </p>
            )}
            {pre?.held > 0 && (
              <p className="rounded-xl bg-marigold-wash/60 p-3 text-sm" data-testid="my-prebooked">
                You have pre-booked <b>{pre.held}</b> {pre.held === 1 ? 'ticket' : 'tickets'} for this event.{' '}
                {preOpen
                  ? `Pay the rest in your passbook when booking opens on ${fmtDateTime(bookingOpensAt(event))}. You can cancel there too.`
                  : <>Pay the rest by <b>{fmtDateTime(balanceDueAt(event))}</b> in <Link to="/passbook" className="font-bold underline">your passbook</Link> to get your entry pass.</>}
              </p>
            )}
            {tooEarly ? (
              <section className="rounded-xl border border-line bg-mist p-4 text-sm" aria-label="Pre-booking" data-testid="prebook-soon">
                <p className="font-bold text-base">Pre-booking opens on {fmtDateTime(prebookOpensAt(event))}</p>
                <p className="mt-1 text-ink-soft">
                  That is 60 days before the event. You will be able to hold seats by paying 25%, and tickets go on sale on {fmtDateTime(bookingOpensAt(event))}.
                </p>
              </section>
            ) : preOpen ? (
              <section className="space-y-4" aria-label="Pre-booking" data-testid="prebook-box">
                <div className="rounded-xl border border-marigold/40 bg-marigold-wash/60 p-4 text-sm">
                  <p className="font-bold text-base">Pre-booking is open</p>
                  <p className="mt-1">Pre-book now by paying <b>25%</b>; your seats are held. Tickets go on sale on <b>{fmtDateTime(bookingOpensAt(event))}</b>.</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
                    <li>Cancel before {fmtDateTime(bookingOpensAt(event))} and the 25% is refunded in full.</li>
                    <li>From then on, 45 days before the event, the 25% is not refunded if you cancel.</li>
                    <li>Pay the other 75% within {PAY_WINDOW_HOURS} hours of tickets going on sale to get your entry pass, or the seats are released.</li>
                  </ul>
                </div>
                {preAdded && (
                  <Notice tone="success">
                    Pre-booking added. <Link to="/checkout" className="font-bold underline">Go to checkout</Link>
                  </Notice>
                )}
                {preInCart > 0 && !preAdded && (
                  <p className="rounded-xl bg-tulsi-wash p-3 text-sm"><b>{preInCart}</b> pre-booked {preInCart === 1 ? 'ticket is' : 'tickets are'} in your cart. Change the number below and add again to update it.</p>
                )}
                {canBook(user) ? (
                  <>
                    {!over && preLeft > 0 && (
                      <PeopleStepper id="ev-prebook" label="Tickets to pre-book" value={preCount} max={preLeft} onChange={setPeople} hint={`Up to ${PREBOOK_MAX} pre-booked tickets per account.`} />
                    )}
                    <button type="button" className="btn-primary w-full text-lg" disabled={isSample || over || preLeft === 0} onClick={prebookNow}>
                      <Ticket size={20} aria-hidden /> Pre-book · {rupees(preSplit.deposit)} now
                    </button>
                    <p className="text-sm text-ink-soft">
                      {preLeft === 0 && pre?.left === 0
                        ? `You have pre-booked the most one account can (${PREBOOK_MAX}).`
                        : `${rupees(preSplit.total)} in total: ${rupees(preSplit.deposit)} now, ${rupees(preSplit.balance)} when booking opens.`}
                    </p>
                  </>
                ) : (
                  <p className="rounded-xl bg-mist p-3 text-sm text-ink-soft">You are signed in as staff. Pre-booking is for pilgrims and visitors.</p>
                )}
              </section>
            ) : canBook(user) ? (
              <>
                {!over && left > 0 && (
                  <PeopleStepper id="ev-people" label="Tickets" value={Math.min(people, left)} max={left} onChange={setPeople} hint={`Up to ${MAX_PER_ACCOUNT} tickets per account. You can book them together or in more than one go.`} />
                )}
                <button type="button" className="btn-primary w-full text-lg" disabled={isSample || over || left === 0 || registering} onClick={register}>
                  <Ticket size={20} aria-hidden /> Register · {free ? 'Free' : rupees(event.ticketPrice * Math.min(people, Math.max(left, 1)))}
                </button>
              </>
            ) : (
              <p className="rounded-xl bg-mist p-3 text-sm text-ink-soft">You are signed in as staff. Registration is for pilgrims and visitors.</p>
            )}
            {!preOpen && !tooEarly && <p className="text-sm text-ink-soft">{free ? 'Confirmed instantly, no payment needed.' : 'Pay by UPI or card at checkout.'} Your entry pass QR appears in your passbook.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
