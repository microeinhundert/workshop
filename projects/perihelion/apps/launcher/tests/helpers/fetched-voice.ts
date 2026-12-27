import { NodeServices } from '@effect/platform-node';
import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

/**
 * The folder `launcher fetch-voice` brings the voice into.
 */
export const VOICE_FOLDER = `${import.meta.dirname}/../../voice`;

/**
 * Tells the tests whether the voice is there.
 */
const handedVoice = Effect.fnUntraced(function* (project: TestProject) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const isFetched = yield* existsWhenReadable(fileSystem.exists(path.join(VOICE_FOLDER, 'model.q8.gguf')));

  yield* Effect.sync(() => {
    project.provide('isVoiceFetched', isFetched);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it looks for the
 * voice, so that a test of the real one skips before it runs where nobody has fetched its 65 MB, as in CI.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedVoice(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly isVoiceFetched: boolean;
  }
}
