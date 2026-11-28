import type { Record } from 'effect';

/**
 * The helpers whose one required argument is the data (`self`, or the `collection` of a conversion), by module, so a bare
 * reference is a `pipe` step: `pipe(value, String.trimEnd)`. Constructors that wrap a value (`Effect.succeed`,
 * `Option.some`) take a `value` rather than data and are left out; `Effect.fromOption`, which converts an Option, is the
 * one listed by hand.
 */
export const UNARY_NAMES: Record.ReadonlyRecord<string, string> = {
  Array: `
        copy dedupe dedupeAdjacent ensure flatten fromIterable fromOption fromRecord getFailures
        getSomes getSuccesses group head headNonEmpty init initNonEmpty isArray isArrayEmpty
        isArrayNonEmpty isReadonlyArrayEmpty isReadonlyArrayNonEmpty last lastNonEmpty length reverse
        separate tail tailNonEmpty unappend unprepend unzip
    `,
  BigInt: `
        multiplyAll sumAll
    `,
  Boolean: `
        every not some
    `,
  Chunk: `
        compact dedupe dedupeAdjacent flatten fromArrayUnsafe fromIterable fromNonEmptyArrayUnsafe head
        headNonEmpty headUnsafe isEmpty isNonEmpty last lastNonEmpty lastUnsafe reverse separate size
        tail tailNonEmpty toArray toReadonlyArray unzip
    `,
  DateTime: `
        formatIso formatIsoDate formatIsoDateUtc formatIsoOffset formatIsoZoned isFuture isFutureUnsafe
        isPast isPastUnsafe isUtc isZoned removeTime setZoneCurrent toDate toDateUtc toEpochMillis
        toEpochSeconds toParts toPartsUtc toUtc zoneToString zonedOffset zonedOffsetIso
    `,
  Duration: `
        abs format formatIso isFinite isNegative isPositive isZero negate parts toDays toHours toMicros
        toMillis toMinutes toNanos toSeconds toWeeks
    `,
  Effect: `
        asSome asVoid awaitAllChildren cached catchNoSuchElement eventually exit flatten flip fromOption
        head interruptible isFailure isSuccess option orDie result sandbox scoped timed transposeOption
        uninterruptible
    `,
  Equivalence: `
        combineAll
    `,
  HashMap: `
        beginMutation compact endMutation entries isEmpty keys size toEntries toValues values
    `,
  HashSet: `
        isEmpty size
    `,
  Iterable: `
        dedupeAdjacent flatten forever fromRecord getFailures getSomes getSuccesses group head
        headUnsafe isEmpty size
    `,
  Number: `
        multiplyAll sumAll
    `,
  Option: `
        asVoid firstSomeOf flatten fromIterable getFailure getOrNull getOrThrow getOrUndefined
        getSuccess isNone isSome toArray
    `,
  Order: `
        combineAll
    `,
  Predicate: `
        every not some
    `,
  Record: `
        getFailures getSomes getSuccesses isEmptyReadonlyRecord isEmptyRecord keys separate size
        toEntries values
    `,
  Result: `
        flip getFailure getOrNull getOrThrow getOrUndefined getSuccess isFailure isSuccess merge
        transposeOption
    `,
  Stream: `
        accumulate changes chunks collect drain encodeText flattenArray flattenIterable flattenTake
        forever mkArrayBuffer mkString mkUint8Array orDie result runCollect runCount runDrain runHead
        runLast runSum scoped splitLines toAsyncIterable toAsyncIterableEffect toPull zipWithIndex
        zipWithNext zipWithPrevious zipWithPreviousAndNext
    `,
  String: `
        camelCase camelToSnake capitalize configCase constantCase isEmpty isNonEmpty isWellFormed
        kebabCase kebabToSnake length linesIterator pascalCase pascalToSnake snakeCase snakeToCamel
        snakeToKebab snakeToPascal stripMargin toLowerCase toUpperCase toWellFormed trim trimEnd
        trimStart uncapitalize
    `,
  Struct: `
        keys
    `,
};
