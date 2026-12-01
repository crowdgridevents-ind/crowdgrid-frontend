import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  BedDouble,
  BusFront,
  CalendarDays,
  Compass,
  Gauge,
  HandHeart,
  KeyRound,
  QrCode,
  Siren,
  Smartphone,
  UtensilsCrossed,
  WifiOff,
} from 'lucide-react';
import { canBook, homeFor, ROLE_LABELS, useAuth } from '../lib/auth';
import API, { errorMessage } from '../lib/api';
import { useT } from '../lib/i18n';
import { fmtDate } from '../lib/format';
import { InvitationCodeBox, PublicEventList } from '../components/EventCards';
import { DEFAULT_EVENTS } from '../data/defaultEvents';
import { focusPosition, LANDING_MEDIA, srcSetOf } from '../data/landingMedia';
import { openTour } from '../components/GuidedTour';
import BigDays from '../components/BigDays';
import YatraRing from '../components/heritage/YatraRing';

/*
 * Red for pilgrimages, greys for public and company events (dots and edges only); `deep` carries
 * white text, so labels and buttons pass WCAG AA contrast.
 */
const KINDS = [
  { id: 'pilgrimage', tab: 'yatras', color: '#CF2A44', deep: '#CF2A44' },
  { id: 'public', tab: 'public', color: '#5B5E66', deep: '#24252B' },
  { id: 'corporate', tab: 'corporate', color: '#8A8D96', deep: '#5B5E66' },
];
const KIND_BY_TAB = Object.fromEntries(KINDS.map((k) => [k.tab, k]));
const BENTO = [
  { id: 'pilgrimage', tab: 'yatras', dot: '#FF6B7F', size: 'lg' },
  { id: 'public', tab: 'public', dot: '#FFFFFF', size: 'sm' },
  { id: 'corporate', tab: 'corporate', dot: '#C9CBD1', size: 'sm' },
];

/* One gathering card: the photo fills the whole box, the name sits on the photo. */
function BentoCard({ id, tab, dot, size, index }) {
  const t = useT();
  const m = LANDING_MEDIA[id];
  return (
    <Link to={`/events?tab=${tab}`} className={`cg-bento-card cg-bento-${size} cg-rise cg-rise-${index + 1}`}>
      <img
        src={m.src}
        srcSet={srcSetOf(m)}
        sizes={size === 'lg' ? '(min-width: 1024px) 62vw, 100vw' : '(min-width: 1024px) 36vw, 50vw'}
        alt=""
        decoding="async"
        loading={index === 0 ? 'eager' : 'lazy'}
        fetchPriority={index === 0 ? 'high' : 'auto'}
        style={{ objectPosition: focusPosition(m) }}
      />
      <span className="cg-bento-text">
        <span className="cg-bento-title">{t(`kind.${id}`)}</span>
        <span className="cg-bento-line"><span className="cg-dot shrink-0" style={{ background: dot }} />{t(`kind.${id}.line`)}</span>
      </span>
    </Link>
  );
}

/*
 * Home hero, bento layout: the headline, then one large pilgrimage card on the left and two
 * equal cards (public, corporate) stacked on the right. From 1024px the whole hero is exactly
 * one screen tall, so all three cards show without scrolling.
 */
function Hero() {
  const t = useT();
  return (
    <section className="cg-shell cg-bento">
      <h1 className="cg-bento-h1 cg-rise font-bold tracking-tight">{t('home.title1')} {t('home.title2')}</h1>
      <nav aria-label={t('home.chooseKind')} className="cg-bento-grid">
        {BENTO.map((card, i) => <BentoCard key={card.id} {...card} index={i} />)}
      </nav>
    </section>
  );
}

/* What CrowdGrid is, and the two ways in: right after the hero, one scroll down. */
function Intro({ onInvite }) {
  const t = useT();
  return (
    <section className="cg-shell cg-home-intro">
      <p className="max-w-2xl text-lg text-ink-soft leading-relaxed">{t('home.lead')}</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/events" className="cg-btn cg-btn-saffron">
          {t('home.find')} <ArrowRight size={18} aria-hidden />
        </Link>
        <button type="button" className="cg-btn cg-btn-line" onClick={onInvite}>
          <KeyRound size={18} aria-hidden /> {t('home.haveCode')}
        </button>
      </div>
    </section>
  );
}

/** The soonest thing of each kind, straight from the event list. */
function NextUp({ yatras, onInvite }) {
  const t = useT();
  // Read the clock once when the strip appears, so every render compares against the same time
  const [now] = useState(() => Date.now());
  const soonest = (list) =>
    [...list]
      .filter((e) => new Date(e.endDate || e.startDate).getTime() >= now)
      .sort((a, b) => new Date(a.startDate) - new Date(b.startDate))[0];
  const yatra = soonest(yatras);
  const when = (e) =>
    new Date(e.startDate).getTime() <= now ? t('next.on') : fmtDate(e.startDate, { weekday: 'short', month: 'short', day: 'numeric' });

  const item = 'flex min-h-24 min-w-0 items-center gap-4 px-5 py-5 sm:px-7';
  return (
    <section aria-labelledby="next-title" className="cg-shell pt-6 pb-10 sm:pb-12">
      <div className="grid overflow-hidden rounded-3xl bg-white ring-1 ring-line md:grid-cols-[auto_1fr_1fr]">
        <h2 id="next-title" className="flex items-center gap-2.5 whitespace-nowrap bg-sand px-6 py-4 text-lg font-bold text-ink sm:px-8">
          <CalendarDays size={22} aria-hidden /> {t('next.title')}
        </h2>
        {[['pilgrimage', yatra, (e) => `/yatra/${e.slug}`]].map(([id, e, href]) => {
          const k = KINDS.find((x) => x.id === id);
          const body = (
            <>
              <span className="cg-dot cg-dot-lg shrink-0" style={{ background: k.color }} />
              <span className="min-w-0">
                <span className="block truncate font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">{e ? e.title : t(`kind.${id}`)}</span>
                <span className="block text-ink-soft">{e ? when(e) : t('next.soon')}</span>
              </span>
            </>
          );
          return e
            ? <Link key={id} to={href(e)} className={`${item} border-t border-line hover:bg-mist md:border-t-0 md:border-l`}>{body}</Link>
            : <div key={id} className={`${item} border-t border-line md:border-t-0 md:border-l`}>{body}</div>;
        })}
        <button type="button" onClick={onInvite} className={`${item} border-t border-line text-left hover:bg-mist md:border-t-0 md:border-l`}>
          <span className="cg-dot cg-dot-lg shrink-0" style={{ background: '#8A8D96' }} />
          <span className="min-w-0">
            <span className="block truncate font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">{t('kind.corporate')}</span>
            <span className="block truncate text-ink-soft">{t('next.inviteOnly')}. {t('next.enterCode')}</span>
          </span>
        </button>
      </div>
    </section>
  );
}

const SERVICES = [
  { id: 'passes', icon: QrCode, kinds: [0, 1, 2] },
  { id: 'stays', icon: BedDouble, kinds: [0] },
  { id: 'meals', icon: UtensilsCrossed, kinds: [0, 2] },
  { id: 'transport', icon: BusFront, kinds: [0, 1] },
  { id: 'badges', icon: BadgeCheck, kinds: [2] },
  { id: 'volunteers', icon: HandHeart, kinds: [0, 1] },
  { id: 'crowd', icon: Gauge, kinds: [0, 1, 2] },
  { id: 'sos', icon: Siren, kinds: [0, 1, 2], sos: true },
];

// Phones show the first four services until the visitor asks for the rest
const SERVICES_ON_PHONE = 4;

function Services() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="services-title" className="border-y border-line bg-white/85">
      <div className="cg-shell cg-section">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <h2 id="services-title" className="cg-h2">{t('svc.title')}</h2>
        </div>
        <ul className="flex flex-wrap gap-4 text-sm font-semibold text-ink-soft" aria-label={t('svc.key')}>
          {KINDS.map((k) => (
            <li key={k.id} className="flex items-center gap-2"><span className="cg-dot" style={{ background: k.color }} /> {t(`kind.${k.id}`)}</li>
          ))}
        </ul>
      </div>

      <ul id="services-list" className="cg-rows mt-8 grid gap-x-12 md:grid-cols-2">
        {SERVICES.map((s, i) => (
          <li key={s.id} className={`gap-4 py-5 ${!open && i >= SERVICES_ON_PHONE ? 'hidden md:flex' : 'flex'}`}>
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${s.sos ? 'bg-kumkum-wash text-kumkum' : 'bg-sand text-ink'}`}>
              <s.icon size={22} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold">{t(`svc.${s.id}`)}</h3>
                <span className="flex gap-1.5" role="img" aria-label={t('svc.for', { list: s.kinds.map((i) => t(`kind.${KINDS[i].id}`)).join(', ') })}>
                  {s.kinds.map((i) => <span key={i} className="cg-dot" style={{ background: KINDS[i].color }} />)}
                </span>
              </div>
              <p className="mt-0.5 text-ink-soft">{t(`svc.${s.id}.text`)}</p>
            </div>
          </li>
        ))}
      </ul>
      {/* Wrapper carries md:hidden; .cg-btn sets its own display, which would win over a utility */}
      <div className="mt-2 md:hidden">
        <button
          type="button"
          className="cg-btn cg-btn-line w-full"
          aria-expanded={open}
          aria-controls="services-list"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? t('svc.less') : t('svc.more', { n: SERVICES.length })}
        </button>
      </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const t = useT();
  return (
    <section aria-labelledby="how-title" className="border-y border-line bg-white">
      <div className="cg-shell py-8 sm:py-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="cg-kicker text-terracotta-dark">{t('how.kicker')}</p>
            <h2 id="how-title" className="cg-h2 cg-h2-sm">{t('how.title')}</h2>
          </div>
          <button type="button" className="cg-btn cg-btn-line self-start md:self-auto" onClick={openTour}>
            <Compass size={18} aria-hidden /> {t('how.tour')}
          </button>
        </div>
        <ol className="cg-steps relative mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <span className="absolute top-5 right-8 left-8 hidden h-0.5 bg-marigold/35 lg:block" aria-hidden />
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>
              <h3 className="mt-3 font-bold">{t(`how.${n}`)}</h3>
              <p className="mt-0.5 text-[0.95rem] text-ink-soft">{t(`how.${n}.text`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const EVENT_TABS = ['public', 'yatras', 'corporate'];

function Upcoming({ yatras, publicEvents, tab, setTab, sectionRef }) {
  const t = useT();
  const kindName = (tb) => t(`kind.${KIND_BY_TAB[tb].id}`);
  // Left / right arrows move between the three tabs, matching the role tabs further down
  const onKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = EVENT_TABS[(EVENT_TABS.indexOf(tab) + step + EVENT_TABS.length) % EVENT_TABS.length];
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`ev-tab-${next}`)?.focus());
  };
  return (
    <section ref={sectionRef} aria-labelledby="upcoming-title" className="cg-shell cg-section scroll-mt-20">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <h2 id="upcoming-title" className="cg-h2">{t('up.title')}</h2>
        </div>
        <Link to={`/events?tab=${tab}`} className="inline-flex min-h-11 items-center font-bold text-blue underline-offset-4 hover:underline">
          {t('up.seeAll')}: {kindName(tab)}
        </Link>
      </div>

      <div role="tablist" aria-label={t('up.type')} className="no-scrollbar mt-6 flex gap-2 overflow-x-auto" onKeyDown={onKey}>
        {EVENT_TABS.map((tb) => {
          const k = KIND_BY_TAB[tb];
          const on = tab === tb;
          return (
            <button
              key={tb}
              type="button"
              role="tab"
              id={`ev-tab-${tb}`}
              aria-selected={on}
              aria-controls="ev-panel"
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(tb)}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-semibold transition-colors"
              style={on ? { background: k.deep, color: '#fff' } : { background: 'var(--color-paper)', color: 'var(--color-ink)', boxShadow: 'inset 0 0 0 1.5px var(--color-line)' }}
            >
              {!on && <span className="cg-dot" style={{ background: k.color }} />}
              {kindName(tb)}
            </button>
          );
        })}
      </div>

      <div id="ev-panel" role="tabpanel" aria-labelledby={`ev-tab-${tab}`} className="mt-6">
        {tab === 'public' && <PublicEventList events={publicEvents.slice(0, 6)} emptyMessage={t('up.noPublic')} from="/" large />}
        {tab === 'yatras' && (
          yatras.length > 0
            ? <YatraRing yatras={yatras.slice(0, 6)} showHeading={false} />
            : <p className="text-ink-soft">{t('up.noYatras')}</p>
        )}
        {tab === 'corporate' && (
          <InvitationCodeBox from="/" />
        )}
      </div>
    </section>
  );
}

const ACCESS = [
  { id: 'offline', icon: WifiOff },
  { id: 'phone', icon: Smartphone },
  { id: 'help', icon: Siren },
];

function ForEveryone() {
  const t = useT();
  return (
    <section aria-labelledby="access-title" className="cg-dots text-white">
      <div className="cg-shell grid gap-8 py-14 sm:py-16 lg:grid-cols-[1fr_1.4fr] lg:items-center">
        <div>
          <p className="cg-kicker text-saffron-light">{t('access.kicker')}</p>
          <h2 id="access-title" className="cg-h2" style={{ color: '#fff' }}>{t('access.title')}</h2>
          <p className="mt-2 max-w-sm text-white/90">{t('access.lead')}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-3">
          {ACCESS.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 ring-1 ring-white/10 py-4 font-semibold">
              <a.icon size={22} className="shrink-0 text-saffron-light" aria-hidden /> {t(`access.${a.id}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function HostCta() {
  const t = useT();
  const together = LANDING_MEDIA.together;
  return (
    <section aria-labelledby="host-title" className="cg-shell py-14 sm:py-16">
      <div className="grid overflow-hidden rounded-3xl bg-tulsi-wash md:grid-cols-[1.3fr_1fr]">
        <div className="p-6 sm:p-10">
          <p className="cg-kicker text-tulsi">{t('host.kicker')}</p>
          <h2 id="host-title" className="cg-h2">{t('host.title')}</h2>
          <p className="mt-3 max-w-md text-ink-soft">{t('host.text')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/host-with-us" className="cg-btn cg-btn-blue">{t('host.talk')} <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/about" className="cg-btn cg-btn-line">{t('host.about')}</Link>
          </div>
        </div>
        <div className="relative hidden min-h-64 md:block" aria-hidden>
          <img src={together} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const t = useT();
  const [events, setEvents] = useState(DEFAULT_EVENTS);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('public');
  const upcomingRef = useRef(null);

  const load = () =>
    API.get('/events')
      .then(({ data }) => {
        if (Array.isArray(data) && data.length > 0) {
          setEvents(data);
          setError('');
        }
      })
      .catch((e) => setError(errorMessage(e)));

  useEffect(() => {
    load();
  }, []);
  // The free server sleeps when idle: keep retrying until the real list arrives
  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(load, 15000);
    return () => clearTimeout(timer);
  }, [error]);

  const { yatras, publicEvents } = useMemo(() => {
    const list = Array.isArray(events) ? events : DEFAULT_EVENTS;
    return {
      yatras: list.filter((e) => e.kind === 'YATRA'),
      publicEvents: list.filter((e) => e.kind === 'PUBLIC'),
    };
  }, [events]);

  // "I have an invite code": open the corporate tab and put the cursor in the code box
  const openInvite = () => {
    setTab('corporate');
    requestAnimationFrame(() => {
      upcomingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.getElementById('invite-code')?.focus({ preventScroll: true }), 450);
    });
  };

  return (
    <div className="cg-home relative">
      {!canBook(user) && (
        <div className="cg-shell pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-blue-wash p-4">
            <p className="text-sm">{t('home.staffNote', { role: ROLE_LABELS[user.role] })}</p>
            <Link to={homeFor(user.role)} className="cg-btn cg-btn-blue text-sm">{t('home.openDashboard')}</Link>
          </div>
        </div>
      )}

      <Hero />
      <Intro onInvite={openInvite} />
      <NextUp yatras={yatras} onInvite={openInvite} />
      <Services />
      <HowItWorks />
      <BigDays yatras={yatras} />
      <Upcoming yatras={yatras} publicEvents={publicEvents} tab={tab} setTab={setTab} sectionRef={upcomingRef} />
      <ForEveryone />
      <HostCta />
    </div>
  );
}
