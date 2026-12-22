import Image from 'next/image';
import { FiCheck } from 'react-icons/fi';

import milo from '../../../public/milo.webp';

// Only the landing page preloads the picture. Elsewhere small screens hide it, and a lazy image is not fetched then.
export default function Portrait({ hero = false }: { hero?: boolean }) {
  return (
    <div className="portrait">
      <div className="portrait-cutout">
        <Image
          priority={hero}
          unoptimized
          src={milo}
          alt="A smiling golden retriever wearing a purple bandana"
        />
      </div>
      <svg
        className="doodles"
        viewBox="0 0 600 530"
        fill="none"
        aria-hidden="true"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M95 103Q80 85 63 79 M120 85L106 45 M147 75Q148 59 154 47"
          stroke="currentColor"
          strokeWidth="7"
        />
        <path
          d="M507 131C508 102 495 66 515 60C528 56 536 74 535 90C566 43 595 89 555 107Q521 120 507 131Z"
          fill="#ff966f"
          stroke="currentColor"
          strokeWidth="4.5"
        />
        <path
          d="M447 435C522 452 571 368 531 370C489 372 534 467 597 386"
          stroke="currentColor"
          strokeWidth="3.3"
          strokeDasharray="8 10"
        />
        <path d="M584 385L598 383L599 398" stroke="currentColor" strokeWidth="3.5" />
      </svg>
      {hero && (
        <div className="checkin-sticker">
          <span>
            <FiCheck strokeWidth={3} />
          </span>
          <div>
            <strong>Milo checked in</strong>
            <small>Today, 8:30 AM</small>
          </div>
        </div>
      )}
    </div>
  );
}
