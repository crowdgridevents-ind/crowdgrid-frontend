import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, Mail, MessageCircle, RefreshCw, X } from 'lucide-react';
import { SITE } from '../lib/site';

const flag = `/yatra/${SITE.flagshipSlug}`;

/*
 * Common questions with answers ready, written from the Help page and the booking rules.
 * `to` adds a button to the right page under the answer.
 */
const FAQ = [
  { id: 'where', q: 'Where is my event?', a: 'Open the event from Events, or tap your pass in My Passbook. The venue, date and time are at the top with a map. On a yatra page, "Walk to ghat" shows the least crowded walking route and "Transport" lists the shuttle buses.', to: '/events', link: 'Go to Events' },
  { id: 'mine', q: 'Where can I see my bookings?', a: 'Everything you book is in My Passbook: stays, meal tokens, bus passes and event tickets, each with its own QR. It opens even without network.', to: '/passbook', link: 'Open My Passbook' },
  { id: 'pay', q: 'How do I pay?', a: 'At checkout you can pay by UPI (GPay, PhonePe or Paytm, by app or QR) or by card, through Razorpay. The full price is shown before you pay.', to: '/checkout', link: 'Go to my cart' },
  { id: 'paid', q: 'I paid but can’t see my pass', a: 'Open My Passbook and reload the page; a paid pass usually shows within a minute. Still missing? Tap "My question isn’t here" below and send us the time and amount of the payment. We’ll check it for you.', to: '/passbook', link: 'Open My Passbook' },
  { id: 'cancel', q: 'How do I cancel and get a refund?', a: 'Open My Passbook and tap "Cancel" on the booking, any time before it starts. Paid bookings: 100% back up to 48 hours before, 50% up to 24 hours before, no refund after that. The pop-up shows your exact refund before you confirm.', to: '/passbook', link: 'Open My Passbook' },
  { id: 'offline', q: 'No network at the venue?', a: 'Passes you have opened once stay saved on your phone, and the QR still shows offline. You can also tap "Download all passes (PDF)" in My Passbook and keep a printed copy.', to: '/passbook', link: 'Open My Passbook' },
  { id: 'people', q: 'How many people can I book for?', a: 'Up to 5 people per account: 5 beds per yatra, a meal token for 5, a bus pass for 5 and 5 tickets per event.' },
  { id: 'prebook', q: 'What is pre-booking?', a: 'For some events you can hold seats early by paying 25% now. Pay the rest within 48 hours of booking opening to get your pass. Cancel more than 45 days before the event and the 25% is refunded.' },
  { id: 'lost', q: 'I lost my phone', a: 'Log in from any phone with your mobile number and password: all your passes are in My Passbook. If you cannot log in, the help desk can reset your password after checking your ID.', to: '/login', link: 'Log in' },
  { id: 'missing', q: 'Someone from my group is missing', a: 'Call 112 now. Then open Emergency SOS on the yatra page and choose "Report a missing person" with a photo and what they are wearing. Volunteers and the control room see it at once. Also go to the nearest help booth.', to: `${flag}?tab=sos`, link: 'Open Emergency SOS' },
];

const botBubble = 'max-w-[88%] self-start rounded-2xl rounded-bl-md border border-line bg-paper px-3.5 py-2.5';
const meBubble = 'max-w-[85%] self-end rounded-2xl rounded-br-md bg-terracotta px-3.5 py-2.5 font-semibold text-white';

/**
 * Help button (bottom right, every page) and the help chat it opens: a box in the middle of
 * the screen with common questions as taps, ready answers, and WhatsApp / email for anything else.
 */
export default function HelpChat() {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState([]);
  const [contact, setContact] = useState(false);
  const scrollRef = useRef(null);
  const latestRef = useRef(null); // the newest question and answer, or the contact card
  const closeRef = useRef(null);
  const openerRef = useRef(null);

  const close = () => setOpen(false);

  // Esc closes; the page behind does not scroll while the box is open; focus returns to Help
  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const opener = openerRef.current;
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [open]);

  // A new answer (or the contact card) moves to the top of the box, above the remaining questions
  useEffect(() => {
    const box = scrollRef.current;
    const el = latestRef.current;
    if (box && el) box.scrollTo({ top: el.offsetTop - 12, behavior: 'smooth' });
  }, [asked, contact]);
  const latestId = contact ? 'contact' : asked[asked.length - 1];

  const thread = asked.map((id) => FAQ.find((f) => f.id === id));
  const left = FAQ.filter((f) => !asked.includes(f.id));
  const wa = `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent('Hi, I need help with CrowdGrid.')}`;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`fixed bottom-5 right-5 z-40 flex min-h-13 items-center gap-2 rounded-full bg-terracotta py-3 pl-4 pr-5 font-bold text-white shadow-lg shadow-black/25 hover:bg-terracotta-dark ${open ? 'invisible' : ''}`}
      >
        <MessageCircle size={22} aria-hidden /> Help
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" data-no-translate>
          <button type="button" aria-label="Close help" tabIndex={-1} className="absolute inset-0 cursor-default bg-black/45" onClick={close} />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-chat-title"
            className="cg-dialog relative flex h-[min(640px,calc(100dvh-2rem))] w-full max-w-[440px] flex-col overflow-hidden rounded-[20px] bg-paper text-ink shadow-2xl"
          >
            <header className="flex items-center gap-3 border-b border-line py-3 pl-4 pr-3">
              <span className="grid size-10 flex-none place-items-center rounded-full bg-terracotta text-white" aria-hidden>
                <MessageCircle size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="help-chat-title" className="text-[17px] font-bold leading-tight">CrowdGrid help</h2>
                <p className="text-sm text-ink-soft">Quick answers to common questions</p>
              </div>
              <button ref={closeRef} type="button" onClick={close} aria-label="Close help" className="grid size-11 place-items-center rounded-xl bg-mist hover:bg-sand">
                <X size={20} aria-hidden />
              </button>
            </header>

            <p className="flex items-center gap-2 bg-terracotta-wash px-4 py-2 text-sm">
              <CircleAlert size={16} className="flex-none text-kumkum" aria-hidden />
              <span>
                Emergency? Call <a className="font-bold text-kumkum" href="tel:112">112</a>, ambulance <a className="font-bold text-kumkum" href="tel:108">108</a>, child helpline <a className="font-bold text-kumkum" href="tel:1098">1098</a>
              </span>
            </p>

            <div ref={scrollRef} className="relative flex flex-1 flex-col gap-2.5 overflow-y-auto bg-mist p-4 text-[15px] leading-normal" aria-live="polite">
              <p className={botBubble}>Namaste! What do you need help with? Tap a question below.</p>

              {thread.map((f) => (
                <div key={f.id} ref={latestId === f.id ? latestRef : undefined} className="flex flex-col gap-2.5">
                  <p className={meBubble}>{f.q}</p>
                  <div className={`${botBubble} flex flex-col gap-2.5`}>
                    <p>{f.a}</p>
                    {f.to && (
                      <Link to={f.to} onClick={close} className="inline-flex min-h-10 items-center self-start rounded-lg bg-terracotta px-3.5 text-sm font-bold text-white hover:bg-terracotta-dark">
                        {f.link}
                      </Link>
                    )}
                  </div>
                </div>
              ))}

              {contact && (
                <div ref={latestRef} className="flex flex-col gap-2.5">
                  <p className={meBubble}>My question isn’t here</p>
                  <div className={`${botBubble} flex flex-col gap-2.5`}>
                    <p>No problem. Tell our team what happened (and your booking or payment time, if it’s about money). We reply within a day.</p>
                    <a href={wa} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2.5 rounded-xl bg-navy px-3.5 text-sm font-bold text-white">
                      <MessageCircle size={18} aria-hidden /> WhatsApp us · {SITE.phone}
                    </a>
                    <a href={`mailto:${SITE.email}`} className="flex min-h-11 items-center gap-2.5 rounded-xl border border-line px-3.5 text-sm font-bold text-ink hover:bg-mist">
                      <Mail size={18} aria-hidden /> {SITE.email}
                    </a>
                  </div>
                </div>
              )}

              {left.length > 0 && (
                <>
                  <p className="mt-1.5 text-sm font-semibold text-ink-soft">{asked.length ? 'Anything else?' : 'Common questions'}</p>
                  <div className="flex flex-wrap gap-2">
                    {left.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setContact(false);
                          setAsked((a) => [...a, f.id]);
                        }}
                        className="min-h-10 rounded-full border border-terracotta/40 bg-paper px-3.5 py-2 text-left text-sm font-semibold text-terracotta-dark hover:bg-terracotta-wash"
                      >
                        {f.q}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <footer className="flex gap-2 border-t border-line p-3">
              <button type="button" onClick={() => setContact(true)} className="min-h-12 flex-1 rounded-xl border-[1.5px] border-ink bg-paper font-bold text-ink hover:bg-mist">
                My question isn’t here
              </button>
              <button
                type="button"
                onClick={() => {
                  setAsked([]);
                  setContact(false);
                }}
                aria-label="Start again"
                className="grid min-h-12 w-12 place-items-center rounded-xl border border-line bg-mist hover:bg-sand"
              >
                <RefreshCw size={18} aria-hidden />
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
