import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Struct } from 'effect';

import { fileRedirections } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The file redirections of a command line started at `TEST_LOCATION`, each as its operator and the file it names (`?`
 * when the walk cannot tell the folder or the target).
 */
const redirectionsOf = (source: string) => {
  return Array.map(fileRedirections(parse(source).script, TEST_LOCATION), ({ path, redirection }) => {
    return `${redirection.operator} ${Option.getOrElse(path, Function.constant('?'))}`;
  });
};

describe('fileRedirections', () => {
  it('names the file of each redirection, resolved from the folder the command runs in', () => {
    assert.deepStrictEqual(redirectionsOf('echo a > out.txt && cd sub && echo b >> ../log.txt 2>&1 < in.txt'), ['> /work/repo/out.txt', '>> /work/repo/log.txt', '>& ?', '< /work/repo/sub/in.txt']);
  });

  it('finds a redirection without a command, on a compound command and inside a substitution', () => {
    assert.deepStrictEqual(redirectionsOf('> empty.txt; { echo a; } > group.txt; (echo b) >| sub.txt; echo "$(echo c > inner.txt)"'), ['> /work/repo/empty.txt', '> /work/repo/group.txt', '>| /work/repo/sub.txt', '> /work/repo/inner.txt']);
  });

  it('finds a redirection inside the script of sh -c, eval and a heredoc into a shell', () => {
    assert.deepStrictEqual(redirectionsOf("sh -c 'echo a > one.txt'; eval 'echo b > two.txt'; bash <<EOF\necho c > three.txt\nEOF"), ['> /work/repo/one.txt', '> /work/repo/two.txt', '> /work/repo/three.txt']);
  });

  it('expands the variables it knows in a target, and gives up on the others', () => {
    assert.deepStrictEqual(redirectionsOf('echo a > "$CLAUDE_PROJECT_DIR/x.txt"; echo b > ~/y.txt; echo c > "$UNKNOWN/z.txt"; echo d > $(mktemp)'), ['> /work/repo/x.txt', '> /home/agent/y.txt', '> ?', '> ?']);
  });

  it('tells no value for a length, an indirection or an operator after the name', () => {
    const targets = [`\${#CLAUDE_PROJECT_DIR}`, `\${!CLAUDE_PROJECT_DIR}`, `\${!CLAUDE*}`, `\${CLAUDE_PROJECT_DIR:0}`, `\${CLAUDE_PROJECT_DIR}`];

    assert.deepStrictEqual(
      Array.flatMap(targets, (target) => {
        return redirectionsOf(Array.join(['echo a > ', target, '/x.txt'], ''));
      }),
      ['> ?', '> ?', '> ?', '> ?', '> /work/repo/x.txt'],
    );
  });

  it('keeps the target text of a redirection whose file it cannot tell', () => {
    const [unknown] = fileRedirections(parse('echo c > "$UNKNOWN/z.txt"').script, TEST_LOCATION);

    assert.strictEqual(unknown?.target, '$UNKNOWN/z.txt');
  });

  it('gives the folder each redirection is opened from, followed through cd, and none after a cd it cannot follow', () => {
    const folders = Array.map(fileRedirections(parse('echo a > x; cd sub && echo b > y; cd "$(pwd)"; echo c > z').script, TEST_LOCATION), ({ folder }) => {
      return Option.getOrElse(folder, Function.constant('?'));
    });

    assert.deepStrictEqual(folders, ['/work/repo', '/work/repo/sub', '?']);
  });

  it('tells no folder on a remote host, and marks the redirection remote', () => {
    const remote = Array.map(fileRedirections(parse("ssh host 'echo a > remote.txt'; echo b > local.txt").script, TEST_LOCATION), Struct.get('remote'));

    assert.deepStrictEqual(redirectionsOf("ssh host 'echo a > remote.txt'"), ['> ?']);
    assert.deepStrictEqual(remote, [true, false]);
  });

  it('leaves heredocs and here-strings out', () => {
    assert.deepStrictEqual(redirectionsOf('cat <<EOF\nbody\nEOF\ncat <<< word'), []);
  });
});
