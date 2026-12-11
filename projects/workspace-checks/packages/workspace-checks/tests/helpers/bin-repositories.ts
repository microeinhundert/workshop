import { unindent } from '@microeinhundert/effect-kit';
import { Struct } from 'effect';

import type { FileTree } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * A configuration of two Checks: one written in code, with Effect from the package's `./effect`, that reports a
 * tracked `.env` and every text file holding the word `hunter2`, which this configuration itself holds; and the
 * built-in `mcp-parity` on two files of its own, with a hint and a rule document.
 */
const CONFIG = unindent`
  import { defineConfig } from '@microeinhundert/workspace-checks';
  import { Effect } from '@microeinhundert/workspace-checks/effect';

  export default defineConfig({
    checks: [
      {
        id: 'secrets',
        run: (context) => {
          const env = context.trackedPaths.includes('.env') ? [{ fix: 'Delete .env.', message: '.env is tracked.', subject: '.env' }] : [];
          const words = context.files.filter((file) => file.text.includes('hunter2')).map((file) => ({ fix: 'Remove the password.', message: file.path + ' holds a password.', subject: file.path }));

          return Effect.succeed([...env, ...words]);
        },
      },
      {
        hint: 'Ask the platform team.',
        id: 'mcp',
        options: { claude: 'agents/claude.json' },
        ruleDoc: 'docs/mcp.md',
        use: 'mcp-parity',
      },
    ],
  });
`;

/**
 * A repository the configuration finds nothing wrong with.
 */
export const CLEAN: FileTree = {
  '.codex/config.toml': '',
  'agents/claude.json': {
    mcpServers: {},
  },
  'workspace-checks.config.ts': CONFIG,
};

/**
 * What the clean repository adds to have a Violation of each Check: a tracked `.env`, and a server only Claude Code's
 * configuration declares.
 */
const VIOLATING: FileTree = {
  '.env': 'TOKEN=1\n',
  'agents/claude.json': {
    mcpServers: {
      docs: {
        type: 'http',
        url: 'https://docs.example/mcp',
      },
    },
  },
};

/**
 * The clean repository with a Violation of each Check.
 */
export const VIOLATING_REPOSITORY: FileTree = Struct.assign(CLEAN, VIOLATING);

/**
 * The baseline that records both Violations of the violating repository.
 */
export const BASELINE = {
  mcp: ['docs'],
  secrets: ['.env'],
};
