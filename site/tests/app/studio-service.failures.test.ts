import { layer } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { generationRef } from '#tests/helpers/addresses.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application.ts';
import { CompositionService } from '@/app/studio-service';
import type { CredentialVault } from '@/shared/model/credential-vault';
import { GenerationNotReadyError, MissingReferenceError } from '@/shared/model/domain-errors';
import { ConnectionRequiredError, NotFoundError, ResultUnavailableError } from '@/shared/model/errors';

layer(applicationLayer, { buildPerTest: true })('Typed use case failures', (it) => {
  it.effect('identifies a missing draft as a resource lookup failure', () => {
    return Effect.gen(function* () {
      const app = yield* CompositionService;
      const failure = yield* Effect.flip(app.read('missing'));
      assertInstanceOf(failure, NotFoundError);
    });
  });

  it.effect('identifies missing composition images as a reference failure', () => {
    return Effect.gen(function* () {
      const app = yield* CompositionService;
      const draft = yield* app.create();
      const failure = yield* Effect.flip(app.generate(generationRef(draft.id, 'request')));
      assertInstanceOf(failure, MissingReferenceError);
    });
  });

  it.effect('identifies an unfinished generation as a state failure', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      const failure = yield* Effect.flip(app.result(ref));
      assertInstanceOf(failure, GenerationNotReadyError);
    });
  });

  it.effect('identifies a missing BFL connection before submission', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const credentials: CredentialVault = fixture.ports.credentials;
      vi.spyOn(credentials, 'get', 'get').mockReturnValue(Effect.succeedNone);
      const { app, ref } = yield* prepared;
      const failure = yield* Effect.flip(app.generate(ref));
      assertInstanceOf(failure, ConnectionRequiredError);
    });
  });

  it.effect('identifies a missing stored result separately from generation state', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      vi.spyOn(fixture.ports.results, 'head').mockReturnValue(Effect.succeedNone);
      const failure = yield* Effect.flip(app.result(ref));
      assertInstanceOf(failure, ResultUnavailableError);
    });
  });
});
