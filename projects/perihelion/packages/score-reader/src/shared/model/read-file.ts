import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, Function, Option, Result, Schema, type SchemaAST } from 'effect';

import { foundIn, type Refused, refusedFor, versionFound } from '#src/shared/model/file-refusals.ts';
import { type Found, foundBy } from '#src/shared/model/reading-rules.ts';
import { MOST_NESTED, scanJson, type Scanned } from '#src/shared/model/scan-json.ts';
import type { Telling } from '#src/shared/model/told-issue.ts';

/**
 * The most values of a file whose every field that is wrong by itself is told: several times those of the longest
 * Score. Each refusal takes about 1.5 KB until the first hundred are taken, so a file of 16 MiB that is wrong
 * everywhere would run out of memory. Of a larger file the first is told alone.
 */
const MOST_JUDGED = 250_000;

/**
 * How much is told of a file with this many commas, about as many as it has values.
 */
const tellingOf = ({ commas }: Scanned): Telling => {
  if (commas > MOST_JUDGED) {
    return 'first';
  }

  return 'every';
};

/**
 * How a file is read: a field the format does not have is refused, as the Stage refuses it.
 */
const STRICTLY = LookupTable.make<Telling, SchemaAST.ParseOptions>({
  every: {
    errors: 'all',
    onExcessProperty: 'error',
  },
  first: {
    errors: 'first',
    onExcessProperty: 'error',
  },
});

/**
 * A document of the format, as far as reading its files goes.
 */
interface Format<Document> {
  readonly document: Schema.Codec<Document, unknown>;

  /**
   * The size of the largest file of one.
   */
  readonly largest: ByteSize.ByteSize;
  readonly version: number;
}

/**
 * Why a file is refused, with the failure of the Schema or of the parser where there is one.
 */
export interface FileRefused extends Refused {
  readonly cause: Option.Option<Schema.SchemaError>;
}

/**
 * Whether a text is too large for a file. Most are far from it, and are not counted.
 */
const isTooLarge = (text: string, largest: ByteSize.ByteSize) => {
  const most = ByteSize.toNumberUnsafe(largest);

  // A character of a string takes one to three bytes.
  if (text.length * 3 <= most) {
    return false;
  }

  return text.length > most || new TextEncoder().encode(text).length > most;
};

/**
 * Why a file is refused as a whole, without a look at what it says.
 */
const refusedWhole = (found: Found): FileRefused => {
  return {
    ...refusedFor(null, [found]),
    cause: Option.none(),
  };
};

/**
 * All that a JSON parser gives. `Schema.Json` would refuse a number that is too large for a double, and
 * with it the whole file: here it passes, so that the document's own refusal of it is told with its place.
 */
const Parsed = Schema.declare((_given): _given is Schema.Json => {
  return true;
});

/**
 * Reads the text of a file as JSON.
 */
const parseJson = Schema.decodeResult(Schema.fromJsonString(Parsed));

/**
 * Why a text that the parser refuses is refused.
 */
const refusedSyntax = (cause: Schema.SchemaError): FileRefused => {
  const refused = refusedWhole(
    foundBy('strict-json', {
      message: `the file is no JSON: ${cause.message}`,
      path: [],
    }),
  );

  return {
    ...refused,
    cause: Option.some(cause),
  };
};

/**
 * What the scan and the Schema found in a file.
 */
interface Finding {
  readonly cause: Option.Option<Schema.SchemaError>;
  readonly scanned: Scanned;
}

/**
 * Why a file is refused that the scan or the Schema found something in. It is parsed once more, for
 * its version, its keys and the IDs of its Clips: only a file that is refused has to wait for that.
 */
const refusedDocument = (text: string, version: number, { cause, scanned }: Finding): FileRefused => {
  const parsed = parseJson(text);

  if (Result.isFailure(parsed)) {
    return refusedSyntax(parsed.failure);
  }

  const json = parsed.success;
  const other = versionFound(json, version);

  if (Option.isSome(other)) {
    return {
      ...refusedFor(json, [other.value]),
      cause,
    };
  }

  const refused = Option.match(cause, {
    onNone: Function.constant<readonly Found[]>([]),
    onSome: ({ issue }) => {
      return foundIn(json, issue, tellingOf(scanned));
    },
  });

  const { count, refusals } = refusedFor(json, [...scanned.found, ...refused]);

  return {
    cause,
    count: count + scanned.more,
    refusals,
  };
};

/**
 * What the scan finds in a text, or why the text is refused before it is parsed.
 */
const requireScanned = (text: string, largest: ByteSize.ByteSize): Result.Result<Scanned, FileRefused> => {
  if (isTooLarge(text, largest)) {
    return Result.fail(
      refusedWhole(
        foundBy('file-size', {
          message: `the file is larger than ${ByteSize.format(largest, {
            system: 'binary',
          })}`,
          path: [],
        }),
      ),
    );
  }

  const scanned = scanJson(text);

  if (scanned.deepest > MOST_NESTED) {
    return Result.fail(
      refusedWhole(
        foundBy('nesting', {
          message: `the file is nested deeper than ${MOST_NESTED}`,
          path: [],
        }),
      ),
    );
  }

  return Result.succeed(scanned);
};

/**
 * What reads the text of the files of one document. Its Schema is not compiled (`SchemaJITCompiler`): that
 * saves nothing here, since Effect does not compile a parser that refuses the fields it does not know.
 */
export const fileReaderOf = <Document>({ document, largest, version }: Format<Document>) => {
  const decode = Schema.decodeEffect(Schema.fromJsonString(document));

  return Effect.fnUntraced(function* (text: string) {
    const scanned = yield* Effect.fromResult(requireScanned(text, largest));

    const read = yield* decode(text, STRICTLY.get(tellingOf(scanned))).pipe(
      Effect.mapError((cause) => {
        return refusedDocument(text, version, {
          cause: Option.some(cause),
          scanned,
        });
      }),
    );

    if (Array.isReadonlyArrayNonEmpty(scanned.found)) {
      return yield* Effect.fail(
        refusedDocument(text, version, {
          cause: Option.none(),
          scanned,
        }),
      );
    }

    return read;
  });
};
