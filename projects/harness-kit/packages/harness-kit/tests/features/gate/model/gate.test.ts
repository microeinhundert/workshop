import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { GateNameSchema, gateOf, holdsValueAt, withDerived } from '#src/features/gate/model/gate.ts';

describe('Gate', () => {
  it('a gate written as a command line is named after it, runs beside other runs and takes the default time limit', () => {
    assert.deepStrictEqual(gateOf('bin/rspec --fail-fast'), {
      exclusive: false,
      name: GateNameSchema.make('bin-rspec-fail-fast'),
      run: 'bin/rspec --fail-fast',
      timeout: Option.none(),
    });
    assert.strictEqual(gateOf('!!').name, 'gate');
  });

  it('a gate written as an object keeps its name, lock and time limit', () => {
    assert.deepStrictEqual(
      gateOf({
        exclusive: true,
        name: GateNameSchema.make('test'),
        run: 'bin/test',
        timeout: 3600,
      }),
      {
        exclusive: true,
        name: GateNameSchema.make('test'),
        run: 'bin/test',
        timeout: Option.some(3600),
      },
    );
  });

  it('a JSON query matches a value that is neither null nor false, through objects and arrays', () => {
    const json = {
      list: [
        {
          on: true,
        },
      ],
      scripts: {
        'check:translations': 'node check.js',
        off: false,
        unset: null,
      },
    };

    assert.isTrue(holdsValueAt(json, ['scripts', 'check:translations']));
    assert.isTrue(holdsValueAt(json, ['list', '0', 'on']));
    assert.isFalse(holdsValueAt(json, ['scripts', 'off']));
    assert.isFalse(holdsValueAt(json, ['scripts', 'unset']));
    assert.isFalse(holdsValueAt(json, ['scripts', 'missing']));
    assert.isFalse(holdsValueAt(json, ['scripts', 'check:translations', 'deeper']));
  });

  it('a JSON query finds an element of an array by its index in digits, and under no other key', () => {
    const found = Array.filter(['0', '0x0', '0e0', '0.', ' 0 ', '', '1'], (key) => {
      return holdsValueAt([true], [key]);
    });

    assert.deepStrictEqual(found, ['0']);
  });

  it('derived gates come last, each command once', () => {
    const own = [gateOf('npm test'), gateOf('npm run lint')];
    const gates = withDerived(own, [gateOf('npm run lint'), gateOf('npm run check'), gateOf('npm run check')]);

    assert.deepStrictEqual(
      Array.map(gates, (gate) => {
        return gate.run;
      }),
      ['npm test', 'npm run lint', 'npm run check'],
    );
  });
});
