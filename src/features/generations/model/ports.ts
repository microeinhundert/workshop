import { Context } from 'effect';

import type { GenerationRecord } from '@/features/generations/model/generation-record';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, Page } from '@/shared/model/ports';

export interface GenerationRepository {
  readonly claim: (value: GenerationRecord) => Operation<boolean>;
  readonly get: (ref: GenerationRef) => Operation<GenerationRecord | null>;
  readonly list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly save: (value: GenerationRecord) => Operation<boolean>;
}

export class Generations extends Context.Service<Generations, GenerationRepository>()('flux-person-compose-studio/features/generations/model/ports/Generations') {}
