import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, String } from 'effect';

import { brokenMaterials } from '#src/features/generator/model/material-errors.ts';
import { ASSERTION_CRASH_LOG } from '#tests/helpers/crash-logs.ts';
import { BROKEN_INCLUDE_ERROR, BROKEN_INCLUDE_LOG, VERTEX_FACTORY_ERROR, VERTEX_FACTORY_LOG } from '#tests/helpers/material-logs.ts';

/**
 * An error of the compiler's on a line of a shader, as the engine words it for a permutation.
 */
const errorOn = (line: number, permutation = 0) => {
  return `/stage/Shaders/Stage.ush(${line},1): Shader FLumenCardPS, Permutation ${permutation}, VF None:\n\t/Project/Perihelion/Stage.ush:${line}:1: error: broken`;
};

/**
 * What the engine logs for a material that does not compile, with its errors.
 */
const warningOf = (material: string, errors: readonly string[]) => {
  return `[2026.12.28-10.13.11:736][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/${material}.${material} for platform SF_METAL_SM6, Default Material will be used in game.\n${Array.join(errors, '\n')}\n\n`;
};

/**
 * What the Generator logs for the first material that does not compile, with its errors.
 */
const generatorErrorOf = (material: string, errors: readonly string[]) => {
  return `[2026.12.28-10.13.13:986][  0]LogPerihelionGenerate: Error: The step Materials failed: The material /Game/Generated/Materials/${material}.${material} does not compile for METAL_SM6: ${Array.join(errors, '\n')}\n[2026.12.28-10.13.13:986][  0]LogInit: Display:\n`;
};

/**
 * What a person reads of a log; nothing where it tells of no material.
 */
const read = (log: string) => {
  return pipe(
    brokenMaterials(log, '/stage/Saved/Logs/Runs/generator.log'),
    Option.map(({ message }) => {
      return message;
    }),
  );
};

describe('The errors of the materials in a log', () => {
  it('name the one material that does not compile, with the compiler’s error once and without the jobs that ended with it', () => {
    assert.deepStrictEqual(read(VERTEX_FACTORY_LOG), Option.some(`The material M_Confetti does not compile for the Mac:\n\n${VERTEX_FACTORY_ERROR}`));
  });

  it('show an error that breaks several materials once, and name each, an instance by its own name', () => {
    assert.deepStrictEqual(read(BROKEN_INCLUDE_LOG), Option.some(`3 materials do not compile for the Mac:\n\n${BROKEN_INCLUDE_ERROR}\n\nIn MI_Finish_LensGlass, MI_Finish_WaveformScreen and M_Led.`));
  });

  it('show an error once for every permutation it stands in, and different errors in the order of the log', () => {
    const errors = [errorOn(2), errorOn(1), errorOn(2, 1)];
    const log = Array.join([warningOf('M_0', errors), generatorErrorOf('M_0', errors)], '');

    assert.deepStrictEqual(read(log), Option.some(`The material M_0 does not compile for the Mac:\n\n${errorOn(2)}\n\n${errorOn(1)}`));
  });

  it('name with each error the materials it breaks', () => {
    const log = Array.join([warningOf('M_0', [errorOn(1)]), warningOf('M_1', [errorOn(2), errorOn(1)]), generatorErrorOf('M_0', [errorOn(1)])], '');

    assert.deepStrictEqual(read(log), Option.some(`2 materials do not compile for the Mac:\n\n${errorOn(1)}\n\nIn M_0 and M_1.\n\n${errorOn(2)}\n\nIn M_1.`));
  });

  it('name the first ten of many materials, say how many more there are and where the log is', () => {
    const warnings = Array.makeBy(24, (index) => {
      return warningOf(`M_${index}`, [errorOn(1)]);
    });

    const log = Array.join([Array.join(warnings, ''), generatorErrorOf('M_0', [errorOn(1)])], '');

    assert.deepStrictEqual(read(log), Option.some(`24 materials do not compile for the Mac:\n\n${errorOn(1)}\n\nIn M_0, M_1, M_2, M_3, M_4, M_5, M_6, M_7, M_8, M_9 and 14 more.\n\nThe run’s log: /stage/Saved/Logs/Runs/generator.log`));
  });

  it('are the first ten of many errors, with how many more there are and where the log is', () => {
    const errors = Array.makeBy(12, (index) => {
      return errorOn(index + 1);
    });

    const log = Array.join([warningOf('M_0', errors), generatorErrorOf('M_0', errors)], '');

    assert.deepStrictEqual(read(log), Option.some(`The material M_0 does not compile for the Mac:\n\n${Array.join(Array.take(errors, 10), '\n\n')}\n\n2 more errors in the log.\n\nThe run’s log: /stage/Saved/Logs/Runs/generator.log`));
  });

  it('are what the engine says of a job that ended without a message where the material has no other error, read from the Generator’s line alone where the engine warned of nothing', () => {
    const internal = "Internal Error!\n\tM_0/Default/FLumenCardPS/0 Type 'FLumenCardPS'";

    assert.deepStrictEqual(read(generatorErrorOf('M_0', [internal])), Option.some(`The material M_0 does not compile for the Mac:\n\n${internal}`));
  });

  it('are told as well where the step ran and its materials do not compile as they are saved', () => {
    const log = String.replaceAll(VERTEX_FACTORY_LOG, 'The step Confetti failed: ', 'The step Confetti could not save: ');

    assert.deepStrictEqual(read(log), read(VERTEX_FACTORY_LOG));
  });

  it('are none where the Generator failed for another reason, whatever material the engine warned of, or the engine crashed', () => {
    const log = `${warningOf('M_0', [errorOn(1)])}[2026.12.28-10.13.13:986][  0]LogPerihelionGenerate: Error: The step Materials failed: The engine could not save /Game/Generated/Materials/Surface.\n`;

    assert.deepStrictEqual(read(log), Option.none());
    assert.deepStrictEqual(read(ASSERTION_CRASH_LOG), Option.none());
  });
});
