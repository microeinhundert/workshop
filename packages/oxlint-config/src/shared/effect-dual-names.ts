import type { Record } from 'effect';

/**
 * The helpers that take their data first or last (`Function.dual`, or the same pair of overloads), by module and by the
 * number of required arguments of the data-first call: `Option.getOrElse(maybe, f)` passes 2, `Option.getOrElse(f)` is
 * its data-last form. A helper whose data-last form takes as many arguments as its data-first form (an optional
 * `options` last argument) is left out, because a call of that many arguments does not say which form it is. The list is
 * read from `node_modules/effect/src/<Module>.ts`, and `tests/shared/effect-helpers.test.ts` asserts that it still matches.
 */
export const DUAL_NAMES: Record.ReadonlyRecord<string, Record.ReadonlyRecord<string, string>> = {
  Array: {
    2: `
        append appendAll bindTo cartesian chop chunksOf contains countBy dedupeAdjacentWith dedupeWith
        difference drop dropRight dropWhile dropWhileFilter every extend filter filterMap findFirst
        findFirstIndex findFirstWithIndex findLast findLastIndex flatMap flatMapNullishOr forEach get
        getUnsafe groupBy groupWith intersection intersperse join map match matchLeft matchRight max min
        modifyHeadNonEmpty modifyLastNonEmpty partition prepend prependAll remove rotate setHeadNonEmpty
        setLastNonEmpty some sort span split splitAt splitAtNonEmpty splitWhere take takeRight takeWhile
        takeWhileFilter union window zip
      `,
    3: `
        bind cartesianWith insertAt mapAccum modify pad reduce reduceRight replace scan scanRight
        sortWith unionWith zipWith
      `,
  },
  BigInt: {
    2: `
        between clamp divide divideUnsafe gcd isGreaterThan isGreaterThanOrEqualTo isLessThan
        isLessThanOrEqualTo lcm max min multiply nthRoot nthRootUnsafe remainder subtract sum
      `,
  },
  Boolean: {
    2: `
        and eqv implies nand nor or xor
      `,
  },
  Chunk: {
    2: `
        append appendAll chunksOf contains difference drop dropRight dropWhile every filter filterMap
        filterMapWhile findFirst findFirstIndex findLast findLastIndex flatMap forEach get getUnsafe
        intersection join map partition prepend prependAll remove some sort split splitAt
        splitNonEmptyAt splitWhere take takeRight takeWhile union zip
      `,
    3: `
        mapAccum modify reduce reduceRight replace sortWith zipWith
      `,
  },
  DateTime: {
    2: `
        add addDuration between clamp distance formatIntl getPart getPartUtc isGreaterThan
        isGreaterThanOrEqualTo isLessThan isLessThanOrEqualTo mapEpochMillis match max min mutateUtc
        setParts setPartsUtc subtract subtractDuration withCurrentZone withCurrentZoneNamed
        withCurrentZoneOffset withDate withDateUtc
      `,
  },
  Duration: {
    2: `
        between clamp divide divideUnsafe equals isGreaterThan isGreaterThanOrEqualTo isLessThan
        isLessThanOrEqualTo match max min subtract sum times
      `,
    3: `
        matchPair
      `,
  },
  Effect: {
    2: `
        andThen as bindTo cachedInvalidateWithTTL cachedWithTTL catchCause catchDefect catchEager delay
        ensuring filterMap findFirst findFirstFilter flatMap flatMapEager map mapBoth mapBothEager
        mapEager mapError mapErrorEager match matchCause matchCauseEager matchCauseEffect
        matchCauseEffectEager matchEager matchEffect onError onExit onInterrupt orElseSucceed
        provideContext repeat replicate request retry schedule setContext tap tapCause tapDefect
        tapError timeout timeoutOption timeoutOrElse unwrapReason updateContext when withLogSpan
        withLogger withTracer withTracerEnabled withTracerTiming
      `,
    3: `
        bind catchCauseFilter catchCauseIf filterMapOrElse filterOrElse onErrorFilter onErrorIf
        onExitFilter onExitIf provideService provideServiceEffect reduce repeatOrElse retryOrElse
        scheduleFrom tapCauseFilter tapCauseIf tapErrorTag updateService
      `,
  },
  Equivalence: {
    2: `
        combine mapInput
      `,
  },
  HashMap: {
    2: `
        every filter filterMap findFirst flatMap forEach get getUnsafe has hasBy map mutate remove
        removeMany setMany some union
      `,
    3: `
        getHash hasHash modify modifyAt reduce set
      `,
    4: `
        modifyHash
      `,
  },
  HashSet: {
    2: `
        add difference every filter has intersection isSubset map remove some union
      `,
    3: `
        reduce
      `,
  },
  Iterable: {
    2: `
        append appendAll cartesian chunksOf contains countBy dedupeAdjacentWith drop filter filterMap
        filterMapWhile findFirst findLast flatMap flatMapNullishOr forEach groupBy groupWith intersperse
        map prepend prependAll repeat some take takeWhile zip
      `,
    3: `
        cartesianWith reduce scan zipWith
      `,
  },
  Number: {
    2: `
        between clamp divide divideUnsafe isGreaterThan isGreaterThanOrEqualTo isLessThan
        isLessThanOrEqualTo max min multiply remainder round subtract sum
      `,
  },
  Option: {
    2: `
        andThen as bindTo contains exists filter filterMap flatMap flatMapNullishOr getOrElse
        getOrThrowWith map match orElse orElseResult orElseSome partitionMap product productMany tap
        zipLeft zipRight
      `,
    3: `
        bind reduceCompact zipWith
      `,
  },
  Order: {
    2: `
        combine mapInput
      `,
  },
  Predicate: {
    2: `
        and eqv hasProperty isTagged isTupleOf isTupleOfAtLeast mapInput nand nor or xor
      `,
  },
  Record: {
    2: `
        collect difference every filter filterMap findFirst fromIterableWith get has isSubrecord map
        mapEntries mapKeys partition pop remove some
      `,
    3: `
        intersection modify reduce replace set union
      `,
  },
  Result: {
    2: `
        andThen bindTo flatMap fromNullishOr fromOption getOrElse getOrThrowWith map mapBoth mapError
        match orElse tap
      `,
    3: `
        bind filterOrFail liftPredicate
      `,
  },
  Stream: {
    2: `
        aggregate as bindTo broadcast broadcastN buffer bufferArray catchCause catchDefect changesWith
        changesWithEffect concat cross debounce drainFork drop dropRight dropUntil dropUntilEffect
        dropWhile dropWhileEffect dropWhileFilter ensuring filter filterEffect filterMap filterMapEffect
        groupAdjacentBy grouped haltWhen interleave interruptWhen intersperse intersperseAffixes map
        mapArray mapArrayEffect mapBoth mapError mergeEffect mergeLeft mergeResult mergeRight onEnd
        onError onExit onFirst onStart orElseIfEmpty orElseSucceed peel pipeThrough pipeThroughChannel
        pipeThroughChannelOrFail prepend provideContext race rechunk repeat repeatElements retry run
        runForEach runForEachArray runForEachWhile runIntoQueue schedule share sliding split take
        takeRight takeWhile takeWhileEffect takeWhileFilter tapBoth tapCause tapDefect tapError tapSink
        throttle throttleEffect timeout timeoutOrElse toAsyncIterableWith toPubSub toPubSubTake toQueue
        transduce unwrapReason updateContext when zip zipFlatten zipLatest zipLeft zipRight
      `,
    3: `
        aggregateWithin catchCauseFilter catchCauseIf crossWith groupedWithin interleaveWith limitBytes
        provideService provideServiceEffect runFold runFoldEffect scan scanEffect slidingSize
        tapErrorTag updateService zipLatestWith zipWith zipWithArray
      `,
    4: `
        combine combineArray
      `,
  },
  String: {
    2: `
        at charAt charCodeAt codePointAt concat search split stripMarginWith takeLeft takeRight
      `,
  },
  Struct: {
    2: `
        assign evolve evolveEntries evolveKeys get map omit pick renameKeys
      `,
    3: `
        mapOmit mapPick
      `,
  },
  Tuple: {
    2: `
        appendElement appendElements evolve get map omit pick renameIndices
      `,
    3: `
        mapOmit mapPick
      `,
  },
};
