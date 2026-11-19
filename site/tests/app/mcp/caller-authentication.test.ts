import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('MCP caller authentication', () => {
  it.effect('rejects a tool request without a signed-in user', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.toolError('compose_create', {}, null)).message).toBe('Sign in to your private Studio to continue');
    });
  });

  it.effect('rejects access to another user’s draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      expect((yield* fixture.toolError('compose_read', { draft_id: draft.id }, 'bob')).message).toBe('Composition not found');
    });
  });
});
