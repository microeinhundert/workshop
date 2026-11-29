import { type ScriptedOperation, scriptedOperation } from '@studio/test-kit/shared/lib/scripted-operation.ts';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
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
export const scriptedGenerations = (records: UserDatabase): ScriptedGenerations => {
  const repository = new SqlGenerations(records);
  const claims = scriptedOperation(repository.claim);
  const saves = scriptedOperation(repository.save);

  return {
    claim: claims.run,
    claims,
    get: (ref) => {
      return repository.get(ref);
    },
    list: repository.list,
    listAll: repository.listAll,
    listGroups: repository.listGroups,
    listImages: repository.listImages,
    repository,
    save: saves.run,
    saveIfSubmitting: repository.saveIfSubmitting,
    saves,
  };
};
