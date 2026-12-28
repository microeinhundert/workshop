import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Option } from 'effect';

import { isSwappedBundle, missingExport } from '#src/features/config/model/failed-import.ts';

describe('Failed import', () => {
  it('reads the module and the name from Node’s refusal of an import whose module lacks the name', () => {
    deepStrictEqual(
      missingExport(new SyntaxError("The requested module '@demo/kit' does not provide an export named 'NEWER'")),
      Option.some({
        module: '@demo/kit',
        name: 'NEWER',
      }),
    );
  });

  it('reads no refused import from any other failure', () => {
    deepStrictEqual(missingExport(new SyntaxError('Unexpected token')), Option.none());
    deepStrictEqual(missingExport(new TypeError("The requested module 'x' does not provide an export named 'y'")), Option.none());
    deepStrictEqual(missingExport('not an error'), Option.none());
  });

  it('reads a bundle swapped under a running load from the TypeError of a missing bind and the runLoop failure', () => {
    deepStrictEqual(isSwappedBundle(new TypeError("Cannot read properties of undefined (reading 'bind')")), true);
    deepStrictEqual(isSwappedBundle(new Error('Fiber.runLoop: Not a valid effect: undefined')), true);
    deepStrictEqual(isSwappedBundle('Fiber.runLoop: Not a valid effect: undefined'), true);
    deepStrictEqual(isSwappedBundle(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
    deepStrictEqual(isSwappedBundle(new TypeError("Cannot read properties of null (reading 'bind')")), false);
    deepStrictEqual(isSwappedBundle('not an error'), false);
    deepStrictEqual(isSwappedBundle(undefined), false);
  });
});
