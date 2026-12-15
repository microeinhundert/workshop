import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';

/**
 * Matches the save of a generation whose result was downloaded.
 */
export const isReadyRecord = (record: GenerationRecord) => {
  return record.status === 'Ready';
};
