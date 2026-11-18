import { Context } from 'effect';

import type { GenerationRecord } from '@/features/generations/model/generation-record';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, Page } from '@/shared/model/ports';

export interface GenerationRepository {
  claim: (value: GenerationRecord) => Operation<boolean>;
  get: (ref: GenerationRef) => Operation<GenerationRecord | null>;
  list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  save: (value: GenerationRecord) => Operation<boolean>;
}

export class Generations extends Context.Service<Generations, GenerationRepository>()('Studio/Generations') {}
