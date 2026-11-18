import { Context, Effect, Layer } from 'effect';

import { deleteItemOperation, deleteOperation, refreshMember } from '@/features/generations/lib/bulk-deletion';
import { pollOperation } from '@/features/generations/lib/bulk-polling';
import { BULK_PORTS, BULK_SERVICES, type BulkDependencies, loadBatch, loadMembers } from '@/features/generations/lib/bulk-records';
import { generateOperation } from '@/features/generations/lib/bulk-submission';
import { perCall } from '@/shared/lib/effects';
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
 * Builds the operation that refreshes the group a polled member belongs to.
 */
const refreshMemberOperation = (dependencies: BulkDependencies) => {
  return (ref: GenerationRef) => {
    return refreshMember(dependencies, ref);
  };
};

/**
 * Builds the group service from its dependencies; the request's repositories are resolved on every call.
 */
const make = Effect.gen(function* () {
  const services = yield* BULK_SERVICES;

  const dependencies = Effect.map(BULK_PORTS, (ports): BulkDependencies => {
    return { ...services, ...ports };
  });

  return {
    delete: perCall(dependencies, deleteOperation),
    deleteItem: perCall(dependencies, deleteItemOperation),
    generate: perCall(dependencies, generateOperation),
    poll: perCall(dependencies, pollOperation),
    refreshMember: perCall(dependencies, refreshMemberOperation),
    status: perCall(dependencies, statusOperation),
  };
});

/**
 * Submits, polls and deletes explicitly requested generation groups in bounded slices.
 */
export class BulkService extends Context.Service<BulkService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/bulk-service/BulkService') {
  static readonly layer = Layer.effect(BulkService, make);
}
