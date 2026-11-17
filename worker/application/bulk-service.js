import {
  BulkGeneration,
  MAX_BULK_COUNT,
  requireSubmissionScope,
  requireBulkCount,
  requireGenerationKind,
  requireMatchingBulkCount,
} from '../domain/bulk-generation.js';
import { Generation, isGenerationPending } from '../domain/generation.js';
import { GenerationRef } from '../domain/identity.js';
import { ValidationError } from '../domain/errors.js';
import {
  requireGeneration,
  requireVisibleGeneration,
  requireBflConnection,
} from './guards.js';

export const BULK_WORK_PER_CALL = 3;

function requirePollCursor(cursor) {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= MAX_BULK_COUNT)
    throw new ValidationError(
      `Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}`,
    );
}

/** Bounded submission/polling over stable, individually idempotent child jobs. */
export class BulkService {
  constructor(ports, access, drafts, generations) {
    this.ports = ports;
    this.access = access;
    this.drafts = drafts;
    this.generations = generations;
  }
  async load(ref, includeDeleted = false) {
    await this.access.composition(ref.draftId);
    const batch = requireGeneration(
      await this.ports.generations.get(ref),
      'Generation group not found',
    );
    requireGenerationKind(batch, true);
    if (!includeDeleted) requireVisibleGeneration(batch);
    return batch;
  }
  async jobs(batch) {
    return Promise.all(batch.members.map((ref) => this.ports.generations.get(ref)));
  }
  async project(batch) {
    const jobs = await this.jobs(batch);
    batch.observe(jobs);
    if ((await this.ports.generations.save(batch)) === false)
      requireVisibleGeneration(await this.load(batch.ref, true));
    return batch.detail(jobs);
  }
  async status(ref) {
    const batch = await this.load(ref);
    return batch.detail(await this.jobs(batch));
  }
  async generate(ref, count) {
    requireBulkCount(count);
    requireSubmissionScope(ref);
    const composition = await this.access.composition(ref.draftId);
    let batch = await this.ports.generations.get(ref);
    if (!batch) {
      // Verify all inputs before reserving membership; creation alone is not paid.
      composition.generationInput();
      await this.drafts.loadReferences(composition.references);
      requireBflConnection(
        await this.ports.credentials.get(),
        'Connect BFL on the private setup page first',
      );
      const candidate = BulkGeneration.create(
        ref,
        composition,
        count,
        this.ports.ids,
        this.ports.now(),
      );
      await this.ports.generations.claim(candidate);
      batch = requireGeneration(await this.ports.generations.get(ref));
    }
    requireGenerationKind(batch, true);
    requireMatchingBulkCount(batch, count);
    requireVisibleGeneration(batch);
    const jobs = await this.jobs(batch);
    const queued = batch.members
      .map((member, index) => ({ member, index }))
      .filter(({ index }) => !jobs[index])
      .slice(0, BULK_WORK_PER_CALL);
    for (const { member, index } of queued) {
      await this.load(ref); // A deleted group cannot start remaining slots.
      await this.generations.generate(member, {
        composition: batch.composition,
        id: ref.requestId,
        index: index + 1,
      });
    }
    return this.project(batch);
  }
  async poll(ref, cursor = 0) {
    requirePollCursor(cursor);
    const batch = await this.load(ref);
    const jobs = await this.jobs(batch);
    const indices = Array.from(
      { length: batch.count },
      (_, offset) => (cursor + offset) % batch.count,
    );
    const selected = indices
      .filter((index) => isGenerationPending(jobs[index]?.toJSON().status))
      .slice(0, BULK_WORK_PER_CALL);
    const errors = [];
    for (const index of selected) {
      try {
        await this.generations.poll(batch.members[index], 5000);
      } catch (error) {
        errors.push({ index: index + 1, message: error.message });
      }
    }
    return {
      ...(await this.project(batch)),
      poll_errors: errors,
      next_poll_cursor: selected.length ? (selected.at(-1) + 1) % batch.count : 0,
    };
  }
  async refreshMember(ref) {
    const job = await this.ports.generations.get(ref);
    const id = job?.toJSON().batch_id;
    if (!id) return;
    const batch = await this.load(new GenerationRef(ref.draftId, id), true);
    if (!batch.deleted) await this.project(batch);
  }
  async deleteItem(ref) {
    const result = await this.generations.deleteGeneration(ref);
    await this.refreshMember(ref);
    return result;
  }
  async delete(ref) {
    const batch = await this.load(ref, true);
    batch.delete(this.ports.now());
    await this.ports.generations.save(batch);
    for (const [index, member] of batch.members.entries()) {
      const job = await this.ports.generations.get(member);
      if (job) await this.generations.deleteGeneration(member);
      else {
        await this.ports.generations.save(
          new Generation({
            id: member.requestId,
            draft_id: member.draftId,
            status: 'Deleted',
            batch_id: ref.requestId,
            batch_index: index + 1,
            deleted_at: this.ports.now(),
          }),
        );
        await this.ports.results.remove(member);
      }
    }
    return {
      ...ref.toJSON(),
      kind: 'bulk',
      status: 'Deleted',
      deleted: true,
      count: batch.count,
    };
  }
}
