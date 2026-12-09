import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';

import { ConfigInvalid, ConfigLoosened, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import { invalidConfig, loosenedConfig, unloadableConfig } from '#src/features/config/model/config-file.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * A file that extends another, with the files of its chain.
 */
const FILE = {
  files: ['/work/central.json', '/work/demo.config.json'],
  path: '/work/demo.config.json',
};

describe('Config file', () => {
  it('words an invalid configuration in the tool’s terms', () => {
    deepStrictEqual(
      invalidConfig(DEMO_TOOL, FILE, 'it lists nothing'),
      ConfigInvalid.make({
        files: FILE.files,
        fix: 'Correct /work/demo.config.json, then run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json is invalid: it lists nothing.',
      }),
    );
  });

  it('words an unloadable configuration in the tool’s terms', () => {
    deepStrictEqual(
      unloadableConfig(DEMO_TOOL, FILE, 'it is empty'),
      ConfigUnloadable.make({
        files: FILE.files,
        fix: 'Make /work/demo.config.json load (a JSON file holds one JSON object; a TypeScript file default-exports `defineConfig({ … })` and imports only what resolves from its folder), then run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json could not be loaded: it is empty.',
      }),
    );
  });

  it('lists every loosening of a configuration that loosens the one it extends', () => {
    deepStrictEqual(
      loosenedConfig(DEMO_TOOL, FILE, ['rule one lowers its level', 'rule two allows b']),
      ConfigLoosened.make({
        files: FILE.files,
        fix: 'Remove those changes from /work/demo.config.json: a configuration that extends another one may only add rules and narrow their allows. Loosen a rule in the extended configuration itself.',
        message: 'The demo configuration /work/demo.config.json loosens the configuration it extends: rule one lowers its level; rule two allows b.',
      }),
    );
  });
});
