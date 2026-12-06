import { assert, describe, it } from '@effect/vitest';

import { configFileNames } from '#src/features/config/model/kit-tool.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

describe('Kit tool', () => {
  it('names its configuration files after the tool, the TypeScript module first', () => {
    assert.deepStrictEqual(configFileNames(DEMO_TOOL), ['demo.config.ts', 'demo.config.json']);
  });
});
