import { Context } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import type { Operation } from '@/shared/model/ports';

export interface CompositionRepository {
  get: (id: string) => Operation<Composition | null>;
  list: () => Operation<readonly Composition[]>;
  markSubmitted: (id: string, requestId: string, now: string) => Operation<void>;
  save: (value: Composition) => Operation<void>;
}

export class Compositions extends Context.Service<Compositions, CompositionRepository>()('Studio/Compositions') {}
