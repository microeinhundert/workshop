import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { invocations, liveText, type Location, parse, Parsed, requireCommandLine, Script, SimpleCommand, Wrapper } from '@microeinhundert/harness-kit-shell-syntax';

/**
 * Where the command line of these tests starts: a repository checkout, with no variables.
 */
const REPOSITORY: Location = {
  cwd: '/repo',
  environment: {},
};

describe('@microeinhundert/harness-kit-shell-syntax', () => {
  it('resolves to its entry, which parses a line into the syntax tree', () => {
    const result = parse('sudo git push');

    assert.instanceOf(result, Parsed);
    assert.instanceOf(result.script, Script);
    assert.instanceOf(result.script.statements[0]?.body.pipelines[0]?.commands[0], SimpleCommand);
    assert.strictEqual(liveText(result), 'sudo git push');
  });

  it('gives the commands a line runs, with their wrappers, and writes them back as a command line', () => {
    const [invocation] = invocations(parse('sudo git push').script, REPOSITORY);

    assert.isDefined(invocation);
    assert.deepStrictEqual(invocation.wrappers, [
      Wrapper.make({
        argv: ['sudo'],
        runs: 'command',
      }),
    ]);
    assertSuccess(requireCommandLine(invocation.command), '(cd /repo && git push)');
  });
});
