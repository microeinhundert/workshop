import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { commandLineWalk, fileRedirections, invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The derived scripts of a command line started at `TEST_LOCATION`, each as the text of its first statement, its
 * wrappers' first words and whether it runs on a remote host.
 */
const derivedOf = (source: string) => {
  return Array.map(commandLineWalk(parse(source).script, TEST_LOCATION).derived, ({ remote, script, wrappers }) => {
    return {
      remote,
      statements: script.statements.length,
      wrappers: Array.map(wrappers, ({ argv }) => {
        return Array.join(argv, ' ');
      }),
    };
  });
};

describe('commandLineWalk', () => {
  it('gives the scripts of sh -c, eval, a heredoc into a shell and ssh, parsed again, with their wrappers', () => {
    assert.deepStrictEqual(derivedOf("sh -c 'a; b'; eval c; bash <<EOF\nd\nEOF\nssh host 'e'"), [
      {
        remote: false,
        statements: 2,
        wrappers: ['sh -c'],
      },
      {
        remote: false,
        statements: 1,
        wrappers: ['eval'],
      },
      {
        remote: false,
        statements: 1,
        wrappers: ['bash'],
      },
      {
        remote: true,
        statements: 1,
        wrappers: ['ssh host'],
      },
    ]);
  });

  it('gives no derived script for a line that runs no script of a wrapper', () => {
    assert.deepStrictEqual(derivedOf('echo "$(date)" > out.txt; bash run.sh'), []);
  });

  it('finds what invocations and fileRedirections find, in one walk', () => {
    const script = parse("cd sub && sh -c 'echo a > one.txt'").script;
    const walked = commandLineWalk(script, TEST_LOCATION);

    assert.deepStrictEqual(walked.invocations, invocations(script, TEST_LOCATION));
    assert.deepStrictEqual(walked.redirections, fileRedirections(script, TEST_LOCATION));
  });
});
