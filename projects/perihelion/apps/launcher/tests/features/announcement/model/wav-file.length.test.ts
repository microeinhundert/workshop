import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { soundLength, wavFile } from '#src/features/announcement/model/wav-file.ts';

describe('soundLength', () => {
  it('reads how long a file lasts off its size: half a second for 12,000 samples', () => {
    const file = wavFile(new Float32Array(12_000));

    assert.strictEqual(Duration.toSeconds(soundLength(file.byteLength)), 0.5);
  });

  it('takes a file that holds no sound, or less than a header, as lasting no time', () => {
    assert.deepStrictEqual([Duration.toMillis(soundLength(44)), Duration.toMillis(soundLength(0))], [0, 0]);
  });
});
