import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { mapLook, type Scheme } from '@microeinhundert/flow-map/image';
import { Array, ByteSize, Context, Duration, Effect, FileSystem, Layer, Path, pipe, String } from 'effect';
import sharp from 'sharp';
import { build } from 'vite-plus';

/**
 * How many letters of the page Claude reads for the names of its pictures.
 */
const READ_START = 8192;

/**
 * The most bytes a picture may hold.
 */
const LARGEST_PICTURE = 1_000_000;

/**
 * How long the build of the page may take: about ten times what it does, for a machine at work.
 */
const BUILD_TIMEOUT = Duration.seconds(20);

/**
 * Where the built page lies.
 */
interface PageFolder {
  readonly folder: string;
}

/**
 * The page as it is uploaded, built once for the suite.
 */
class BuiltPage extends Context.Service<BuiltPage, PageFolder>()('@microeinhundert/owner-dashboard-page/tests/app/vite/preview-picture-plugin.test/BuiltPage') {}

/**
 * Builds the page into a folder that goes with the suite.
 */
const buildPage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.promise(() => {
    return build({
      build: {
        emptyOutDir: true,
        outDir: folder,
      },
      logLevel: 'silent',
      root: path.join(import.meta.dirname, '../../..'),
    });
  });

  return {
    folder,
  };
});

/**
 * The colour of one pixel, as a stylesheet writes it.
 */
const colorAt = Effect.fnUntraced(function* (picture: string, left: number, top: number) {
  const pixel = yield* Effect.promise(() => {
    return sharp(picture)
      .extract({
        height: 1,
        left,
        top,
        width: 1,
      })
      .removeAlpha()
      .raw()
      .toBuffer();
  });

  return `#${pixel.toString('hex')}`;
});

layer(Layer.effect(BuiltPage, buildPage).pipe(Layer.provideMerge(NodeServices.layer)), {
  timeout: BUILD_TIMEOUT,
})('The preview picture of the page', (it) => {
  it.effect('is named at the start of the page, for light and for dark', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* BuiltPage;
      const page = yield* fileSystem.readFileString(`${folder}/index.html`);

      const links = pipe(page, String.slice(0, READ_START), String.matchAll(/<link rel="artifact-thumbnail"[^>]*>/gu), Array.fromIterable, Array.map(String.String));

      // Vite takes its own mark out of the links and leaves the space before it.
      assert.deepStrictEqual(links, ['<link rel="artifact-thumbnail" href="preview-light.png"  />', '<link rel="artifact-thumbnail" href="preview-dark.png" media="(prefers-color-scheme: dark)"  />']);
    });
  });

  it.effect.each<{
    readonly scheme: Scheme;
  }>([
    {
      scheme: 'light',
    },
    {
      scheme: 'dark',
    },
  ])('has the size of a card and the colours of the map when it is $scheme', ({ scheme }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* BuiltPage;
      const picture = `${folder}/preview-${scheme}.png`;
      const { color } = yield* mapLook(scheme);

      const { format, height, width } = yield* Effect.promise(() => {
        return sharp(picture).metadata();
      });

      const { size } = yield* fileSystem.stat(picture);
      const ground = yield* colorAt(picture, 10, 10);
      const working = yield* colorAt(picture, 370, 315);
      const due = yield* colorAt(picture, 760, 180);

      assert.deepStrictEqual([format, width, height], ['png', 1200, 630]);
      assert.isBelow(ByteSize.toNumberUnsafe(size), LARGEST_PICTURE);
      assert.deepStrictEqual([ground, working, due], [color('color-ground-tinted'), color('color-working'), color('color-due')]);
    });
  });
});
