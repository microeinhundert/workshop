import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Context, Effect, Layer, Path, pipe, String } from 'effect';
import { HttpRouter, HttpStaticServer } from 'effect/http';

import { buildStorybook } from '#src/app/cli/build.ts';

/**
 * The path the built Storybook of the fixtures is served below, as deep as the site serves one.
 */
export const FIXTURE_PATH = '/fixture-base/storybook';

/**
 * The folder of the repository of the fixtures, which holds two contributors.
 */
export const FIXTURE_REPOSITORY = `${pipe(import.meta.dirname, String.split('/'), Array.dropRight(1), Array.join('/'))}/fixtures/repository`;

/**
 * Where the pages of a built Storybook are.
 */
interface BuiltStorybook {
  /**
   * The folder of the pages.
   */
  readonly pages: string;
}

/**
 * The Storybook that shows the stories of both contributors of the fixtures, built.
 */
export class FixtureStorybook extends Context.Service<FixtureStorybook, BuiltStorybook>()('@microeinhundert/storybook/tests/helpers/fixture-storybook/FixtureStorybook') {}

/**
 * Builds the Storybook of the fixtures into a temporary folder.
 */
const built = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const pages = path.join(folder, 'pages');

  yield* buildStorybook({
    host: path.resolve(import.meta.dirname, '..', 'fixtures', 'host'),
    pages,
    root: FIXTURE_REPOSITORY,
  });

  return {
    pages,
  };
});

/**
 * The built Storybook of the fixtures, served as files below {@link FIXTURE_PATH}.
 */
export const fixtureStorybookLayer = Layer.unwrap(
  Effect.gen(function* () {
    const { pages } = yield* FixtureStorybook;

    return HttpRouter.serve(
      HttpStaticServer.layer({
        prefix: FIXTURE_PATH,
        root: pages,
      }),
      {
        disableListenLog: true,
        disableLogger: true,
      },
    );
  }),
).pipe(Layer.provideMerge(Layer.effect(FixtureStorybook, built)), Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(NodeServices.layer));
