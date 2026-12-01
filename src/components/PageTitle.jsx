/**
 * Title block shared by every dashboard and personal page:
 * which role the page belongs to (a dot in that role's colour), the page title in the display
 * face, and one short line under it. Put it inside a `cg-pagehead` row so actions sit on the right.
 */
const TONES = {
  saffron: '#cf2a44', // attendees (red)
  green: '#8a8d96', // volunteers, NGOs, corporate hosts (grey)
  blue: '#5b5e66', // authorities and admins (dark grey)
};

export default function PageTitle({ kicker, tone = 'blue', title, lead, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      {kicker && <p className="cg-role" style={{ '--role-tone': TONES[tone] || TONES.blue }}>{kicker}</p>}
      <h1 className="font-display mt-1 flex flex-wrap items-center gap-3 text-4xl sm:text-5xl font-bold tracking-tight text-ink">{title}</h1>
      {lead && <p className="mt-1.5 max-w-prose text-ink-soft">{lead}</p>}
    </div>
  );
}
