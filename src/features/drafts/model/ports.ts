import { Context, type DateTime } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import type { Operation } from '@/shared/model/ports';

export interface CompositionRepository {
  readonly get: (id: string) => Operation<Composition | null>;
  readonly list: () => Operation<readonly Composition[]>;
  readonly markSubmitted: (id: string, requestId: string, now: DateTime.Utc) => Operation<void>;
  readonly save: (value: Composition) => Operation<void>;
}

export class Compositions extends Context.Service<Compositions, CompositionRepository>()('flux-person-compose-studio/features/drafts/model/ports/Compositions') {}
