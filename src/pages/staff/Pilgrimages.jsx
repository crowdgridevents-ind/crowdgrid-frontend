import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, Plus, Trash2, X } from 'lucide-react';
import API, { errorMessage } from '../../lib/api';
import { rupees } from '../../lib/cart';
import { addDaysIST, compactNumber, fmtDate, todayIST } from '../../lib/format';
import Notice, { Loading } from '../../components/Notice';
import LocationPicker from '../../components/LocationPicker';
import { NumberField, TextField } from '../../components/Fields';
import { cleanText, firstError, intError, textError } from '../../lib/validate';
import PageTitle from '../../components/PageTitle';
import { useAuth } from '../../lib/auth';
import { useConfirm } from '../../lib/confirm';

// Same rules as the server (crowdgrid-backend/modules/event/event.service.js validateYatra)
const DESC_MIN = 50;
const DESC_MAX = 500;
const TIP_RULE = { min: 0, max: 200, kind: 'text' };
const MAX_DAYS = 730;
const MAX_SECTORS = 20;
const MAX_KEY_DATES = 12;
const MAX_TIPS = 8;
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00+05:30`) - new Date(`${a}T12:00:00+05:30`)) / 86400000) + 1;

/** A list of short text rows the host can add to and remove from (sectors, tips). */
function RowList({ idPrefix, label, items, onChange, max, placeholder, rule = 'venue', addLabel }) {
  const update = (i, v) => onChange(items.map((x, j) => (j === i ? v : x)));
  const errorOf = (value, i) => (String(value).trim().length >= 2 ? textError(value, `${label} ${i + 1}`, rule === 'tip' ? TIP_RULE : rule) : '');
  return (
    <div className="space-y-2">
      {items.map((value, i) => (
        <div key={`${idPrefix}-${i}`} className="flex items-end gap-2">
          <div className="flex-1">
            <label className="field-label" htmlFor={`${idPrefix}-${i}`}>{label} {i + 1}</label>
            <input
              id={`${idPrefix}-${i}`}
              className="field"
              value={value}
              placeholder={placeholder}
              onChange={(e) => update(i, rule === 'tip' ? e.target.value.slice(0, 200) : cleanText(e.target.value, rule))}
              aria-invalid={errorOf(value, i) ? 'true' : 'false'}
              aria-describedby={errorOf(value, i) ? `${idPrefix}-${i}-help` : undefined}
            />
            {errorOf(value, i) && <p id={`${idPrefix}-${i}-help`} className="mt-1 text-sm font-semibold text-kumkum" aria-live="polite">{errorOf(value, i)}</p>}
          </div>
          <button type="button" className="btn-ghost min-h-11 px-3" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}>
            <Trash2 size={18} aria-hidden />
          </button>
        </div>
      ))}
      {items.length < max && (
        <button type="button" className="btn-ghost min-h-11" onClick={() => onChange([...items, ''])}>
          <Plus size={18} aria-hidden /> {addLabel}
        </button>
      )}
    </div>
  );
}

function PilgrimageForm({ onCreated, onCancel }) {
  const firstDefault = addDaysIST(todayIST(), 30);
  const [form, setForm] = useState({
    title: '',
    tagline: '',
    description: '',
    venue: '',
    address: '',
    city: 'Nashik',
    state: 'Maharashtra',
    expectedFootfall: '10000',
    dailyCostEstimate: '',
  });
  const [days, setDays] = useState({ first: firstDefault, last: addDaysIST(firstDefault, 4) });
  const [sectors, setSectors] = useState(['']);
  const [keyDates, setKeyDates] = useState([]);
  const [tips, setTips] = useState([]);
  const [location, setLocation] = useState(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const put = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const onPick = (p) => {
    if (p.location) setLocation(p.location);
    setForm((f) => ({
      ...f,
      address: p.address ? cleanText(p.address, 'address') : f.address,
      city: p.city ? cleanText(p.city, 'city') : f.city,
    }));
  };

  const length = days.first && days.last ? daysBetween(days.first, days.last) : 0;
  const datesError = (() => {
    if (!days.first || !days.last) return 'Choose the first and last day';
    if (days.first < todayIST()) return 'The pilgrimage cannot start in the past';
    if (days.last < days.first) return 'The last day must be on or after the first day';
    if (length > MAX_DAYS) return 'A pilgrimage can last at most two years';
    return '';
  })();
  const filledSectors = sectors.map((s) => s.trim()).filter(Boolean);
  const sectorError = (() => {
    if (!filledSectors.length) return 'Add at least one sector (an area of the site, e.g. "Ramkund")';
    const seen = new Set();
    for (const s of filledSectors) {
      if (seen.has(s.toLowerCase())) return `Sector "${s}" is listed twice`;
      seen.add(s.toLowerCase());
    }
    return '';
  })();
  const keyDateError = keyDates
    .map((k) => {
      if (!k.label.trim() && !k.date) return '';
      if (!k.label.trim()) return 'Give every key date a name';
      const labelProblem = textError(k.label, 'Key date name', 'shortText');
      if (labelProblem) return labelProblem;
      if (!k.date) return `Choose a date for "${k.label}"`;
      if (k.date < days.first || k.date > days.last) return `"${k.label}" must fall within the pilgrimage`;
      return '';
    })
    .find(Boolean) || '';
  const descLen = form.description.trim().length;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setTried(true);
    const problem = firstError(
      textError(form.title, 'Name of the pilgrimage', 'title', { required: true }),
      textError(form.tagline, 'Tagline', 'shortText'),
      descLen < DESC_MIN || descLen > DESC_MAX ? `Description must have ${DESC_MIN} to ${DESC_MAX} characters; it has ${descLen}` : '',
      textError(form.description, 'Description', { min: 0, max: DESC_MAX, kind: 'text' }),
      datesError,
      textError(form.venue, 'Main site', 'venue', { required: true }),
      textError(form.address, 'Street / landmark', 'address'),
      textError(form.city, 'City', 'city', { required: true }),
      textError(form.state, 'State', 'city'),
      intError(form.expectedFootfall, 'Expected pilgrims', { min: 100, max: 100000000, required: true }),
      intError(form.dailyCostEstimate, 'Cost per pilgrim per day', { min: 0, max: 100000 }),
      sectorError,
      keyDateError,
      ...tips.map((t, i) => (t.trim() ? textError(t, `Tip ${i + 1}`, TIP_RULE) : '')),
    );
    if (problem) {
      setError(`Please fix this first. ${problem}`);
      return;
    }
    setBusy(true);
    try {
      const body = {
        kind: 'YATRA',
        title: form.title,
        tagline: form.tagline,
        description: form.description.trim(),
        venue: form.venue,
        address: form.address,
        city: form.city,
        state: form.state,
        startDate: days.first,
        endDate: days.last,
        expectedFootfall: Number(form.expectedFootfall),
        sectors: filledSectors,
        keyDates: keyDates.filter((k) => k.label.trim() && k.date).map((k) => ({ label: k.label.trim(), date: k.date })),
        tips: tips.map((t) => t.trim()).filter(Boolean),
      };
      if (form.dailyCostEstimate !== '') body.dailyCostEstimate = Number(form.dailyCostEstimate);
      if (location) body.location = location;
      const { data } = await API.post('/events', body);
      onCreated(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="panel space-y-6 p-5" data-testid="pilgrimage-form">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Host a pilgrimage</h2>
        <button type="button" className="btn-ghost min-h-11 px-3" onClick={onCancel} aria-label="Close form"><X size={18} aria-hidden /></button>
      </div>
      <p className="text-ink-soft">
        This creates the pilgrimage page. Camps, kitchens and shuttle operators can then apply to serve there, and you approve them from Requests.
      </p>
      <Notice tone="error">{error}</Notice>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-bold">1. What</legend>
        <TextField id="y-title" label="Name of the pilgrimage" rule="title" required value={form.title} onChange={put('title')} showErrors={tried} placeholder="e.g. Godavari Parikrama 2027" />
        <TextField id="y-tagline" label="Tagline" rule="shortText" value={form.tagline} onChange={put('tagline')} showErrors={tried} placeholder="e.g. Nine days around the river" />
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="y-desc">Description</label>
          <textarea
            id="y-desc"
            rows={4}
            className="field py-3"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value.slice(0, DESC_MAX) }))}
            placeholder="What pilgrims come for, what happens each day, and who is organising it."
            required
          />
          {descLen >= DESC_MIN && textError(form.description, 'Description', { min: 0, max: DESC_MAX, kind: 'text' }) && (
            <p className="mt-1 text-sm font-semibold text-kumkum" role="alert">{textError(form.description, 'Description', { min: 0, max: DESC_MAX, kind: 'text' })}</p>
          )}
          <p className={`mt-1 text-right text-sm tabular-nums ${descLen < DESC_MIN ? 'font-semibold text-kumkum' : 'text-tulsi'}`}>
            {descLen}/{DESC_MAX} characters (minimum {DESC_MIN})
          </p>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-bold">2. Duration</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="y-first">First day</label>
            <input id="y-first" type="date" className="field" min={todayIST()} value={days.first} onChange={(e) => setDays((d) => ({ ...d, first: e.target.value }))} required />
          </div>
          <div>
            <label className="field-label" htmlFor="y-last">Last day</label>
            <input id="y-last" type="date" className="field" min={days.first || todayIST()} value={days.last} onChange={(e) => setDays((d) => ({ ...d, last: e.target.value }))} required />
          </div>
        </div>
        <p className={`text-sm ${tried && datesError ? 'font-semibold text-kumkum' : 'text-ink-soft'}`}>
          {datesError && tried ? datesError : length > 0 ? `${length} ${length === 1 ? 'day' : 'days'}. Gates open at 6:00 am on the first day and close at 10:00 pm on the last.` : ''}
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-bold">3. Where</legend>
        <LocationPicker value={location} onPick={onPick} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="y-venue" label="Main site" rule="venue" required value={form.venue} onChange={put('venue')} showErrors={tried} placeholder="e.g. Ramkund Ghat" />
          <TextField id="y-address" label="Street / landmark" rule="address" value={form.address} onChange={put('address')} showErrors={tried} placeholder="e.g. Panchavati, near Kapaleshwar Mandir" />
          <TextField id="y-city" label="City" rule="city" required value={form.city} onChange={put('city')} showErrors={tried} autoComplete="address-level2" />
          <TextField id="y-state" label="State" rule="city" value={form.state} onChange={put('state')} showErrors={tried} autoComplete="address-level1" />
        </div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-bold">4. Crowd and cost</legend>
        <NumberField id="y-footfall" label="Expected pilgrims" min={100} max={100000000} required value={form.expectedFootfall} onChange={put('expectedFootfall')} showErrors={tried} hint="Across the whole pilgrimage; used to plan camps, meals and SOS cover" />
        <NumberField id="y-cost" label="Cost per pilgrim per day" prefix="₹" min={0} max={100000} value={form.dailyCostEstimate} onChange={put('dailyCostEstimate')} showErrors={tried} hint="What a pilgrim should plan for stay, food and local travel. Entry is free." />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-bold">5. Sectors</legend>
        <p className="text-sm text-ink-soft">The areas the site is divided into. Camps, SOS alerts and occupancy are tracked by sector.</p>
        <RowList idPrefix="y-sector" label="Sector" items={sectors} onChange={setSectors} max={MAX_SECTORS} placeholder="e.g. Ramkund" addLabel="Add a sector" />
        {tried && sectorError && <p className="text-sm font-semibold text-kumkum" role="alert">{sectorError}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-bold">6. Key dates <span className="font-normal text-ink-soft">(optional)</span></legend>
        <p className="text-sm text-ink-soft">Snan days, processions or the main aarti. They are shown as big days on the pilgrimage page.</p>
        {keyDates.map((k, i) => (
          <div key={`kd-${i}`} className="grid items-end gap-2 sm:grid-cols-[2fr_1fr_auto]">
            <div>
              <label className="field-label" htmlFor={`y-kd-label-${i}`}>Name</label>
              <input id={`y-kd-label-${i}`} className="field" value={k.label} placeholder="e.g. Amrit Snan" onChange={(e) => setKeyDates((list) => list.map((x, j) => (j === i ? { ...x, label: cleanText(e.target.value, 'shortText') } : x)))} />
            </div>
            <div>
              <label className="field-label" htmlFor={`y-kd-date-${i}`}>Date</label>
              <input id={`y-kd-date-${i}`} type="date" className="field" min={days.first} max={days.last} value={k.date} onChange={(e) => setKeyDates((list) => list.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
            </div>
            <button type="button" className="btn-ghost min-h-11 px-3" onClick={() => setKeyDates((list) => list.filter((_, j) => j !== i))} aria-label={`Remove key date ${i + 1}`}>
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        ))}
        {keyDates.length < MAX_KEY_DATES && (
          <button type="button" className="btn-ghost min-h-11" onClick={() => setKeyDates((list) => [...list, { label: '', date: days.first }])}>
            <Plus size={18} aria-hidden /> Add a key date
          </button>
        )}
        {tried && keyDateError && <p className="text-sm font-semibold text-kumkum" role="alert">{keyDateError}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-bold">7. Tips for pilgrims <span className="font-normal text-ink-soft">(optional)</span></legend>
        <RowList idPrefix="y-tip" label="Tip" rule="tip" items={tips} onChange={setTips} max={MAX_TIPS} placeholder="e.g. Carry a torch for the evening walk" addLabel="Add a tip" />
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish pilgrimage'}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** District Control Room: host pilgrimages (yatra hubs) and see the ones running on CrowdGrid. */
export default function Pilgrimages() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(
    () =>
      API.get('/events', { params: { kind: 'YATRA' } })
        .then(({ data }) => setRows(Array.isArray(data) ? data : []))
        .catch((e) => setError(errorMessage(e))),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  const mine = (e) => user.role === 'SUPER_ADMIN' || String(e.organizerId) === String(user._id || user.id);
  const takeDown = async (e) => {
    const ok = await confirm({
      title: `Take down ${e.title}?`,
      message: 'It disappears from the site. Passes already booked stay valid, and nothing is deleted.',
      confirmLabel: 'Take down',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await API.delete(`/events/${e._id}`);
      setDone({ text: `${e.title} was taken down.` });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="shell space-y-6 py-8">
      <PageTitle kicker="District Control Room" tone="blue" title="Pilgrimages" lead="Host a pilgrimage and see every one on CrowdGrid." />
      {done && (
        <Notice tone="success">
          {done.text} {done.slug && <Link to={`/yatra/${done.slug}`} className="font-bold underline">Open its page</Link>}
        </Notice>
      )}
      <Notice tone="error">{error}</Notice>

      {open ? (
        <PilgrimageForm
          onCancel={() => setOpen(false)}
          onCreated={(ev) => {
            setOpen(false);
            setDone({ text: `${ev.title} is live.`, slug: ev.slug });
            load();
          }}
        />
      ) : (
        <button type="button" className="btn-primary" onClick={() => { setDone(null); setOpen(true); }}>
          <Landmark size={20} aria-hidden /> Host a pilgrimage
        </button>
      )}

      <section aria-labelledby="yatra-list">
        <h2 id="yatra-list" className="text-2xl font-bold">On CrowdGrid now</h2>
        {!rows ? (
          <Loading label="Loading pilgrimages" />
        ) : rows.length === 0 ? (
          <p className="mt-2 text-ink-soft">No pilgrimages yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {rows.map((e) => (
              <li key={e._id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="text-lg font-bold">
                    <Link to={`/yatra/${e.slug}`} className="underline-offset-4 hover:underline">{e.title}</Link>
                    {e.isFlagship && <span className="pill-quiet ml-2">Flagship</span>}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {e.city}{e.state ? `, ${e.state}` : ''} · {fmtDate(e.startDate)} to {fmtDate(e.endDate)}
                    {e.expectedFootfall ? ` · ${compactNumber(e.expectedFootfall)} pilgrims expected` : ''}
                    {e.dailyCostEstimate !== undefined && e.dailyCostEstimate !== null ? ` · about ${rupees(e.dailyCostEstimate)} a day` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to={`/yatra/${e.slug}`} className="btn-ghost min-h-11 px-3 text-sm">Open page</Link>
                  {mine(e) && !e.isFlagship && (
                    <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={() => takeDown(e)}>Take down</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
