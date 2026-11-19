import { layer } from '@effect/vitest';
import { Effect, MutableRef, Option } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { expect, vi } from 'vite-plus/test';

import { generationDeletion } from '@/features/generations/model/deletion-target';
import { closeUnlessBusy, confirmDeletion, type DeletionProgress, IDLE } from '@/features/generations/ui/deletion-programs';

/**
 * The generation a deletion is confirmed for.
 */
const TARGET = generationDeletion({ draft_id: 'draft', request_id: 'job' });

/**
 * A program that records in a reference that it ran.
 */
const recording = (ran: MutableRef.MutableRef<boolean>) => {
  return Effect.sync(() => {
    MutableRef.set(ran, true);
  });
};

/**
 * Runs a program against a dialog progress atom starting from the given progress, and reads the progress it left.
 */
const withProgress = Effect.fnUntraced(function* (start: DeletionProgress, program: (progress: Atom.Writable<DeletionProgress>) => Effect.Effect<void, never, AtomRegistry.AtomRegistry>) {
  const progress = Atom.make(start).pipe(Atom.keepAlive);
  yield* program(progress);

  return yield* Atom.get(progress);
});

layer(AtomRegistry.layer, { buildPerTest: true })('Closing the deletion dialog', (it) => {
  it.effect.each([
    { closes: false, start: { busy: true, error: '' } },
    { closes: true, start: IDLE },
  ])('closes the dialog: $closes, while its progress is $start', ({ closes, start }) => {
    return Effect.gen(function* () {
      const closed = MutableRef.make(false);

      yield* withProgress(start, (progress) => {
        return closeUnlessBusy(progress, recording(closed));
      });

      expect(MutableRef.get(closed)).toBe(closes);
    });
  });
});

layer(AtomRegistry.layer, { buildPerTest: true })('Confirming a deletion', (it) => {
  it.effect('does nothing without a chosen target', () => {
    return Effect.gen(function* () {
      const deleted = MutableRef.make(false);

      const progress = yield* withProgress(IDLE, (dialog) => {
        return confirmDeletion(Option.none(), dialog, () => {
          return recording(deleted);
        });
      });

      expect([progress, MutableRef.get(deleted)]).toStrictEqual([IDLE, false]);
    });
  });

  it.effect('keeps the dialog open with the reason when the request fails', () => {
    return Effect.gen(function* () {
      const deleted = MutableRef.make(false);
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));

      const progress = yield* withProgress(IDLE, (dialog) => {
        return confirmDeletion(Option.some(TARGET), dialog, () => {
          return recording(deleted);
        });
      });

      expect([progress, MutableRef.get(deleted)]).toStrictEqual([{ busy: false, error: 'Could not update Studio. Check your connection and try again.' }, false]);
    });
  });
});
