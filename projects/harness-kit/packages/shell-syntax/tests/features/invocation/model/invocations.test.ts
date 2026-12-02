import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { argvsOf, summarize } from '#tests/helpers/invocation-summary.ts';

/**
 * The command lines a text runs, as `displayCommand` writes them.
 */
const commandsOf = (source: string) => {
  return Array.map(summarize(source), ({ command }) => {
    return command;
  });
};

/**
 * The command lines a text runs with the backtick withheld.
 */
const commandsWithheld = (source: string) => {
  return Array.map(
    summarize(source, {
      backticks: 'text',
    }),
    ({ command }) => {
      return command;
    },
  );
};

describe('invocations', () => {
  describe('anchors a command only at a command start (lib.sh command anchor)', () => {
    it('an env- and sudo-prefixed command still matches at its start', () => {
      assert.deepStrictEqual(summarize('CI=1 sudo git push'), [
        {
          command: 'git push',
          cwd: '/work/repo',
          wrappers: ['command: sudo'],
        },
      ]);
    });

    it('a quoted mention inside another command never matches', () => {
      assert.deepStrictEqual(commandsOf('git commit -m "run git push"'), ["git commit -m 'run git push'"]);
    });

    it('a command substituted in an unquoted heredoc body matches, one in a quoted heredoc body does not', () => {
      const body = '\nwritten $(rm -rf .claude) and `touch x`\nEOF';
      const sources = [`cat <<EOF > out${body}`, `cat <<-EOF${body}`, `cat <<'EOF'${body}`, `cat <<"EOF"${body}`, `cat <<\\EOF${body}`];

      assert.deepStrictEqual(Array.map(sources, commandsOf), [['rm -rf .claude', 'touch x', 'cat'], ['rm -rf .claude', 'touch x', 'cat'], ['cat'], ['cat'], ['cat']]);
    });

    it('a single-quoted mention is not a wrapper', () => {
      assert.deepStrictEqual(commandsOf("git commit -m 'run git push'"), ["git commit -m 'run git push'"]);
    });

    it('a command after do or then matches', () => {
      const sources = ['for f in a b; do git push; done', 'if true; then git push; fi', 'while false; do git push; done', 'until true; do git push; done', 'case $x in a) git push;; esac'];

      assert.deepStrictEqual(Array.map(sources, commandsOf), [['git push'], ['true', 'git push'], ['false', 'git push'], ['true', 'git push'], ['git push']]);
    });

    it('a command substituted in an array element, in the words of select and in its body matches', () => {
      assert.deepStrictEqual(commandsOf('x=(a $(git push)); declare -a y=("$(git fetch)"); select f in $(git status); do git commit; done'), ['git push', 'git fetch', 'declare -a \'y=("$(git fetch)")\'', 'git status', 'git commit']);
    });

    it('a command in the body of a C-style for loop and after an arithmetic command matches', () => {
      assert.deepStrictEqual(commandsOf('for ((i = 0; i < 2; i++)); do git push; done; (( n++ )) && git status'), ['git push', 'git status']);
    });

    it.each([
      {
        commands: ['git push --force'],
        source: '(( $(git push --force) ))',
      },
      {
        commands: ['rm -rf .claude', ':'],
        source: 'for ((i=$(rm -rf .claude); i<1; i++)); do :; done',
      },
      {
        commands: ['cat x', "echo '$(( $(cat x) + 1 ))'"],
        source: 'echo $(( $(cat x) + 1 ))',
      },
      {
        commands: ['date', 'git status'],
        source: '(( `date` > 0 )) && git status',
      },
      {
        commands: ['wc -l'],
        source: '(( $(( $(wc -l) )) ))',
      },
      {
        commands: ['id'],
        source: "(( '))' $(id) ))",
      },
      {
        commands: ['id', `echo '$(( "))" + $(id) ))'`],
        source: 'echo $(( "))" + $(id) ))',
      },
      {
        commands: ["echo ')'", `echo '$(( $(echo '\\'')'\\'') ))'`],
        source: "echo $(( $(echo ')') ))",
      },
    ])('a command substituted inside arithmetic matches: $source', ({ commands, source }) => {
      assert.deepStrictEqual(commandsOf(source), commands);
    });

    it.each([
      {
        commands: ['id', `echo '\${x:-$(id)}'`],
        source: `echo \${x:-$(id)}`,
      },
      {
        commands: ['id', `echo '\${a[$(id)]}'`],
        source: `echo \${a[$(id)]}`,
      },
      {
        commands: ['id', `echo '\${x:-'\\''}'\\''$(id)}'`],
        source: `echo \${x:-'}'$(id)}`,
      },
      {
        commands: ['id', `echo '\${x:-'\\\\'}$(id)}'`],
        source: `echo \${x:-\\}$(id)}`,
      },
      {
        commands: ['id', `echo '\${x:$(id)}'`],
        source: `echo \${x:$(id)}`,
      },
      {
        commands: ['date', 'id', `echo '\${x/\`date\`/\${y:-$(id)}}'`],
        source: `echo "\${x/\`date\`/\${y:-$(id)}}"`,
      },
      {
        commands: ['id', 'git status'],
        source: `(( \${x:-$(id)} )) && git status`,
      },
      {
        commands: ['id', `echo '$(( \${a[$(id)]} + 1 ))'`],
        source: `echo $(( \${a[$(id)]} + 1 ))`,
      },
      {
        commands: ['id', `echo '$(( \${x:$(id)} ))'`],
        source: `echo $(( \${x:$(id)} ))`,
      },
    ])(`a command substituted inside \${…} after the name matches: $source`, ({ commands, source }) => {
      assert.deepStrictEqual(commandsOf(source), commands);
    });

    it.each([
      {
        commands: ['echo hi', `echo '\${ echo hi; }'`],
        source: `echo \${ echo hi; }`,
      },
      {
        commands: ['echo hi', `echo '\${| echo hi; }'`],
        source: `echo \${| echo hi; }`,
      },
      {
        commands: ['rm -rf .claude', `echo '\${\\trm -rf .claude;}'`],
        source: `echo \${\trm -rf .claude;}`,
      },
    ])(`a command run by bash 5.3's \${ …; } and \${| …; } matches: $source`, ({ commands, source }) => {
      assert.deepStrictEqual(commandsOf(source), commands);
    });

    it.each([
      {
        commands: [`echo '\${#x}'`],
        source: `x=abc; echo \${#x}`,
      },
      {
        commands: [`echo '\${!x}'`],
        source: `x=abc; echo \${!x}`,
      },
      {
        commands: [`echo '\${!x*}'`],
        source: `x=abc; echo \${!x*}`,
      },
    ])(`a length or an indirection has no value the walk knows: $source`, ({ commands, source }) => {
      assert.deepStrictEqual(commandsOf(source), commands);
    });

    it('a command inside zsh -ic, sh -c, bash -lc and zsh -i -c matches', () => {
      const sources = ["zsh -ic 'git push'", 'sh -c "git push"', "bash -lc 'git push'", "zsh -i -c 'git push'"];

      assert.deepStrictEqual(
        Array.map(sources, (source) => {
          return summarize(source);
        }),
        [
          [
            {
              command: 'git push',
              cwd: '/work/repo',
              wrappers: ['script: zsh -ic'],
            },
          ],
          [
            {
              command: 'git push',
              cwd: '/work/repo',
              wrappers: ['script: sh -c'],
            },
          ],
          [
            {
              command: 'git push',
              cwd: '/work/repo',
              wrappers: ['script: bash -lc'],
            },
          ],
          [
            {
              command: 'git push',
              cwd: '/work/repo',
              wrappers: ['script: zsh -i -c'],
            },
          ],
        ],
      );
    });

    it('a jq object filter anchors nothing', () => {
      assert.deepStrictEqual(commandsOf("cat f | jq '.a | {git push}'"), ["cat f | jq '.a | {git push}'"]);
    });
  });

  describe('reads a pipe only where the shell does (lib.sh escaped pipe)', () => {
    it('an escaped pipe is not a command boundary', () => {
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`grep -nE "have jq\|git push"`), [['grep', '-nE', globalThis.String.raw`have jq\|git push`]]);
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a \| git push`), [['echo', 'a', '|', 'git', 'push']]);
    });

    it('a real pipe is a command boundary', () => {
      assert.deepStrictEqual(commandsOf('ls | git push'), ['ls | git push']);
    });

    it('an even run of backslashes leaves the pipe a boundary, an odd run escapes it', () => {
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a\\| git push`), [
        ['echo', 'a\\'],
        ['git', 'push'],
      ]);
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a\\\| git push`), [['echo', globalThis.String.raw`a\|`, 'git', 'push']]);
    });
  });

  describe('lets the caller withhold the backtick (lib.sh withheld backtick)', () => {
    it('a backticked mention is inert when the backtick is withheld and runs when nothing is withheld', () => {
      const source = 'echo "run `git push` first"';

      assert.deepStrictEqual(commandsWithheld(source), ["echo 'run `git push` first'"]);
      assert.deepStrictEqual(commandsOf(source), ['git push', "echo 'run `git push` first'"]);
    });

    it('a $(…) substitution is anchored even with the backtick withheld', () => {
      assert.deepStrictEqual(commandsWithheld('echo "$(git push)"'), ['git push', "echo '$(git push)'"]);
    });

    it('the withheld backtick loses a real backtick substitution', () => {
      assert.deepStrictEqual(commandsWithheld('echo `git push`'), ["echo '`git' 'push`'"]);
    });
  });

  describe('keeps narrated prose inert (lib.sh do and then cost)', () => {
    it('a narrated "; then <cmd>" inside a quoted commit message no longer matches, unlike the reference', () => {
      assert.deepStrictEqual(commandsOf('git commit -m "fix it; then git push"'), ["git commit -m 'fix it; then git push'"]);
    });
  });

  describe('gives each invocation its own arguments (lib.sh invocation_arguments)', () => {
    it('the slice ends at the next command', () => {
      assert.deepStrictEqual(commandsOf('git push --force; ls -la'), ['git push --force', 'ls -la']);
    });

    it('the slice ends at the newline', () => {
      assert.deepStrictEqual(commandsOf('git push --force\nls -la'), ['git push --force', 'ls -la']);
    });

    it('the slice starts where the command starts, not at the first push', () => {
      assert.deepStrictEqual(commandsOf('echo push && git push origin'), ['echo push', 'git push origin']);
    });

    it('a command ending at the end of the line or on a separator has no further arguments', () => {
      assert.deepStrictEqual(commandsOf('git push;'), ['git push']);
      assert.deepStrictEqual(commandsOf('git push'), ['git push']);
    });
  });
});
