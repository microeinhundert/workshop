import { Array, Number, Option, pipe, Schema, SchemaGetter, String } from 'effect';

/**
 * One member of a `bytes=` set: an inclusive start and end, a start alone (to the end of the file) or an end alone
 * (the last bytes).
 */
export const RangeMemberSchema = Schema.Struct({
  end: Schema.Option(Schema.Finite),
  start: Schema.Option(Schema.Finite),
});

/**
 * One member of a `bytes=` set, as {@link RangeMemberSchema} decodes it.
 */
export type RangeMember = typeof RangeMemberSchema.Type;

/**
 * A `Range` header that names a unit a server ignores, which is every unit but bytes.
 */
const IgnoredRangeSchema = Schema.TaggedStruct('Ignored', {});

/**
 * A `Range` header that cannot be served: a malformed set, or one without members.
 */
const MalformedRangeSchema = Schema.TaggedStruct('Malformed', {});

/**
 * A `bytes=` set of at least one well-formed member.
 */
const RangeSetSchema = Schema.TaggedStruct('Set', {
  members: Schema.Array(RangeMemberSchema),
});

/**
 * What a `Range` header asks for: nothing a server honours, a `bytes=` set, or a set that is malformed.
 */
const RangeHeaderSchema = Schema.Union([IgnoredRangeSchema, MalformedRangeSchema, RangeSetSchema]);

/**
 * What a `Range` header asks for, as {@link RangeHeaderSchema} decodes it.
 */
export type RangeHeader = typeof RangeHeaderSchema.Type;

/**
 * The shape of one member of a `bytes=` set, `start-end`, `start-` or `-suffix`.
 */
const RANGE_MEMBER = /^(?<start>\d*)-(?<end>\d*)$/u;

/**
 * A range bound read from its digits, capped at the largest safe integer; absent digits are no bound.
 */
const boundOf = (digits: string) => {
  return pipe(
    digits,
    Option.liftPredicate(String.isNonEmpty),
    Option.flatMap(Number.parse),
    Option.map((bound) => {
      return Number.min(bound, globalThis.Number.MAX_SAFE_INTEGER);
    }),
  );
};

/**
 * Whether both bounds are given and the start is after the end.
 */
const isReversed = (start: Option.Option<number>, end: Option.Option<number>) => {
  return Option.exists(start, (from) => {
    return Option.exists(end, (to) => {
      return from > to;
    });
  });
};

/**
 * One member of a `bytes=` set, none when it is malformed: it names no bound or its start is after its end.
 */
const memberOf = (text: string): Option.Option<RangeMember> => {
  const match = pipe(String.trim(text), String.match(RANGE_MEMBER));

  if (Option.isNone(match)) {
    return Option.none();
  }

  const start = boundOf(match.value.groups?.start ?? '');
  const end = boundOf(match.value.groups?.end ?? '');

  if ((Option.isNone(start) && Option.isNone(end)) || isReversed(start, end)) {
    return Option.none();
  }

  return Option.some({
    end,
    start,
  });
};

/**
 * The members of a `Range` header's set; none when it is no such set or any member is malformed.
 */
const membersOf = (header: string) => {
  const set = pipe(header, String.match(/^\w+=(?<members>.+)$/u));

  return Option.flatMap(set, (match) => {
    return pipe(String.split(match.groups?.members ?? '', ','), Array.map(memberOf), Option.all);
  });
};

/**
 * Whether a unit is a token other than `bytes`.
 */
const isOtherUnit = (unit: string) => {
  return /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u.test(unit) && pipe(unit, String.toLowerCase) !== 'bytes';
};

/**
 * Whether a range header names a unit other than bytes, which a server ignores.
 */
const hasUnknownUnit = (header: string) => {
  const unit = pipe(String.split(header, '='), Array.headNonEmpty);

  return pipe(header, String.includes('=')) && isOtherUnit(unit);
};

/**
 * What a `Range` header's text asks for: a malformed set, or a set without members, is malformed.
 */
const rangeHeaderOf = (header: string): RangeHeader => {
  if (hasUnknownUnit(header)) {
    return IgnoredRangeSchema.make({});
  }

  const members = membersOf(header);

  if (Option.isNone(members) || Array.isReadonlyArrayEmpty(members.value)) {
    return MalformedRangeSchema.make({});
  }

  return RangeSetSchema.make({
    members: members.value,
  });
};

/**
 * A `Range` header decoded from its text. Every text decodes: a header that cannot be served is `Malformed`, so the
 * request's preconditions are still decided before it is refused.
 */
export const RangeHeaderFromString = Schema.String.pipe(
  Schema.decodeTo(RangeHeaderSchema, {
    decode: SchemaGetter.transform(rangeHeaderOf),
    encode: SchemaGetter.forbiddenEncoding,
  }),
);
