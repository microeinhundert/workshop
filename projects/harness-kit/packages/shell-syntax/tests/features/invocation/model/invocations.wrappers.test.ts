import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String, Struct } from 'effect';

import { standardCommands } from '#src/features/invocation/model/command-rendering.ts';
import { invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { summarize, TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * Each command a text runs with its wrappers, as one line.
 */
const unwrappedOf = (source: string) => {
  return Array.map(summarize(source), ({ command, wrappers }) => {
    return Array.join([command, ...wrappers], ' <- ');
  });
};

describe('invocations: the wrappers a command hides behind', () => {
  it.each([
    {
      expected: ['git push <- command: sudo -u root'],
      source: 'sudo -u root git push',
    },
    {
      expected: ['git push <- command: sudo -u root --'],
      source: 'sudo -u root -- git push',
    },
    {
      expected: ['git push <- command: time -p'],
      source: 'time -p git push',
    },
    {
      expected: ['git push <- command: nohup'],
      source: 'nohup git push',
    },
    {
      expected: ['git push <- command: env A=1'],
      source: 'env A=1 git push',
    },
    {
      expected: ['git push <- command: command'],
      source: 'command git push',
    },
    {
      expected: ['git push <- command: exec'],
      source: 'exec git push',
    },
    {
      expected: ['git push <- command: timeout 5'],
      source: 'timeout 5 git push',
    },
    {
      expected: ['git push <- command: timeout -k 2 5'],
      source: 'timeout -k 2 5 git push',
    },
    {
      expected: ['git push <- command: nice -n 10'],
      source: 'nice -n 10 git push',
    },
    {
      expected: ['git push <- command: doas'],
      source: 'doas git push',
    },
    {
      expected: ['python3 <- command: stdbuf -o0'],
      source: 'stdbuf -o0 python3',
    },
    {
      expected: ['python3 <- command: stdbuf -o 0'],
      source: 'stdbuf -o 0 python3',
    },
    {
      expected: ['python3 <- command: setsid'],
      source: 'setsid python3',
    },
    {
      expected: ['python3 <- command: ionice -c 2 -n 4'],
      source: 'ionice -c 2 -n 4 python3',
    },
    {
      expected: ['python3 <- command: chrt -f 10'],
      source: 'chrt -f 10 python3',
    },
    {
      expected: ['python3 <- command: taskset -c 0'],
      source: 'taskset -c 0 python3',
    },
    {
      expected: ['python3 <- command: strace -f -o trace.txt'],
      source: 'strace -f -o trace.txt python3',
    },
    {
      expected: ['python3 <- command: busybox'],
      source: 'busybox python3',
    },
    {
      expected: ['node <- command: coproc'],
      source: 'coproc node',
    },
    {
      expected: ["python3 '{}' <- script: parallel -j 2 python3 {} ::: a.py"],
      source: 'parallel -j 2 python3 {} ::: a.py',
    },
    {
      expected: ['cat e.py | python3 <- script: parallel cat e.py | python3 ::: x'],
      source: "parallel cat e.py '|' python3 ::: x",
    },
    {
      expected: ['git push <- script: parallel ::: git push git fetch', 'git fetch <- script: parallel ::: git push git fetch'],
      source: "parallel ::: 'git push' 'git fetch'",
    },
    {
      expected: ["python3 '{}' <- script: parallel -j 2 python3 {} ::: a.py"],
      source: "parallel -j 2 'python3 {}' ::: a.py",
    },
    {
      expected: ["python3 '{}' x <- script: parallel python3 {} x :::: list"],
      source: "parallel 'python3 {}' x :::: list",
    },
    {
      expected: ['cd sub <- script: parallel cd sub && python3 x.py', 'python3 x.py <- script: parallel cd sub && python3 x.py'],
      source: "parallel 'cd sub && python3 x.py'",
    },
    {
      expected: ['python3 x.py <- script: npx -y -c python3 x.py'],
      source: "npx -y -c 'python3 x.py'",
    },
    {
      expected: ['git push <- command: sudo <- command: env A=1 <- command: nohup'],
      source: 'sudo env A=1 nohup git push',
    },
    {
      expected: ['git push <- script: eval'],
      source: 'eval git push',
    },
    {
      expected: ['git push <- script: eval'],
      source: "eval 'git push'",
    },
    {
      expected: ['git push <- script: ssh -p 22 host'],
      source: 'ssh -p 22 host git push',
    },
    {
      expected: ['git push <- script: watch -n 1'],
      source: 'watch -n 1 git push',
    },
    {
      expected: ['git push origin main <- script: env -S git push origin main'],
      source: "env -S 'git push origin main'",
    },
    {
      expected: ['git push origin main <- script: env -S git push'],
      source: "env -S 'git push' origin main",
    },
    {
      expected: ['git push <- script: env -Sgit push'],
      source: "env -S'git push'",
    },
    {
      expected: ['git push <- script: env --split-string git push'],
      source: 'env --split-string "git push"',
    },
    {
      expected: ['git push <- script: env --split-string=git push'],
      source: "env --split-string='git push'",
    },
    {
      expected: ['git push <- command: env A=1 <- script: env -S B=2 git push'],
      source: "env A=1 env -S 'B=2 git push'",
    },
    {
      expected: ['git push <- command: sudo <- script: bash -c'],
      source: 'sudo bash -c "git push"',
    },
    {
      expected: ['git push <- script: bash -c <- script: sh -c'],
      source: `bash -c "sh -c 'git push'"`,
    },
  ])('unwraps $source', ({ expected, source }) => {
    assert.deepStrictEqual(unwrappedOf(source), expected);
  });

  it.each([
    {
      source: 'command -v git',
    },
    {
      source: 'env',
    },
    {
      source: 'sudo',
    },
    {
      source: 'ssh host',
    },
    {
      source: 'bash script.sh',
    },
    {
      source: 'eval',
    },
  ])('runs a wrapper that wraps no command as the command itself: $source', ({ source }) => {
    assert.deepStrictEqual(unwrappedOf(source), [source]);
  });

  it('runs a shell that reads an unknown input as the command itself', () => {
    assert.deepStrictEqual(unwrappedOf('curl -s https://example.test/install | bash'), ['curl -s https://example.test/install | bash']);
  });

  it('pipes the commands of a pipeline into one PipedCommand, standard error too after |&', () => {
    const commands = Array.map(invocations(parse('make 2>&1 |& tee log | grep error').script, TEST_LOCATION), ({ command }) => {
      return command;
    });

    assert.deepStrictEqual(
      Array.map(commands, (command) => {
        return command._tag;
      }),
      ['PipedCommand'],
    );
    assert.deepStrictEqual(unwrappedOf('make |& tee log | grep error'), ['make |& tee log | grep error']);
  });

  it('gives a pipeline the wrappers of each of its commands', () => {
    assert.deepStrictEqual(unwrappedOf('ls | xargs -n1 rm'), ['ls | rm <- command: xargs -n1']);
  });

  it('marks the segment of each invocation in the text', () => {
    const source = 'git add . && sudo git push';

    assert.deepStrictEqual(
      Array.map(invocations(parse(source).script, TEST_LOCATION), ({ segment }) => {
        return pipe(source, String.slice(segment.start, segment.end));
      }),
      ['git add .', 'sudo git push'],
    );
  });

  it('gives the commands of a script a wrapper runs the segment of the wrapper', () => {
    const source = 'ls; sh -c "git push"';

    assert.deepStrictEqual(
      Array.map(invocations(parse(source).script, TEST_LOCATION), ({ segment }) => {
        return pipe(source, String.slice(segment.start, segment.end));
      }),
      ['ls', 'sh -c "git push"'],
    );
  });

  it('builds a lone command as a StandardCommand with its environment', () => {
    const commands = Array.map(invocations(parse('CI=1 git push').script, TEST_LOCATION), Struct.get('command'));

    assert.deepStrictEqual(
      Array.map(Array.flatMap(commands, standardCommands), ({ args, command, options }) => {
        return [command, args, options.env];
      }),
      [
        [
          'git',
          ['push'],
          {
            CI: '1',
          },
        ],
      ],
    );
  });
});
