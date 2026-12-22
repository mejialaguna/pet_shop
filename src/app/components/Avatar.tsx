import Image from 'next/image';
import { useState } from 'react';
import { PiPawPrintFill } from 'react-icons/pi';

import { Pet } from '@/interfaces/Pet';

import milo from '../../../public/milo.webp';

export default function Avatar({ pet }: { pet: Pet }) {
  const [failed, setFailed] = useState('');
  const photo = pet.imageUrl || (pet.id === 'milo' ? milo.src : '');
  return (
    <span className="avatar">
      {photo && photo !== failed ? (
        <Image
          unoptimized
          src={photo}
          width={96}
          height={96}
          alt=""
          onError={() => setFailed(photo)}
          referrerPolicy="no-referrer"
        />
      ) : (
        <PiPawPrintFill />
      )}
    </span>
  );
}
