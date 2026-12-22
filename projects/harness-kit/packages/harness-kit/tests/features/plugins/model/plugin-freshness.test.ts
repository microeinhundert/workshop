import { assert, describe, it } from '@effect/vitest';

import { staleNote } from '#src/features/plugins/model/plugin-freshness.ts';

describe('the note for a stale plugin', () => {
  it('names the plugin in the update as one word of the shell, in a span no backtick of its name ends', () => {
    const note = staleNote({
      installed: '1.0.0',
      newer: '1.1.0',
      ref: {
        marketplace: 'acme',
        name: 'core;`id`',
      },
      source: 'cache',
    });

    assert.include(note, "Update it with ``claude plugin update 'core;`id`@acme'``, then restart Claude Code.");
  });
});
