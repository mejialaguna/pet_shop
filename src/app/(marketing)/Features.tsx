import { PiPawPrintFill } from 'react-icons/pi';

const features = [
  {
    title: 'Pet profiles',
    description: 'Keep photos, ages, and owner details together for every guest.',
    art: (
      <g transform="rotate(-9 40 40)">
        <rect x="7" y="17" width="64" height="48" rx="8" fill="#af93fb" />
        <rect x="11" y="13" width="64" height="48" rx="8" fill="#fffdf8" />
        <circle cx="30" cy="37" r="13" fill="#cfbaff" />
        <PiPawPrintFill x="20" y="27" width="20" height="20" stroke="none" />
        <path d="M50 31h15m-15 9h10m-10 9h14" />
      </g>
    ),
  },
  {
    title: 'Easy check-ins',
    description: 'See who’s here at a glance, from morning drop-off to pickup.',
    art: (
      <g transform="rotate(8 40 40)">
        <rect x="12" y="11" width="49" height="60" rx="7" fill="#ff9466" />
        <rect x="18" y="17" width="37" height="48" rx="3" fill="#fffdf8" />
        <rect x="26" y="6" width="21" height="13" rx="4" fill="#ffca8c" />
        <path d="M26 31h20M26 41h15M26 51h7" />
        <circle cx="58" cy="52" r="16" fill="#ffb58b" />
        <path d="m51 52 5 5 9-11" />
      </g>
    ),
  },
  {
    title: 'Care notes',
    description: 'Record feeding routines, favorite games, and special instructions.',
    art: (
      <g transform="rotate(-7 40 40)">
        <rect x="11" y="12" width="46" height="57" rx="6" fill="#7cd5ad" />
        <rect x="15" y="9" width="46" height="56" rx="5" fill="#fffdf8" />
        <path d="M10 20h10m-10 11h10m-10 11h10m-10 11h10M29 44h14m-14 9h8" />
        <path d="M38 36C14 21 35 14 38 24C42 14 61 21 38 36Z" fill="#70d4ac" />
        <path d="m42 57 4-12 23-24q4-4 8 0t0 7L54 53Z" fill="#8bdeb9" />
        <path d="m46 45 8 8m10-26 8 7" />
      </g>
    ),
  },
];

export default function Features() {
  return (
    <section className="features" id="features" aria-label="Features">
      {features.map(({ title, description, art }) => (
        <article key={title}>
          <svg
            width="74"
            viewBox="0 0 84 80"
            stroke="currentColor"
            strokeWidth="2.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            aria-hidden="true"
          >
            {art}
          </svg>
          <h2>{title}</h2>
          <p>{description}</p>
        </article>
      ))}
    </section>
  );
}
