import { describe, it } from '@effect/vitest';
import { DateTime, Option, Result, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { Generation } from '@/features/generations/model/generation';
import { GenerationGroup } from '@/features/generations/model/generation-group';
import { isListedRecord } from '@/features/generations/model/generation-record';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { refusedSave, requireWritten, SaveOutcomeSchema, WRITTEN } from '@/features/generations/model/save-outcome';
import { IdentifierSchema } from '@/shared/model/identity';

/**
 * When every record under test was created.
 */
const CREATED = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * The stored status of a record, or `null` when nothing is stored yet.
 */
const StoredStatus = Schema.NullOr(GenerationStatusSchema);

/**
 * An individual generation of request `request` in draft `draft` with the given status.
 */
const generation = (status: typeof GenerationStatusSchema.Type) => {
  return Generation.make({ created: CREATED, draft_id: IdentifierSchema.make('draft'), id: IdentifierSchema.make('request'), resolution: '2k', status });
};

/**
 * The record stored with the given status, or none when the status is `null`.
 */
const storedRecord = (status: typeof StoredStatus.Type) => {
  return Option.map(Option.fromNullOr(status), generation);
};

/**
 * A queued group of one member.
 */
const group = () => {
  return GenerationGroup.make({ created: CREATED, draft_id: IdentifierSchema.make('draft'), id: IdentifierSchema.make('group'), members: [IdentifierSchema.make('bgi_0')], status: 'Queued' });
};

describe('Record replacement', () => {
  it.prop('refuses exactly the saves that would revive a tombstone', { candidate: GenerationStatusSchema, stored: StoredStatus }, ({ candidate, stored }) => {
    const isRefused = Option.isSome(refusedSave(storedRecord(stored), generation(candidate)));

    return isRefused === (stored === 'Deleted' && candidate !== 'Deleted');
  });

  it('carries the tombstone that refused the save', () => {
    const tombstone = generation('Deleted');
    const refusal = refusedSave(Option.some(tombstone), generation('Ready'));

    expect(refusal).toStrictEqual(Option.some(SaveOutcomeSchema.cases.Deleted.make({ tombstone })));
  });

  it('fails a refused save as not found', () => {
    const outcome = SaveOutcomeSchema.cases.Deleted.make({ tombstone: generation('Deleted') });

    expect(Result.isFailure(requireWritten(outcome))).toBe(true);
  });

  it('accepts a written save', () => {
    expect(Result.isSuccess(requireWritten(WRITTEN))).toBe(true);
  });
});

describe('Record listings', () => {
  it.prop('lists an individual generation unless it is deleted', { status: GenerationStatusSchema }, ({ status }) => {
    return isListedRecord(generation(status)) === (status !== 'Deleted');
  });

  it('hides group members, which show through their group', () => {
    const member = Generation.make({
      batch_id: IdentifierSchema.make('group'),
      batch_index: 0,
      created: CREATED,
      draft_id: IdentifierSchema.make('draft'),
      id: IdentifierSchema.make('bgi_0'),
      resolution: '2k',
      status: 'Ready',
    });

    expect(isListedRecord(member)).toBe(false);
  });

  it('lists a live group', () => {
    expect(isListedRecord(group())).toBe(true);
  });

  it('hides a deleted group', () => {
    expect(isListedRecord(group().delete(CREATED))).toBe(false);
  });
});
