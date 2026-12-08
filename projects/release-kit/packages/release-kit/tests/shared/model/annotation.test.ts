import { assert, describe, it } from '@effect/vitest';

import { workflowCommand } from '#src/shared/model/annotation.ts';

describe('annotation', () => {
  it('writes an error annotation as the workflow command GitHub Actions reads', () => {
    const command = workflowCommand({
      level: 'error',
      message: 'npm refused the dist-tag move.',
      title: 'release-kit: action needed',
    });

    assert.strictEqual(command, '::error title=release-kit%3A action needed::npm refused the dist-tag move.');
  });

  it('escapes line breaks and percent signs in the message, and commas in the title', () => {
    const command = workflowCommand({
      level: 'warning',
      message: '100% done\nFix: rerun\r',
      title: 'one, two',
    });

    assert.strictEqual(command, '::warning title=one%2C two::100%25 done%0AFix: rerun%0D');
  });
});
