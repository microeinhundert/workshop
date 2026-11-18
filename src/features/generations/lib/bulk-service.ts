import { Context, Effect, Layer } from 'effect';

import { deleteItemOperation, deleteOperation, refreshMember } from '@/features/generations/lib/bulk-deletion';
import { pollOperation } from '@/features/generations/lib/bulk-polling';
import { type BulkDependencies, loadBatch, loadBulkDependencies, loadMembers } from '@/features/generations/lib/bulk-records';
import { generateOperation } from '@/features/generations/lib/bulk-submission';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Builds the operation that reports a group's current state without contacting BFL.
 */
const statusOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.status')(function* (ref: GenerationRef) {
    const batch = yield* loadBatch(dependencies, ref);
    const jobs = yield* loadMembers(dependencies, batch);

    return batch.detail(jobs);
  });
};

/**
 * Builds the group service from its dependencies.
 */
const make = Effect.gen(function* () {
  const dependencies = yield* loadBulkDependencies;

  return {
    delete: deleteOperation(dependencies),
    deleteItem: deleteItemOperation(dependencies),
    generate: generateOperation(dependencies),
    poll: pollOperation(dependencies),
    refreshMember: (ref: GenerationRef) => {
      return refreshMember(dependencies, ref);
    },
    status: statusOperation(dependencies),
  };
});

/**
 * Submits, polls and deletes explicitly requested generation groups in bounded slices.
 */
export class BulkService extends Context.Service<BulkService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/bulk-service/BulkService') {
  static readonly layer = Layer.effect(BulkService, make);
}
