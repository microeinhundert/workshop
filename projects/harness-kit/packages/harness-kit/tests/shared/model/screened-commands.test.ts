import { assert, describe, it } from '@effect/vitest';
import { limitReached, type Location, makeMeter } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, MutableRef, Option, pipe, String, Struct } from 'effect';

import { screenedLine, screenedReadings } from '#src/shared/model/screened-commands.ts';

/**
 * Where the lines start.
 */
const START: Location = {
  cwd: '/work/repo',
  environment: {},
};

/**
 * A meter with the given work.
 */
const meterOf = (work: number) => {
  return makeMeter({
    isTimeUp: Function.constFalse,
    work,
  });
};

describe('screenedReadings', () => {
  it('takes the parse, then each reading as it is asked for, from the one meter', () => {
    const meter = meterOf(1_000_000);
    const { possible, written } = screenedReadings('cd /srv; x && ls', START, meter);
    const afterParse = MutableRef.get(meter.left);

    written.read();
    const afterWritten = MutableRef.get(meter.left);

    possible.read();

    assert.isBelow(afterParse, 1_000_000);
    assert.isBelow(afterWritten, afterParse);
    assert.isBelow(MutableRef.get(meter.left), afterWritten);
  });

  it('ends a parse at the bound, before any reading is asked for', () => {
    const meter = meterOf(1_000_000);

    screenedReadings(`${pipe('cat <<A $(', String.repeat(24))}ls${pipe(')', String.repeat(24))}`, START, meter);

    assert.deepStrictEqual(
      limitReached(meter),
      Option.some({
        bound: 'work',
        during: 'parsing',
      }),
    );
  });

  it('says why the parse of the line, or of a script it runs, stopped, which then shows nothing of what runs', () => {
    const deep = pipe('$(', String.repeat(20_000));

    const stops = Array.map([deep, `ls; sh -c '${deep}'`, 'echo "a'], (line) => {
      const { complete, stops: found } = screenedLine(line, START);

      return [complete, Array.map(found, Struct.get('kind'))];
    });

    assert.deepStrictEqual(stops, [
      [false, ['limit']],
      [false, ['limit']],
      [false, []],
    ]);
  });

  it('tells the files its local redirections write from those they only open, with none for a path it cannot know', () => {
    const { files, writes } = screenedLine('sort < in.txt > out.txt 2>/dev/null; ls > "$(date).log" 2>&1; ssh host "ls > there.txt"', START);

    assert.deepStrictEqual(
      [files, writes],
      [
        ['/work/repo/in.txt', '/work/repo/out.txt', '/dev/null'],
        [Option.some('/work/repo/out.txt'), Option.none()],
      ],
    );
  });

  it('reads a line without a bound for a caller that gives none', () => {
    const line = screenedLine(`${pipe('ls; ', String.repeat(300))}ls`, START);

    assert.strictEqual(line.commands.length, 301);
  });
});
