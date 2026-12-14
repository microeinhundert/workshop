import { assert, describe, it } from '@effect/vitest';
import { Array, ErrorReporter, Option, pipe, Record, String, Tuple } from 'effect';

import { readWidgetFailure } from '#src/app/ui/widget-failure-reading.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { CAUGHT_FAILURE } from '#tests/helpers/widget-failures.ts';

describe('Widget failure reading', () => {
  it('reads the type and stack of a failure and removes its message from the stack', () => {
    assert.deepStrictEqual(readWidgetFailure('error', CAUGHT_FAILURE), {
      errorType: 'RangeError',
      source: 'error',
      stack: 'RangeError: \n    at draw (https://sandbox.example/assets/widget.js:40:9)',
    });
  });

  it('reads the class name of an error and leaves its message out of its stack', () => {
    const report = readWidgetFailure('error', new TypeError('secret plans'));

    assert.strictEqual(report.errorType, 'TypeError');
    assert.deepStrictEqual(pipe(Option.fromUndefinedOr(report.stack), Option.map(String.startsWith('TypeError: \n'))), Option.some(true));
  });

  it('reads the tag of a tagged failure as its type', () => {
    const report = readWidgetFailure(
      'effect',
      ValidationError.make({
        message: 'secret plans',
      }),
    );

    assert.strictEqual(report.errorType, 'ValidationError');
  });

  it('reads a value that names no type as Unknown, without a stack', () => {
    assert.deepStrictEqual(readWidgetFailure('unhandledrejection', 'secret reason'), {
      errorType: 'Unknown',
      source: 'unhandledrejection',
    });
  });

  it('shortens a type name to the length a report carries', () => {
    const report = readWidgetFailure('error', {
      name: String.repeat('N', 200),
    });

    assert.strictEqual(report.errorType.length, 120);
  });

  it('shortens a stack to the length a report carries', () => {
    const report = readWidgetFailure('error', {
      name: 'Error',
      stack: String.repeat('s', 20_000),
    });

    assert.strictEqual(report.stack?.length, 16_384);
  });

  it('reads the scalar attributes a failure gives its error reporters', () => {
    const report = readWidgetFailure('effect', {
      [ErrorReporter.attributes]: {
        chosenSize: 4_000_000,
        chosenType: 'image/heic',
        hostError: 'TypeError',
        nested: {
          secret: 'plans',
        },
        retried: false,
      },
      name: 'PhotoUploadFailed',
    });

    assert.deepStrictEqual(report.attributes, {
      chosenSize: 4_000_000,
      chosenType: 'image/heic',
      hostError: 'TypeError',
      retried: false,
    });
  });

  it('reads a failure without attributes as a report without them', () => {
    assert.notProperty(readWidgetFailure('error', new TypeError('secret plans')), 'attributes');
  });

  it('bounds the attributes to the number and length a report carries', () => {
    const attributes = Record.fromEntries(
      Array.makeBy(20, (index) => {
        return Tuple.make(`attribute${index}`, String.repeat('v', 300));
      }),
    );

    const report = readWidgetFailure('effect', {
      [ErrorReporter.attributes]: {
        [String.repeat('k', 65)]: 'too long a key',
        ...attributes,
      },
      name: 'Error',
    });

    assert.deepStrictEqual(
      report.attributes,
      Record.fromEntries(
        Array.makeBy(16, (index) => {
          return Tuple.make(`attribute${index}`, String.repeat('v', 200));
        }),
      ),
    );
  });
});
