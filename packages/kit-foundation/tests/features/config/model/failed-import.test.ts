import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Option } from 'effect';

import { missingExport, swappedBundle } from '#src/features/config/model/failed-import.ts';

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
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of undefined (reading 'bind')")), true);
    deepStrictEqual(swappedBundle(new Error('Fiber.runLoop: Not a valid effect: undefined')), true);
    deepStrictEqual(swappedBundle('Fiber.runLoop: Not a valid effect: undefined'), true);
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of null (reading 'bind')")), false);
    deepStrictEqual(swappedBundle('not an error'), false);
    deepStrictEqual(swappedBundle(undefined), false);
  });
});
