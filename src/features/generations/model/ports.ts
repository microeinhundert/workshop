import { Context } from 'effect';

import type { BulkGeneration } from '@/features/generations/model/bulk-generation';
import type { Generation } from '@/features/generations/model/generation';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, Page } from '@/shared/model/ports';

export type GenerationRecord = Generation | BulkGeneration;

export interface GenerationRepository {
  claim: (value: GenerationRecord) => Operation<boolean>;
  get: (ref: GenerationRef) => Operation<GenerationRecord | null>;
  list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  save: (value: GenerationRecord) => Operation<boolean>;
}

export class Generations extends Context.Service<Generations, GenerationRepository>()('Studio/Generations') {}
