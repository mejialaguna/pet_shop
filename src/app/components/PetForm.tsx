import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { Pet } from '@/interfaces/Pet';
import { petFormSchema, TPetForm } from '@/lib/validations';

interface Props {
  pet?: Pet;
  pending: boolean;
  onSave: (data: TPetForm) => Promise<void>;
}

export default function PetForm({ pet, pending, onSave }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TPetForm>({
    resolver: zodResolver(petFormSchema),
    defaultValues: pet,
  });
  return (
    <form className="fields" noValidate onSubmit={handleSubmit(onSave)}>
      <div className="grid grid-cols-[1fr_7rem] gap-4">
        <label>
          Pet name
          <input {...register('name')} placeholder="Milo" />
          {errors.name && <small role="alert">{errors.name.message}</small>}
        </label>
        <label>
          Age (years)
          <input
            type="number"
            min="0.01"
            step="any"
            inputMode="decimal"
            {...register('age')}
            placeholder="2.5"
          />
          {errors.age && <small role="alert">{errors.age.message}</small>}
        </label>
      </div>
      <label>
        Owner name
        <input {...register('ownerName')} placeholder="Jamie Green" />
        {errors.ownerName && <small role="alert">{errors.ownerName.message}</small>}
      </label>
      <label>
        Photo URL (optional)
        <input type="url" placeholder="https://" {...register('imageUrl')} />
        {errors.imageUrl && <small role="alert">{errors.imageUrl.message}</small>}
      </label>
      <label>
        Care notes
        <textarea rows={3} placeholder="Meals, routines, or special instructions" {...register('notes')} />
        {errors.notes && <small role="alert">{errors.notes.message}</small>}
      </label>
      <button disabled={pending} type="submit" className="btn">
        {pending ? 'Saving…' : pet ? 'Save changes' : 'Check in pet'}
      </button>
    </form>
  );
}
