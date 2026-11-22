import { type ScriptedOperation, scriptedOperation } from '@studio/test-kit/scripted-operation.ts';
import type { SqlClient } from 'effect/sql/SqlClient';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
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
 * The given user's SQL generation repository whose claims and saves run through scripted operations.
 */
export const scriptedGenerations = (sql: SqlClient, userId: string): ScriptedGenerations => {
  const repository = new SqlGenerations(sql, userId);
  const claims = scriptedOperation(repository.claim);
  const saves = scriptedOperation(repository.save);

  return {
    claim: claims.run,
    claims,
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
    repository,
    save: saves.run,
    saves,
    unfavorite: (ref) => {
      return repository.unfavorite(ref);
    },
  };
};
