import { Context } from 'effect';

import type { BulkGeneration } from '@/features/generations/model/bulk-generation';
import type { Generation } from '@/features/generations/model/generation';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, Page } from '@/shared/model/ports';

export type GenerationRecord = Generation | BulkGeneration;
export interface GenerationRepository {
  get: (ref: GenerationRef) => Operation<GenerationRecord | null>;
  save: (value: GenerationRecord) => Operation<boolean>;
  claim: (value: GenerationRecord) => Operation<boolean>;
  list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
}
export class Generations extends Context.Service<Generations, GenerationRepository>()('Studio/Generations') {}
