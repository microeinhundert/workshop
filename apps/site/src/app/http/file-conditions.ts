import { Array, Data, Function, Number, Option, pipe, Predicate, String } from 'effect';
import { Headers } from 'effect/http';

/**
 * How a request for a stored file is answered: with the whole file, with one byte range of it (both ends included),
 * with a refusal of its preconditions or range, or with a 304 for a copy the client already holds.
 */
export type FileAnswer =
  | {
      readonly _tag: 'BadRange';
    }
  | {
      readonly _tag: 'Full';
    }
  | {
      readonly _tag: 'NotModified';
    }
  | {
      readonly _tag: 'Partial';
      readonly end: number;
      readonly start: number;
    }
  | {
      readonly _tag: 'PreconditionFailed';
    }
  | {
      readonly _tag: 'RangeNotSatisfiable';
    };

/**
 * Constructors and matchers of {@link FileAnswer}.
 */
export const FILE_ANSWER = Data.taggedEnum<FileAnswer>();

/**
 * What decides the answer: the request's method and headers and the file's size, strong ETag (quoted) and whether it
 * is served in byte ranges.
 */
export interface FileRequest {
  readonly acceptsRanges: boolean;
  readonly etag: Option.Option<string>;
  readonly headers: Headers.Headers;
  readonly method: string;
  readonly size: number;
}

/**
 * An entity tag as the header lists it: quoted, unless it is the `*` wildcard.
 */
const quoted = (tag: string) => {
  if (tag === '*' || /^(?:W\/)?".*"$/u.test(tag)) {
    return tag;
  }

  return `"${tag}"`;
};

/**
 * The tag without its weak marker, the form `If-None-Match` compares.
 */
const opaqueTag = (tag: string) => {
  if (pipe(tag, String.startsWith('W/'))) {
    return pipe(tag, String.slice(2));
  }

  return tag;
};

/**
 * The entity tags a header lists, quoted, none when it is absent.
 */
const tagsOf = (name: string, headers: Headers.Headers) => {
  const value = Option.getOrElse(Headers.get(headers, name), Function.constant(''));

  return pipe(String.split(value, ','), Array.map(String.trim), Array.filter(String.isNonEmpty), Array.map(quoted));
};

/**
 * Whether `If-Match` rules the file out: it lists tags and names neither the file's ETag (a strong comparison) nor `*`.
 */
const isRuledOutByIfMatch = (tags: readonly string[], etag: string) => {
  if (Array.isReadonlyArrayEmpty(tags) || Array.contains(tags, '*')) {
    return false;
  }

  return pipe(etag, String.startsWith('W/')) || !Array.contains(tags, etag);
};

/**
 * Whether `If-None-Match` names the file's ETag or `*` (a weak comparison).
 */
const isNamedByIfNoneMatch = (tags: readonly string[], etag: string) => {
  return Array.contains(tags, '*') || Array.contains(Array.map(tags, opaqueTag), opaqueTag(etag));
};

/**
 * The answer a request's preconditions give, if they give one: `412` for a failed `If-Match`, else `304` for an
 * `If-None-Match` that names the file's ETag.
 */
const preconditionAnswer = ({ etag, headers }: FileRequest) => {
  return Option.flatMap(etag, (tag) => {
    if (isRuledOutByIfMatch(tagsOf('if-match', headers), tag)) {
      return Option.some<FileAnswer>(FILE_ANSWER.PreconditionFailed());
    }

    if (isNamedByIfNoneMatch(tagsOf('if-none-match', headers), tag)) {
      return Option.some<FileAnswer>(FILE_ANSWER.NotModified());
    }

    return Option.none();
  });
};

/**
 * One member of a `bytes=` set: an inclusive start and end, a start alone (to the end of the file) or an end alone
 * (the last bytes).
 */
interface RangeMember {
  readonly end: Option.Option<number>;
  readonly start: Option.Option<number>;
}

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

  if (Option.isNone(start) && Option.isNone(end)) {
    return Option.none();
  }

  if (isReversed(start, end)) {
    return Option.none();
  }

  return Option.some({
    end,
    start,
  });
};

/**
 * The members of a `Range` header's `bytes=` set; none when it is no such set or any member is malformed.
 */
const membersOf = (header: string) => {
  const set = pipe(header, String.match(/^\w+=(?<members>.+)$/u));

  return Option.flatMap(set, (match) => {
    return pipe(String.split(match.groups?.members ?? '', ','), Array.map(memberOf), Option.all);
  });
};

/**
 * Whether a range header names a unit other than bytes, which a server ignores.
 */
const hasUnknownUnit = (header: string) => {
  const unit = pipe(String.split(header, '='), Array.head, Option.getOrElse(Function.constant('')));

  return pipe(header, String.includes('=')) && /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u.test(unit) && pipe(unit, String.toLowerCase) !== 'bytes';
};

/**
 * Whether a bound is at least one.
 */
const isPositive = (bound: number) => {
  return bound > 0;
};

/**
 * Whether a start is inside a file of the given size.
 */
const isBefore = (size: number) => {
  return (from: number) => {
    return from < size;
  };
};

/**
 * Whether a member starts inside a file of the given size or, as a suffix, asks for at least one byte.
 */
const isSatisfiable = ({ end, start }: RangeMember, size: number) => {
  return Option.match(start, {
    onNone: () => {
      return Option.exists(end, isPositive);
    },
    onSome: isBefore(size),
  });
};

/**
 * The bytes a member names inside a file of the given size, clamped to it; none for a member no byte answers.
 */
const resolve = ({ end, start }: RangeMember, size: number) => {
  const last = size - 1;

  if (Option.isNone(start)) {
    return pipe(
      end,
      Option.filter(isPositive),
      Option.map((suffix) => {
        return {
          end: last,
          start: Number.max(0, size - suffix),
        };
      }),
    );
  }

  return pipe(
    start.value,
    Option.liftPredicate(isBefore(size)),
    Option.map((from) => {
      return {
        end: Option.match(end, {
          onNone: Function.constant(last),
          onSome: (to) => {
            return Number.min(to, last);
          },
        }),
        start: from,
      };
    }),
  );
};

/**
 * Whether `If-Range` lets the range apply: it is absent, or it is the file's strong ETag.
 */
const ifRangeHolds = (headers: Headers.Headers, etag: Option.Option<string>) => {
  const condition = Option.match(Headers.get(headers, 'if-range'), {
    onNone: Function.constant(''),
    onSome: String.trim,
  });

  if (String.isEmpty(condition)) {
    return true;
  }

  return Option.exists(etag, (tag) => {
    return /^".*"$/u.test(tag) && tag === condition;
  });
};

/**
 * The answer to a well-formed range set on a file of at least one byte: the one range, or `416` when none or several
 * of its members can be served.
 */
const rangeAnswer = (members: readonly RangeMember[], size: number) => {
  if (
    !Array.some(members, (member) => {
      return isSatisfiable(member, size);
    })
  ) {
    return FILE_ANSWER.RangeNotSatisfiable();
  }

  const [only, ...others] = pipe(
    members,
    Array.map((member) => {
      return resolve(member, size);
    }),
    Array.getSomes,
  );

  if (Predicate.isUndefined(only) || Array.isReadonlyArrayNonEmpty(others)) {
    return FILE_ANSWER.RangeNotSatisfiable();
  }

  return FILE_ANSWER.Partial(only);
};

/**
 * The answer to a `Range` header: ignored for a unit but bytes, a `400` when malformed, the whole file when `If-Range`
 * does not hold or the file is empty, else the range.
 */
const rangeHeaderAnswer = (header: string, { etag, headers, size }: FileRequest) => {
  if (hasUnknownUnit(header)) {
    return FILE_ANSWER.Full();
  }

  const members = membersOf(header);

  if (Option.isNone(members) || Array.isReadonlyArrayEmpty(members.value)) {
    return FILE_ANSWER.BadRange();
  }

  if (size === 0 || !ifRangeHolds(headers, etag)) {
    return FILE_ANSWER.Full();
  }

  return rangeAnswer(members.value, size);
};

/**
 * Decides how to answer a request for a stored file, in the order of RFC 9110: a failed `If-Match` is a `412`, an
 * `If-None-Match` naming the file's ETag a `304`, and a `GET` with a `Range` of a file that is served in ranges the one
 * range, or a refusal of it; anything else is the whole file.
 */
export const answerFileRequest = (request: FileRequest): FileAnswer => {
  const precondition = preconditionAnswer(request);

  if (Option.isSome(precondition)) {
    return precondition.value;
  }

  const range = Headers.get(request.headers, 'range');

  if (!request.acceptsRanges || request.method !== 'GET' || Option.isNone(range)) {
    return FILE_ANSWER.Full();
  }

  return rangeHeaderAnswer(range.value, request);
};
