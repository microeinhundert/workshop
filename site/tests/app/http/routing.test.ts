import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Request routing', () => {
  it.effect('opens the generations gallery at the Studio root', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      const page = yield* responseText(response);
      expect(page).toMatch(/id="grid"/u);
    });
  });

  it.effect('answers an unknown path with a plain-text 404', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/unknown/path');
      const text = yield* responseText(response);
      expect([response.status, text]).toStrictEqual([404, 'Not found']);
    });
  });

  it.effect('rejects a malformed forwarded user id as invalid input', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations', { user: '../alice' })).status).toBe(400);
    });
  });
});
