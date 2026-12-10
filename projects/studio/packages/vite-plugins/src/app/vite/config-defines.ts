import { Effect, Schema } from 'effect';
import type { ConfigEnv, UserConfig } from 'vite-plus';

/**
 * Encodes the defines' values as JSON literals, which are also valid JavaScript source.
 */
const encodeDefines = Schema.encodeEffect(Schema.Record(Schema.String, Schema.fromJsonString(Schema.String)));

/**
 * The `config` hook of a plugin that sets defines: it runs `defines` with the Vite command (`build` or `serve`) and
 * sets what it returns, each value as a JSON literal, for every run, Vitest's included.
 */
export const configDefines = (defines: (command: ConfigEnv['command']) => Effect.Effect<{ readonly [Key in string]: string }, Schema.SchemaError>) => {
  return (_config: UserConfig, { command }: ConfigEnv) => {
    return Effect.gen(function* () {
      const values = yield* defines(command);
      const define = yield* encodeDefines(values);

      return {
        define,
      };
    }).pipe(Effect.runPromise);
  };
};
