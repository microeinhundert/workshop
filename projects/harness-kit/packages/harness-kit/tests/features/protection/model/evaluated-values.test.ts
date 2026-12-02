import { assert, describe, it } from '@effect/vitest';
import { parse } from '@microeinhundert/harness-kit-shell-syntax';

import { evaluationKnown } from '#src/features/protection/model/evaluated-values.ts';
import { lineBindings } from '#src/features/protection/model/line-bindings.ts';

/**
 * The environment of the hook the tests trust: the project and home folders.
 */
const TRUSTED = {
  CLAUDE_PROJECT_DIR: '/work',
  HOME: '/home/agent',
};

describe('evaluationKnown', () => {
  it.each([
    {
      line: 'i=0; (( i ))',
      name: 'i',
      want: true,
    },
    {
      line: '(( i ))',
      name: 'i',
      want: false,
    },
    {
      line: 'read i; (( i ))',
      name: 'i',
      want: false,
    },
    {
      line: 'for ((i = 0; i < 3; i++)); do :; done',
      name: 'i',
      want: true,
    },
    {
      line: 'for i in 1 2; do (( i )); done',
      name: 'i',
      want: true,
    },
    {
      line: 'for i in "$@"; do (( i )); done',
      name: 'i',
      want: false,
    },
    {
      line: 'i=$(date); (( i ))',
      name: 'i',
      want: false,
    },
    {
      line: '(( RANDOM ))',
      name: 'RANDOM',
      want: true,
    },
    {
      line: '(( HOME ))',
      name: 'HOME',
      want: true,
    },
  ])('$line gives $name: $want', ({ line, name, want }) => {
    const { script } = parse(line);

    assert.strictEqual(evaluationKnown(lineBindings(script), TRUSTED)(name, script.span.end), want);
  });
});
