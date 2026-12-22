'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { FiArrowUp, FiCheck, FiChevronRight, FiLoader, FiMinus, FiX } from 'react-icons/fi';
import { PiPawPrintFill, PiSparkleFill } from 'react-icons/pi';

import { askPaw, conversation, resolvePaw } from '@/actions/assistant';
import { Guest } from '@/interfaces/Pet';
import { isHere } from '@/lib/pets';

import Avatar from './Avatar';

type Turn = Awaited<ReturnType<typeof conversation>>['entries'][number];
interface Props {
  pets: Guest[];
  onSelect: (id: string) => void;
}

export default function PawAssistant({ pets, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [entries, setEntries] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [model, setModel] = useState<string | null>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [older, setOlder] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const previousHeight = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const minimize = useRef<HTMLButtonElement>(null);
  const last = entries.at(-1);
  const suggestions = ['Who’s here?', 'Today’s summary', 'Dietary restrictions', 'Check in a pet'];
  const progress =
    busy === 'asking' ? 'Checking your request…' : busy === 'saving' ? 'Saving…' : busy ? 'Loading…' : '';
  const byId = new Map(pets.map((p) => [p.id, p]));

  useEffect(() => {
    if (open && !minimized && busy !== 'older') {
      const frame = requestAnimationFrame(() => {
        if (feed.current) {
          feed.current.scrollTop = last ? feed.current.scrollHeight - previousHeight.current : 0;
          previousHeight.current = 0;
        }
        const focus = document.activeElement;
        // A pressed button is disabled while busy, which drops its focus. Small screens keep the keyboard closed.
        if (!busy && (focus === panel.current || focus === document.body)) {
          const target = window.innerWidth > 720 ? input.current : panel.current;
          target?.focus({ preventScroll: true });
        }
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [open, minimized, last, busy, error]);

  function move(x: number, y: number) {
    panel.current?.style.setProperty('--paw-x', x + 'px');
    panel.current?.style.setProperty('--paw-y', y + 'px');
  }

  async function load(previous = false) {
    if (previous && feed.current) previousHeight.current = feed.current.scrollHeight - feed.current.scrollTop;
    setBusy(previous ? 'older' : 'loading');
    setError('');
    try {
      const result = await conversation(previous ? entries[0]?.id : undefined);
      setModel(result.model);
      setOlder(result.entries.length === 30);
      setEntries((old) => (previous ? [...result.entries, ...old] : result.entries));
    } catch {
      setError('Cannot load messages. Reopen Paw Assistant to try again.');
    } finally {
      setBusy('');
    }
  }

  async function send(value: string) {
    const prompt = value.trim();
    if (!prompt || busy) return;
    setBusy('asking');
    setText(prompt);
    setError('');
    setAnnouncement('');
    try {
      const result = await askPaw(prompt, Intl.DateTimeFormat().resolvedOptions().timeZone, last?.id);
      if ('error' in result) {
        setError(result.error);
        return;
      }
      setEntries((old) => [
        ...old.map((t) =>
          t.id === last?.id && ['draft', 'pending'].includes(t.status)
            ? { ...t, status: t.status === 'draft' ? 'answered' : 'cancelled' }
            : t
        ),
        result,
      ]);
      setText('');
      setAnnouncement(result.answer);
      if (result.status === 'saved') onSelect(result.petIds[0]);
    } catch {
      setError('Message failed. Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function decide(id: string, confirmed: boolean) {
    setBusy('saving');
    setError('');
    setAnnouncement('');
    try {
      const result = await resolvePaw(id, confirmed);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setEntries((old) =>
        old.map((t) =>
          t.id === id
            ? {
                ...t,
                status: confirmed ? 'confirmed' : 'cancelled',
                petIds: result.id ? [result.id] : t.petIds,
              }
            : t
        )
      );
      setAnnouncement(confirmed ? 'Checkout saved.' : 'Cancelled. No changes.');
      if (result.id) onSelect(result.id);
    } catch {
      setError('Unable to finish. Reopen the chat to check the result.');
    } finally {
      setBusy('');
    }
  }

  return (
    <Dialog.Root
      modal={false}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setMinimized(false);
        if (next && !busy) void load();
      }}
    >
      <Dialog.Trigger className="paw-launch" aria-label="Paw Assistant">
        <PiPawPrintFill />
        <span>Paw Assistant</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          ref={panel}
          className="paw-panel"
          data-minimized={minimized}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            panel.current?.focus({ preventScroll: true });
          }}
        >
          <header
            tabIndex={0}
            title="Drag or use the arrow keys to move"
            aria-label="Move Paw Assistant with arrow keys"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
              const rect = panel.current!.getBoundingClientRect();
              drag.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId)) {
                move(e.clientX - drag.current.x, e.clientY - drag.current.y);
              }
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget || !e.key.startsWith('Arrow')) return;
              e.preventDefault();
              const { left, top } = panel.current!.getBoundingClientRect();
              const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
              const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
              move(left + dx * 32, top + dy * 32);
            }}
          >
            <span className="paw-mark">
              <PiPawPrintFill />
            </span>
            <div>
              <Dialog.Title>Paw Assistant</Dialog.Title>
              <Dialog.Description>
                {busy === 'loading' ? (
                  'Loading…'
                ) : model ? (
                  <span className="paw-model">
                    <PiSparkleFill aria-hidden="true" />
                    Luna 
                  </span>
                ) : model === null ? (
                  'Local mode'
                ) : (
                  'Not connected'
                )}
              </Dialog.Description>
            </div>
            <button
              ref={minimize}
              aria-label={minimized ? 'Restore assistant' : 'Minimize assistant'}
              title={minimized ? 'Restore' : 'Minimize'}
              aria-expanded={!minimized}
              onClick={() => setMinimized(!minimized)}
            >
              {minimized ? <FiArrowUp /> : <FiMinus />}
            </button>
            <Dialog.Close aria-label="Close assistant" title="Close">
              <FiX />
            </Dialog.Close>
          </header>
          {/* The feed holds saved messages, so only this block is read out as things happen. */}
          <div className="sr-only">
            <p role="status">{progress || announcement}</p>
            <p role="alert">{error}</p>
          </div>
          <div className="paw-feed" ref={feed} role="log" aria-live="off" aria-label="Conversation">
            {older && (
              <button className="older" disabled={!!busy} onClick={() => load(true)}>
                Earlier messages
              </button>
            )}
            {!entries.length && !busy && (
              <section className="paw-welcome">
                <h3>How can I help?</h3>
                <p>
                  Ask about a pet or update their profile. I save edits and check-ins right away and ask
                  before checkout.
                </p>
                <div className="suggestions">
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => send(s)}>
                      {s}
                      <FiChevronRight />
                    </button>
                  ))}
                </div>
                {pets[0] && (
                  <button className="pet-prompt" onClick={() => send('Tell me about ' + pets[0].name)}>
                    <Avatar pet={pets[0]} />
                    Tell me about {pets[0].name}
                    <FiChevronRight />
                  </button>
                )}
              </section>
            )}
            {entries.map((turn) => (
              <div key={turn.id} className="exchange">
                <p className="paw-query">{turn.prompt}</p>
                <div className="paw-answer">
                  <p>{turn.answer}</p>
                  {turn.petIds.map((id) => {
                    const pet = byId.get(id);
                    return pet ? (
                      <button
                        key={id}
                        className="pet-prompt"
                        disabled={!!busy}
                        onClick={() => {
                          onSelect(id);
                          if (window.innerWidth <= 720) {
                            setMinimized(true);
                            minimize.current?.focus();
                          }
                        }}
                      >
                        <Avatar pet={pet} />
                        <span>
                          <strong>{pet.name}</strong>
                          <small>
                            {pet.ownerName} · {isHere(pet) ? 'Checked in' : 'Checked out'}
                          </small>
                        </span>
                        <FiChevronRight />
                      </button>
                    ) : null;
                  })}
                  {['confirmed', 'saved'].includes(turn.status) && (
                    <strong className="paw-success">
                      <FiCheck /> Saved
                    </strong>
                  )}
                  {turn.status === 'cancelled' && <small>Cancelled · No changes</small>}
                  {turn.id === last?.id && ['pending', 'draft'].includes(turn.status) && (
                    <div className="paw-review">
                      {turn.status === 'pending' && (
                        <button disabled={!!busy} onClick={() => decide(turn.id, true)}>
                          Confirm checkout
                        </button>
                      )}
                      <button disabled={!!busy} onClick={() => decide(turn.id, false)}>
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <p className="paw-thinking">
                <FiLoader className="animate-spin" />
                {progress}
              </p>
            )}
            {error && <p className="error">{error}</p>}
          </div>
          <footer>
            {!!entries.length && !['draft', 'pending'].includes(last?.status ?? '') && (
              <div className="quick-asks">
                {suggestions.slice(0, 2).map((s) => (
                  <button key={s} disabled={!!busy} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {last?.status === 'pending' && <small>Sending a new message cancels this checkout.</small>}
            <form
              method="post"
              onSubmit={(e) => {
                e.preventDefault();
                void send(text);
              }}
            >
              <textarea
                ref={input}
                aria-label="Message Paw Assistant"
                placeholder={last?.status === 'draft' ? 'Reply with the details…' : 'Ask about a pet…'}
                rows={2}
                maxLength={1200}
                value={text}
                readOnly={!!busy}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send(text);
                  }
                }}
              />
              <button aria-label="Send message" disabled={!!busy || !text.trim()}>
                <FiArrowUp />
              </button>
            </form>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
