import { type ScriptedOperation, scriptedOperation } from '@studio/test-kit/scripted-operation.ts';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * The production generation repository with its writes scripted: a test can run an action around a claim or save,
 * while the stored records follow the repository's own rules.
 */
export interface ScriptedGenerations extends GenerationRepository {
  readonly claims: ScriptedOperation<readonly [GenerationRecord], Operation<boolean>>;
  readonly repository: SqlGenerations;
  readonly saves: ScriptedOperation<readonly [GenerationRecord], Operation<SaveOutcome>>;
}

/**
 * The repository operations a scripted repository passes through to the production repository unchanged.
 */
const passedThrough = (repository: SqlGenerations): Omit<GenerationRepository, 'claim' | 'save'> => {
  return {
    favorite: (ref, now) => {
      return repository.favorite(ref, now);
    },
    get: (ref) => {
      return repository.get(ref);
    },
    list: repository.list,
    listAll: repository.listAll,
    listFavorites: (cursor) => {
      return repository.listFavorites(cursor);
    },
    members: (group) => {
      return repository.members(group);
    },
    startGroup: (original, group) => {
      return repository.startGroup(original, group);
    },
    unfavorite: (ref) => {
      return repository.unfavorite(ref);
    },
  };
};

/**
 * The given user's SQL generation repository whose claims and saves run through scripted operations.
 */
export const scriptedGenerations = (database: RecordDatabase, userId: string): ScriptedGenerations => {
  const repository = new SqlGenerations(database, userId);
  const claims = scriptedOperation(repository.claim);
  const saves = scriptedOperation(repository.save);

  return {
    ...passedThrough(repository),
    claim: claims.run,
    claims,
    repository,
    save: saves.run,
    saves,
  };
};
