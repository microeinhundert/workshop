import { assert, describe, it } from '@effect/vitest';

import { staleNote } from '#src/features/plugins/model/plugin-freshness.ts';

/**
 * The note for a stale plugin of the given name.
 */
const noteFor = (name: string) => {
  return staleNote({
    installed: '1.0.0',
    newer: '1.1.0',
    ref: {
      marketplace: 'acme',
      name,
    },
    source: 'cache',
  });
};

describe('the note for a stale plugin', () => {
  it.each([
    {
      name: 'core;`id`',
      update: "``claude plugin update 'core;`id`@acme'``",
    },
    {
      name: 'a\u200Cb',
      update: "`claude plugin update 'a\u200Cb@acme'`",
    },
  ])('names the plugin $name in the update as one word of the shell, in a span no backtick of it ends', ({ name, update }) => {
    assert.include(noteFor(name), `Update it with ${update}, then restart Claude Code.`);
  });

  it('prints no command for a plugin whose name cannot be printed, but where to update it', () => {
    const note = noteFor('core\u2028x');

    assert.include(note, 'The plugin `core\uFFFDx` of the marketplace');
    assert.include(note, 'Its name holds characters that cannot be printed, so no command here can name it: update it from the `/plugin` menu, then restart Claude Code.');
  });
});
