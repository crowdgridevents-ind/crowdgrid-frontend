import { fmtDateTime } from './format';

// Same rules as the server (crowdgrid-backend/modules/event/prebook.service.js)
export const PREBOOK_MAX = 5;
export const DEPOSIT_SHARE = 0.25;
export const PAY_WINDOW_HOURS = 48;
export const PREBOOK_OPENS_DAYS = 60; // pre-booking opens this many days before the event
export const SALE_OPENS_DAYS = 45; // tickets go on sale; cancelling after this keeps the deposit

const DAY = 24 * 3600 * 1000;
/** Every paid public event takes pre-bookings. */
export const takesPrebooking = (event) => event?.kind === 'PUBLIC' && event.ticketPrice > 0 && Boolean(event.startDate);
const daysBefore = (event, days) => (takesPrebooking(event) ? new Date(new Date(event.startDate).getTime() - days * DAY) : null);
/** 60 days before the start (the server also sends it as prebookOpensAt). */
export const prebookOpensAt = (event) => (event?.prebookOpensAt ? new Date(event.prebookOpensAt) : daysBefore(event, PREBOOK_OPENS_DAYS));
/** 45 days before the start: tickets go on sale and the deposit stops being refundable. */
export const bookingOpensAt = (event) => (event?.bookingOpensAt ? new Date(event.bookingOpensAt) : daysBefore(event, SALE_OPENS_DAYS));

/** 'SOON' (more than 60 days out), 'PREBOOK' (60 to 45 days out) or 'OPEN'. */
export const bookingPhase = (event, now = Date.now()) => {
  if (!takesPrebooking(event)) return 'OPEN';
  if (now < prebookOpensAt(event).getTime()) return 'SOON';
  if (now < bookingOpensAt(event).getTime()) return 'PREBOOK';
  return 'OPEN';
};

/** True while an event takes pre-bookings only. */
export const inPrebooking = (event, now = Date.now()) => bookingPhase(event, now) === 'PREBOOK';
/** True while an event is too far off to pre-book or buy. */
export const notYetOpen = (event, now = Date.now()) => bookingPhase(event, now) === 'SOON';

/** Deposit rounded up to the rupee; the rest is paid when booking opens. */
export const splitPrice = (ticketPrice, people) => {
  const total = (ticketPrice || 0) * people;
  const deposit = Math.ceil(total * DEPOSIT_SHARE);
  return { total, deposit, balance: total - deposit };
};

export const balanceDueAt = (event) => {
  const opens = bookingOpensAt(event);
  return opens ? new Date(opens.getTime() + PAY_WINDOW_HOURS * 3600 * 1000) : null;
};

/** Cart line for a pre-booking: the 25% deposit (the server prices it again at checkout). */
export const addPrebookToCart = (cart, event, people) => {
  const s = splitPrice(event.ticketPrice, people);
  cart.add({
    key: `PREBOOK:${event._id}`,
    kind: 'PREBOOK',
    refId: event._id,
    label: `${event.title} (pre-booking)`,
    detail: `${people} ${people === 1 ? 'ticket' : 'tickets'} · 25% now, refundable if cancelled before ${fmtDateTime(bookingOpensAt(event))} · ₹${s.balance.toLocaleString('en-IN')} due when booking opens`,
    estimate: s.deposit,
    input: { people },
  });
};

/** Cart line for the remaining 75% of a pre-booking. */
export const addBalanceToCart = (cart, p) =>
  cart.add({
    key: `BALANCE:${p._id}`,
    kind: 'BALANCE',
    refId: p._id,
    label: `${p.event?.title || 'Event'} (rest of pre-booking)`,
    detail: `${p.people} ${p.people === 1 ? 'ticket' : 'tickets'} · 75% remaining${p.balanceDueAt ? ` · pay by ${fmtDateTime(p.balanceDueAt)}` : ''}`,
    estimate: p.balance,
    input: {},
  });
