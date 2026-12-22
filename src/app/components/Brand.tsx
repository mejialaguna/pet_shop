import Image from 'next/image';
import Link from 'next/link';

import paw from '../icon.svg';

export default function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <Image alt="" src={paw} width={40} height={40} />
      PetCare
    </Link>
  );
}
