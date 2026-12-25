import { assert, layer } from '@effect/vitest';
import { contentPages, PRINT_TIMEOUT } from '@microeinhundert/docs/testing';
import { Array, Effect, pipe, String } from 'effect';

import { REFERENCE_FOLDER } from '#src/shared/model/reference/reference-pages.ts';
import { unknownNames } from '#tests/helpers/docs-names.ts';
import { knownNames } from '#tests/helpers/known-names.ts';
import { PrintedCommandLine } from '#tests/helpers/printed-reference.ts';

/**
 * A page that names a field, a flag of a command, the `--no-` form of a boolean flag and a script the stage has, and
 * one of each it does not have.
 */
const MADE_UP_PAGE = Array.join(
  [
    'Set `Dimmer` or `Strobing` with `npm run unreal:remote -- set-crowd --density 1`, `--rotating-gobo` or `--gobo`.',
    'Undo it with `--no-soften`, `--no-warned` or `npm run unreal:remote -- set-flashes --no-soften`, never with `--no-dimmer` or `npm run unreal:remote -- release --no-channel`.',
    '```sh\nnpm run unreal:remote --workspace=@microeinhundert/perihelion-stage -- set-view --view crane --tilt 3\nnpm run unreal:dance\nnpm run unreal:game\n```',
  ],
  '\n\n',
);

layer(PrintedCommandLine.layer, {
  timeout: PRINT_TIMEOUT,
})('The guides as they are written', (it) => {
  it.effect('name in code only commands, flags, scripts, fields and values the stage and its client have', () => {
    return Effect.gen(function* () {
      const known = yield* knownNames;

      const pages = yield* contentPages((file) => {
        return !pipe(file, String.startsWith(`${REFERENCE_FOLDER}/`));
      });

      const problems = Array.flatMap(pages, ({ file, text }) => {
        return Array.map(unknownNames(known, text), (problem) => {
          return `${file}: ${problem}`;
        });
      });

      assert.isAbove(pages.length, 20);
      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('would fail that check on each command, flag, script and field a page makes up, and on no other', () => {
    return Effect.gen(function* () {
      const known = yield* knownNames;

      assert.sameMembers(
        [...unknownNames(known, MADE_UP_PAGE)],
        [
          'remote set-view has no flag --tilt',
          'the stage has no script unreal:dance',
          'neither the stage nor its client has Strobing',
          'remote has no command set-crowd',
          'no command has the flag --gobo',
          'no command has the flag --no-dimmer',
          'remote release has no flag --no-channel',
        ],
      );
    });
  });
});
