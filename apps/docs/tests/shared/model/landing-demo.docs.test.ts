import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, pipe, String } from 'effect';

import { LANDING_DEMO } from '#src/shared/model/landing-demo.ts';
import { CONTENT_FOLDER } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The landing page demo', (it) => {
  it.effect("quotes the refusal the introduction quotes for the same command, which the message suite checks against the hook's real answer", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const introduction = yield* fileSystem.readFileString(`${CONTENT_FOLDER}/index.mdx`);

      assert.include(introduction, `When the agent then runs \`${LANDING_DEMO.command}\``);
      assert.include(introduction, pipe(LANDING_DEMO.reply, Array.join('\n'), String.concat('\n```')));
    });
  });
});
