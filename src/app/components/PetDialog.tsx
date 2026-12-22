'use client';

import { useState } from 'react';
import { FiEdit2, FiLogIn, FiLogOut, FiPlus } from 'react-icons/fi';

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { Guest, PetActions, PetResult } from '@/interfaces/Pet';

import PetForm from './PetForm';

type Props = PetActions & { onSuccess: (id: string) => void } & (
    | { mode: 'add'; pet?: never }
    | { mode: 'edit' | 'checkout' | 'checkin'; pet: Guest }
  );

export default function PetDialog({ mode, pet, save, visit, onSuccess }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const arriving = mode === 'checkin';
  const removing = mode === 'checkout';
  const label = arriving ? 'Check in again' : removing ? 'Check out' : pet ? 'Edit' : 'Check in';
  const Icon = arriving ? FiLogIn : removing ? FiLogOut : pet ? FiEdit2 : FiPlus;

  async function submit(action: () => Promise<PetResult>) {
    setError('');
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      onSuccess(result.id);
      toast({
        description: removing ? 'Pet checked out.' : mode === 'edit' ? 'Profile updated.' : 'Pet checked in.',
      });
    } catch {
      setError('Could not save changes. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!pending) {
          setOpen(value);
          setError('');
        }
      }}
    >
      <DialogTrigger className={pet && !arriving ? 'btn bordered' : 'btn'}>
        <Icon />
        {label}
      </DialogTrigger>
      <DialogContent className="pet-dialog">
        <DialogTitle>
          {arriving
            ? 'Check in ' + pet.name + '?'
            : removing
              ? 'Check out ' + pet.name + '?'
              : pet
                ? 'Edit pet profile'
                : 'Check in a pet'}
        </DialogTitle>
        <DialogDescription>
          {arriving
            ? 'Start a new visit for ' + pet.name + ' with owner ' + pet.ownerName + '?'
            : removing
              ? 'End this visit and keep the profile, care notes, and history in All pets.'
              : 'Enter the guest’s details and care instructions.'}
        </DialogDescription>
        {removing || arriving ? (
          <div className="flex flex-wrap gap-3">
            <button className="btn bordered" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn"
              disabled={pending}
              onClick={() => submit(() => visit(pet.id, pet.revision, mode))}
            >
              {pending ? 'Saving…' : arriving ? 'Confirm check-in' : 'Confirm checkout'}
            </button>
          </div>
        ) : (
          <PetForm
            pet={pet}
            pending={pending}
            onSave={(data) => submit(() => save(data, pet?.id, pet?.revision))}
          />
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
