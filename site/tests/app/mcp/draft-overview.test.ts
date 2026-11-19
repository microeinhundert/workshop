import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Draft overview', () => {
  it.effect('lists each draft with whether its person and scene are attached', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      const { structuredContent } = yield* fixture.call('compose_status');
      expect(structuredContent).toMatchObject({ drafts: [{ has_person: false, has_scene: false, id: draft.id }] });
    });
  });
});
