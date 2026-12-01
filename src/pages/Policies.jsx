import { Link, Navigate, useParams } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { SITE } from '../lib/site';
import PageHero from '../components/PageHero';

/**
 * Website policies, one page each: /policies/<slug>; /policies lists them.
 * Every rule here describes what the app actually does (refund tiers in
 * backend modules/pass/cancel.service.js, pre-booking in event/prebook.service.js,
 * the 5-person limit in utils/limits.js, SOS limits in sos/sos.service.js, input
 * rules in utils/textQuality.js). Change the code and this text together.
 */
const UPDATED = '1 December 2026';
const mail = <a className="font-semibold underline" href={`mailto:${SITE.email}`}>{SITE.email}</a>;
const phone = <a className="font-semibold underline" href={`tel:${SITE.phone.replace(/[^\d+]/g, '')}`}>{SITE.phone}</a>;
const L = (to, text) => <Link className="font-semibold underline" to={to}>{text}</Link>;

export const POLICIES = [
  {
    slug: 'terms',
    title: 'Terms of use',
    lead: 'The rules for using CrowdGrid: who can use it, what an account is for, and what we are and are not responsible for.',
    sections: [
      { h: 'About CrowdGrid', p: [
        <>CrowdGrid is a crowd-management platform for mass gatherings such as the Simhastha Kumbh at Nashik, public events, and campus or corporate events. It is built and run as a student capstone project. By using the website you agree to these terms and to the {L('/policies/privacy', 'privacy policy')}, the {L('/policies/acceptable-use', 'acceptable use policy')} and the {L('/policies/refunds', 'cancellation and refund policy')}.</>,
      ] },
      { h: 'Your account', li: [
        'You need an account to book passes, stays, meals, shuttles and tickets, to raise an SOS or to volunteer. Browsing events does not need one.',
        'Sign up with your own mobile number and your real name as on your ID. One person, one account.',
        'Keep your password private. You are responsible for what is done with your account. If you think someone else is using it, change the password and log out of all devices from your account page, then tell us.',
        'If you are under 18, a parent or guardian must create and manage the account and the bookings for you.',
      ] },
      { h: 'Bookings and passes', li: [
        'One account can book for at most 5 people per service: 5 beds per yatra, a meal token for up to 5, a bus pass for up to 5, and up to 5 tickets per event.',
        'Every pass has a signed QR code that works once. Do not copy, share, sell or resell passes. A pass that is resold or copied may be refused at the gate.',
        'Names on a pass must be the real names of the people using it. Gate staff may ask for ID.',
        'Stays, kitchens and programmes are run by verified trusts, NGOs and hosts, not by CrowdGrid. CrowdGrid checks their registration before they can list, but the service on the ground is theirs.',
        <>Cancellations and refunds follow the {L('/policies/refunds', 'cancellation and refund policy')}.</>,
      ] },
      { h: 'Payments', p: [
        'Paid bookings are processed by Razorpay. We never see or store your full card number, UPI PIN or bank password. Prices are in Indian rupees and include everything shown on the checkout page.',
      ] },
      { h: 'Things you must not do', p: [
        <>Follow the {L('/policies/acceptable-use', 'acceptable use policy')}. In short: no fake accounts or bookings, no false SOS alerts or missing-person reports, no spam or junk text, no attempts to break, overload or scrape the service, and nothing illegal, abusive or misleading.</>,
      ] },
      { h: 'Emergencies', p: [
        <>The SOS feature helps volunteers and the control room find you, but it does not replace emergency services. In danger, call <a className="font-bold underline" href="tel:112">112</a> first. See the {L('/policies/sos', 'SOS and safety policy')}.</>,
      ] },
      { h: 'Availability and changes', li: [
        'We try to keep CrowdGrid available at all times, but it may be slow or unavailable during maintenance, network problems or very heavy use. Passes you have already booked stay on your phone and show offline.',
        'Organisers and authorities may change times, close lanes or limit entry for safety. Those decisions are theirs and override any booking.',
        'We may update these terms. The date at the top of each policy shows the last change. Continuing to use CrowdGrid after a change means you accept it.',
      ] },
      { h: 'Suspension', p: [
        'We may refuse, limit or close an account that breaks these terms, for example for fake bookings, abuse of SOS, or attempts to misuse the service. Where the law allows, we will tell you why.',
      ] },
      { h: 'Liability', p: [
        'CrowdGrid is provided as it is. As far as the law allows, we are not liable for losses caused by events, stays, meals or transport run by others, by decisions of organisers or authorities, or by service interruptions. Nothing here limits rights you have under Indian consumer law.',
      ] },
      { h: 'Law and contact', p: [
        <>These terms are governed by the laws of India. Questions or complaints: {mail} or {phone}.</>,
      ] },
    ],
  },
  {
    slug: 'acceptable-use',
    title: 'Acceptable use policy',
    lead: 'What you may post and type on CrowdGrid, and why some text is refused.',
    sections: [
      { h: 'Be real and be fair', li: [
        'Use real names, real details and your own phone number.',
        'Book only what you will use. Holding beds, meals or seats you do not need takes them away from other pilgrims.',
        'Raise an SOS or a missing-person report only when it is real. False alerts send volunteers away from people who need them.',
        'Do not harass, threaten or insult anyone, including volunteers and staff. Do not post hateful, obscene or misleading content.',
        'Do not upload ID cards, photos or documents that are not yours or that you are not allowed to share.',
      ] },
      { h: 'Do not misuse the service', li: [
        'No automated sign-ups, bulk booking, scraping or bots.',
        'No attempts to get around limits, bypass checks, forge or reuse QR codes, or open data or pages your role does not allow.',
        'No attempts to overload the service. Requests are rate-limited, and one account can raise at most 5 SOS alerts in 10 minutes.',
      ] },
      { h: 'How text is checked', p: [
        'Every text box is checked in your browser and again on our server, so the rules cannot be bypassed. Spaces at the start and end are removed, empty boxes are not accepted where a value is needed, and each box keeps its maximum length (for example 80 characters for a name, 120 for a short note, 500 for a description).',
        'To keep listings, reports and messages readable, we refuse text that looks typed at random. When this happens you see a message saying what to fix:',
      ], li: [
        'one key held down, such as WWWWWWWW or !!!!!!!!',
        'keys pressed in a row, such as qwerty or asdfgh',
        'the same short piece or word repeated over and over, such as hahahahaha or help help help help',
        'strings of symbols, such as @#$%^&*',
        'text that is only numbers or symbols where words are expected',
      ] },
      { h: 'What is never refused', li: [
        'Names and messages in Hindi, Marathi and other Indian scripts. Spelling checks only apply to English letters.',
        'Normal emphasis such as "Heeeelp" or "Wow!!!", abbreviations such as NDRF or CCTV, emoji, prices, times, dates and phone numbers in notes.',
        'Accessibility notes, such as needing a ramp, a sign-language interpreter or someone to write instead of call.',
        'An SOS. Its optional note is always sent; if it looks like random keys it is only marked "may be typed in a hurry" for responders, and the alert goes out at once.',
      ] },
      { h: 'If your text is refused by mistake', p: [
        <>Tell us what you typed and in which box: {mail}. We will fix the rule.</>,
      ] },
      { h: 'If you break this policy', p: [
        'We may remove the content, cancel bookings made in breach of the rules, and limit or close the account. False SOS alerts and false reports may be passed to the authorities.',
      ] },
    ],
  },
  {
    slug: 'privacy',
    title: 'Privacy policy',
    lead: 'What personal data CrowdGrid collects, why, who sees it, how long we keep it, and your rights.',
    sections: [
      { h: 'Who we are', p: [
        <>CrowdGrid is a student capstone project. For any question about your personal data, or to use your rights, contact {mail} or {phone}. We handle personal data in line with India&apos;s Digital Personal Data Protection Act, 2023.</>,
      ] },
      { h: 'What we collect', li: [
        'Account: your name, mobile number and country code, a password (stored only as a one-way hash), and optionally email, city, date of birth, gender, an emergency contact and a profile photo.',
        'Bookings: what you booked, for which dates, the names of the people on each pass, and whether a pass was used.',
        'Payments: the amount, status and Razorpay payment reference. Card, UPI and bank details go directly to Razorpay and are never stored by us.',
        'SOS: the type of help, your optional note, and your location (latitude, longitude and accuracy) when you press SOS, plus updates while the alert is open.',
        'Missing and found reports: the details you give, such as the person\'s name, clothes, description, where they were last seen and a photo.',
        'Volunteers: the seva role, days and sector you choose, the type of photo ID, its last 4 characters and a photo of the card.',
        'Organisations, hosts and kitchens: the organisation\'s name, registration number and documents, and the contact person\'s details.',
        'Technical: one-time sign-up codes (deleted automatically after a day), a record of failed log-in attempts (to block password guessing), and an audit log of staff actions.',
      ] },
      { h: 'Why we use it', li: [
        'To create your account, issue and check passes, and keep bookings within capacity.',
        'To respond to SOS alerts and reunite missing people.',
        'To verify volunteers, organisations and kitchens before they get access.',
        'To keep the service safe: rate limits, fraud checks and the staff audit log.',
        'To show authorities totals without names (occupancy, meals served, SOS response times) for crowd planning.',
      ] },
      { h: 'Who can see it', li: [
        'Staff see only what their counter needs. Gate scanners see the pass and the names on it; volunteers and the control room see open SOS alerts and their location; trusts see bookings for their own camps and kitchens.',
        'Volunteer ID photos are shown only to the volunteer and to the staff who review applications.',
        'Phone numbers in missing-person reports are never shown publicly.',
        'Companies that run the platform for us: Vercel (website), Render (server), MongoDB Atlas (database) and Razorpay (payments). They process data only to provide their service.',
        'Police or other authorities when the law requires it, or to protect someone\'s life or safety.',
        'We do not sell personal data and do not use it for advertising.',
      ] },
      { h: 'Stored on your phone', p: [
        'The website keeps your sign-in token, your basic profile, your cart and copies of your passes in your browser\'s local storage, so passes open without a network. Logging out removes them. We do not use advertising or tracking cookies.',
      ] },
      { h: 'How long we keep it', li: [
        'Account data: while your account is open.',
        'Bookings, payments and the staff audit log: as long as needed for refunds, disputes and the records the law requires.',
        'One-time sign-up codes: deleted automatically after one day.',
        'SOS alerts, reports and volunteer applications: for the event and its follow-up, then deleted or made anonymous.',
      ] },
      { h: 'Your rights', li: [
        'See and correct most of your details yourself on your account page.',
        'Ask for a summary of the data we hold about you, for corrections, or for your account and data to be erased.',
        'Withdraw consent for optional data (such as your photo or emergency contact) at any time by removing it.',
        'Nominate someone to use these rights if you die or cannot act.',
        <>Write to {mail}. We aim to reply within 7 days. If you are not satisfied, you can complain to the Data Protection Board of India.</>,
      ] },
      { h: 'Children', p: [
        'CrowdGrid accounts are for adults. Children can be listed on a family booking by a parent or guardian. A parent or guardian may file a missing-child report, which is shared only with staff and volunteers who are searching.',
      ] },
      { h: 'Security', p: [
        'Passwords are hashed, connections use HTTPS, QR codes are signed, access depends on your role, and repeated failed log-ins are locked out. No system is perfectly secure; if a breach affects you, we will tell you and the authorities as the law requires.',
      ] },
    ],
  },
  {
    slug: 'refunds',
    title: 'Cancellation and refund policy',
    lead: 'When you can cancel a pass, and how much comes back.',
    sections: [
      { h: 'Stays, meal tokens, bus passes and event tickets', p: [
        'Cancel from My Passbook. The refund depends on how long before the start (check-in day, meal slot, travel day or event start) you cancel:',
      ], li: [
        '48 hours or more before: 100% refund.',
        '24 to 48 hours before: 50% refund.',
        'Less than 24 hours before: no refund, but you can still cancel so the bed, plate or seat goes to someone else.',
        'Once it has started, been used or expired, a pass can no longer be cancelled.',
      ] },
      { h: 'Free passes', p: [
        'Free passes can be cancelled any time before they start. The place goes straight back to other pilgrims.',
      ] },
      { h: 'Pre-booking for paid public events', li: [
        'Pre-booking opens 60 days before the event. You pay 25% now to hold up to 5 seats.',
        'From 45 days before, tickets go on sale and you have 48 hours to pay the remaining 75%. If you do not, the pre-booking lapses, the seats go back on sale and the 25% deposit is kept.',
        'Cancelling a pre-booking more than 45 days before the event refunds the 25% deposit in full. Cancelling 45 days or less before releases the seats but gives no refund.',
      ] },
      { h: 'Not cancelled here', p: [
        'Corporate and campus badges and volunteer IDs are managed by the host or the NGO. Contact them.',
      ] },
      { h: 'If the organiser cancels', p: [
        <>If an event, stay or service you paid for is cancelled by the organiser or by the authorities, write to {mail} with your pass details and we will arrange a full refund for it.</>,
      ] },
      { h: 'How refunds are paid', p: [
        <>Refunds go back to the same payment method through Razorpay. Banks usually show them within 5 to 7 working days. If a refund has not arrived after 10 working days, write to {mail} with your pass or payment reference.</>,
      ] },
    ],
  },
  {
    slug: 'sos',
    title: 'SOS and safety policy',
    lead: 'What the SOS button does, and what it does not.',
    sections: [
      { h: 'Call emergency services first', p: [
        <>In danger to life, call <a className="font-bold underline" href="tel:112">112</a>. Medical: <a className="font-bold underline" href="tel:108">108</a>. Child helpline: <a className="font-bold underline" href="tel:1098">1098</a>. CrowdGrid SOS alerts nearby volunteers and the event control room. It does not replace police, ambulance or fire services, and help depends on staff and volunteers being available.</>,
      ] },
      { h: 'What happens when you press SOS', li: [
        'Your location at that moment, the kind of help and your optional note go to the control room and nearby volunteers.',
        'While the alert is open, your location may update so responders can find you.',
        'An SOS is never refused because of its note. The note is always passed on; if it looks like random keys, responders see it marked "may be typed in a hurry".',
        'To stop misuse, one account can raise at most 5 SOS alerts in 10 minutes.',
      ] },
      { h: 'Missing and found persons', li: [
        'Report a missing or found person with a description and, if you have one, a photo. Reporters\' phone numbers are never shown publicly.',
        'Mark the report as reunited as soon as the person is found.',
      ] },
      { h: 'Misuse', p: [
        'False SOS alerts and false reports put people at risk. They can lead to the account being closed and may be reported to the authorities.',
      ] },
    ],
  },
  {
    slug: 'partners',
    title: 'Organiser, provider and volunteer policy',
    lead: 'Rules for trusts, NGOs, kitchens, event hosts and volunteers who serve on CrowdGrid.',
    sections: [
      { h: 'Verification', li: [
        'Trusts, NGOs, kitchens and event hosts must register with real registration details and documents. They can list camps, kitchens, programmes or events only after the authority verifies them.',
        'Volunteers apply with a photo ID (we keep only the ID type, its last 4 characters and a photo of the card) and are approved by the trust or the authority. The ID is checked in person before a volunteer badge is used on duty.',
        'A rejection always comes with a reason the applicant can read.',
      ] },
      { h: 'Listings and capacity', li: [
        'List only beds, meals, seats and programmes you can really provide, at the price shown. Keep availability up to date.',
        'Honour every valid pass. Do not charge pilgrims extra on the ground for something booked on CrowdGrid.',
        'Follow the instructions of the authorities and the control room, including lane closures and crowd limits.',
      ] },
      { h: 'Data you can see', p: [
        'You see pilgrims\' details only for your own bookings and duties. Use them only to provide the service: do not copy, share or sell them, or contact people for anything else. Every staff action is recorded in an audit log.',
      ] },
      { h: 'Volunteers on duty', li: [
        'Check in and out of duty from the app so the control room knows who is where.',
        'Respond to SOS alerts and control-room messages promptly, and hand over anything you cannot handle.',
        'Treat every pilgrim with respect. Never ask for money or personal favours.',
      ] },
      { h: 'Removal', p: [
        'The authority may suspend or remove a provider, host or volunteer who breaks these rules or puts people at risk.',
      ] },
    ],
  },
  {
    slug: 'accessibility',
    title: 'Accessibility statement',
    lead: 'CrowdGrid is meant to work for everyone in the crowd.',
    sections: [
      { h: 'What we do', li: [
        'Pages work with screen readers and keyboard-only use: labelled form fields, visible focus, and errors that are announced and explain what to fix.',
        'Large tap targets, readable text sizes and a dark mode.',
        'English and Hindi interface, and names and notes in any Indian script.',
        'Light pages for basic smartphones and weak networks; passes open offline.',
        'Text checks never refuse accessibility notes, such as needing a ramp or a sign-language interpreter.',
      ] },
      { h: 'Tell us what does not work', p: [
        <>If something is hard to use with your device or assistive technology, write to {mail} or call {phone}. We will help you complete your booking and fix the problem.</>,
      ] },
    ],
  },
];

function Section({ h, p = [], li = [] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-bold">{h}</h2>
      {p.map((t, i) => <p key={i} className="text-[16px] leading-relaxed">{t}</p>)}
      {li.length > 0 && (
        <ul className="list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed">
          {li.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      )}
    </section>
  );
}

function PolicyNav({ current }) {
  return (
    <nav aria-label="Policies" className="panel h-fit p-4 lg:sticky lg:top-24">
      <p className="mb-2 font-bold">Policies</p>
      <ul className="space-y-1 text-[15px]">
        {POLICIES.map((p) => (
          <li key={p.slug}>
            <Link
              to={`/policies/${p.slug}`}
              aria-current={p.slug === current ? 'page' : undefined}
              className={`block rounded-lg px-2 py-1.5 ${p.slug === current ? 'bg-mist font-bold' : 'hover:underline'}`}
            >
              {p.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Policies() {
  const { slug } = useParams();
  if (!slug) {
    return (
      <>
        <PageHero title="Policies" lead="How CrowdGrid works, what we expect from everyone who uses it, and how we look after your data." />
        <div className="shell grid gap-3 py-8 sm:grid-cols-2">
          {POLICIES.map((p) => (
            <Link key={p.slug} to={`/policies/${p.slug}`} className="panel flex gap-3 p-5 hover:shadow-md">
              <FileText size={22} className="mt-0.5 shrink-0 text-blue" aria-hidden />
              <span>
                <span className="block text-lg font-bold">{p.title}</span>
                <span className="text-ink-soft">{p.lead}</span>
              </span>
            </Link>
          ))}
          <p className="text-sm text-ink-soft sm:col-span-2">Last updated {UPDATED}.</p>
        </div>
      </>
    );
  }
  const policy = POLICIES.find((p) => p.slug === slug);
  if (!policy) return <Navigate to="/policies" replace />;
  return (
    <>
      <PageHero title={policy.title} lead={policy.lead} />
      <div className="shell grid gap-8 py-8 lg:grid-cols-[16rem_1fr]">
        <PolicyNav current={policy.slug} />
        <article className="max-w-3xl space-y-7">
          <p className="text-sm text-ink-soft">Last updated {UPDATED}</p>
          {policy.sections.map((s) => <Section key={s.h} {...s} />)}
        </article>
      </div>
    </>
  );
}
