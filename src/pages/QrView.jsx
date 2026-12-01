import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import API from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { PASS_META, PASS_STATE, detailRows } from '../components/PassCard';

/**
 * What a phone's normal camera opens when it scans a CrowdGrid QR (/v/<code>).
 * One box in the middle of the screen, nothing else: whose pass it is, what for, and
 * whether it is still good. Read only: looking at it never uses the pass up.
 */
const STATE_EXTRA = { ACTIVE: { cls: 'pill-ok', text: 'Valid now' } };
const stateOf = (s) => STATE_EXTRA[s] || PASS_STATE[s] || { cls: 'pill-quiet', text: s };

function Rows({ pass }) {
  const rows = [...detailRows(pass), ['Valid', `${fmtDateTime(pass.validFrom)} to ${fmtDateTime(pass.validUntil)}`]];
  if (pass.redeemedAt) rows.push(['Used at', fmtDateTime(pass.redeemedAt)]);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-[15px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-soft">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function QrView() {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'CrowdGrid pass';
    API.get(`/passes/view/${encodeURIComponent(code || '')}`)
      .then(({ data: d }) => setData(d))
      .catch((e) => setError(e.response?.data?.message || 'Could not check this QR code. Check your internet and try again.'));
  }, [code]);

  let body;
  if (error) {
    body = (
      <>
        <p className="text-4xl" aria-hidden>⚠️</p>
        <h1 className="mt-2 text-xl font-bold">Not a valid pass</h1>
        <p className="mt-1 text-ink-soft">{error}</p>
      </>
    );
  } else if (!data) {
    body = (
      <div role="status" className="py-6">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-mist border-t-blue" />
        <p className="mt-3 text-ink-soft">Checking this QR code…</p>
      </div>
    );
  } else if (data.kind === 'PERSON') {
    body = (
      <>
        <p className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Personal QR</p>
        <h1 className="mt-1 text-2xl font-bold">{data.holder?.name}</h1>
        {data.expired && <p className="mt-2 rounded-lg bg-sand px-3 py-2 text-sm">This copy of the QR is more than a minute old (a screenshot). It will not work at the gate.</p>}
        {data.passes.length === 0 ? (
          <p className="mt-4 text-ink-soft">No active passes right now.</p>
        ) : (
          <ul className="mt-4 space-y-3 text-left">
            {data.passes.map((p, i) => {
              const st = stateOf(p.state);
              return (
                <li key={i} className="rounded-xl border border-line p-3">
                  <p className="flex items-center justify-between gap-2 text-sm font-semibold text-ink-soft">
                    {(PASS_META[p.type] || PASS_META.PUBLIC).label}
                    <span className={st.cls}>{st.text}</span>
                  </p>
                  <p className="font-bold">{p.title}</p>
                  <p className="text-sm text-ink-soft">{fmtDateTime(p.validFrom)} to {fmtDateTime(p.validUntil)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </>
    );
  } else {
    const p = data.pass;
    const st = stateOf(p.state);
    body = (
      <>
        <p className="flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">
          {(PASS_META[p.type] || PASS_META.PUBLIC).label}
        </p>
        <h1 className="mt-1 text-2xl font-bold">{data.holder?.name || 'Pass holder'}</h1>
        <p className="mt-2"><span className={st.cls}>{st.text}</span></p>
        <div className="my-4 border-t border-dashed border-line" />
        <p className="text-lg font-bold leading-snug">{p.title}</p>
        {p.subtitle && <p className="text-ink-soft">{p.subtitle}</p>}
        {p.event?.title && p.event.title !== p.title && <p className="text-sm text-ink-soft">{p.event.title}{p.event.city ? `, ${p.event.city}` : ''}</p>}
        <div className="mt-4">
          <Rows pass={p} />
        </div>
      </>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4" data-no-translate>
      <section className="panel w-full max-w-md p-6 text-center shadow-lg sm:p-8">
        {body}
      </section>
    </main>
  );
}
