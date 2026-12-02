import { Router } from '@effect/ui';
import { assert, describe, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { StudioAppProps } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { studioHydrationProps } from '#src/app/ui/studio-hydration-props.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * A Router at the given URL of the Studio routes.
 */
const routerAt = (url: string) => {
  return Router.memory({
    routes: StudioRoute,
    url,
  });
};

describe('Studio hydration props', () => {
  layer(routerAt('/actions/connection'))('with props shipped', (it) => {
    it.effect('hydrates with the props the server shipped with a rejected key', () => {
      return Effect.gen(function* () {
        const shipped = {
          rejection: 'The key was rejected.',
          route: StudioRoute.ConnectionAnswer(),
        };

        const encoded = yield* Schema.encodeEffect(Schema.toCodecJson(StudioAppProps))(shipped);

        const props = yield* studioHydrationProps({
          '~props': encoded,
        });

        assert.deepStrictEqual(props, shipped);
      });
    });
  });

  layer(routerAt('/groups'))('without props shipped', (it) => {
    it.effect('hydrates a state without props with the props of the URL', () => {
      return Effect.gen(function* () {
        const props = yield* studioHydrationProps({});

        assert.deepStrictEqual(props, {
          route: StudioRoute.Groups(),
        });
      });
    });
  });
});
