import { Context } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import type { Operation } from '@/shared/model/ports';

export interface CompositionRepository {
  markSubmitted: (id: string, requestId: string, now: string) => Operation<void>;
  get: (id: string) => Operation<Composition | null>;
  save: (value: Composition) => Operation<void>;
  list: () => Operation<Composition[]>;
}
export class Compositions extends Context.Service<Compositions, CompositionRepository>()('Studio/Compositions') {}
