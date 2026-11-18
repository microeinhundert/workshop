import { Context, Effect, Layer } from 'effect';

import { requireComposition } from '@/features/drafts/lib/guards';
import { Compositions } from '@/features/drafts/model/ports';
import { domain } from '@/shared/lib/effects';

const make = Effect.gen(function* () {
  const compositions = yield* Compositions;

  const composition = Effect.fn('DraftAccess.composition')(function* (id: string) {
    const found = yield* compositions.get(id);
    return yield* domain(() => {
      return requireComposition(found);
    });
  });

  return { composition };
});

export class DraftAccess extends Context.Service<DraftAccess, Effect.Success<typeof make>>()('Studio/DraftAccess') {
  static readonly layer = Layer.effect(DraftAccess, make);
}
