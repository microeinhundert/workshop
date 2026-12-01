import { Array, Data, Function, Match, Number, Option, pipe, Predicate, Schema, String } from 'effect';
import { Headers } from 'effect/http';

import { type RangeHeader, RangeHeaderFromString, type RangeMember } from '#src/app/http/byte-range-header.ts';
import { EntityTagsFromString } from '#src/app/http/entity-tags.ts';

/**
 * How a request for a stored file is answered: with the whole file, with one byte range of it (both ends included),
 * with a refusal of its preconditions or range, or with a 304 for a copy the client already holds.
 */
export type FileAnswer = Data.TaggedEnum<{
  readonly BadRange: {
    readonly [Key in never]: never;
  };
  readonly Full: {
    readonly [Key in never]: never;
  };
  readonly NotModified: {
    readonly [Key in never]: never;
  };
  readonly Partial: {
    readonly end: number;
    readonly start: number;
  };
  readonly PreconditionFailed: {
    readonly [Key in never]: never;
  };
  readonly RangeNotSatisfiable: {
    readonly [Key in never]: never;
  };
}>;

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
 * The tag without its weak marker, the form `If-None-Match` compares.
 */
const opaqueTag = (tag: string) => {
  if (pipe(tag, String.startsWith('W/'))) {
    return pipe(tag, String.slice(2));
  }

  return tag;
};

/**
 * The headers that decide a file request's answer, decoded once.
 */
interface FileConditions {
  readonly ifMatch: readonly string[];
  readonly ifNoneMatch: readonly string[];
  readonly ifRange: string;
  readonly range: Option.Option<RangeHeader>;
}

/**
 * Decodes an entity-tag list header.
 */
const decodeEntityTags = Schema.decodeOption(EntityTagsFromString);

/**
 * Decodes a `Range` header.
 */
const decodeRangeHeader = Schema.decodeOption(RangeHeaderFromString);

/**
 * Decodes an `If-Range` header: its text without surrounding whitespace.
 */
const decodeTrimmed = Schema.decodeOption(Schema.Trim);

/**
 * The entity tags a header lists, none when it is absent.
 */
const tagsOf = (name: string, headers: Headers.Headers) => {
  return pipe(Headers.get(headers, name), Option.flatMap(decodeEntityTags), Option.getOrElse(Function.constant<readonly string[]>([])));
};

/**
 * Decodes the headers a file request's answer depends on, each once.
 */
const conditionsOf = (headers: Headers.Headers): FileConditions => {
  return {
    ifMatch: tagsOf('if-match', headers),
    ifNoneMatch: tagsOf('if-none-match', headers),
    ifRange: pipe(Headers.get(headers, 'if-range'), Option.flatMap(decodeTrimmed), Option.getOrElse(Function.constant(''))),
    range: Option.flatMap(Headers.get(headers, 'range'), decodeRangeHeader),
  };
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
const preconditionAnswer = ({ ifMatch, ifNoneMatch }: FileConditions, etag: Option.Option<string>) => {
  return Option.flatMap(etag, (tag) => {
    if (isRuledOutByIfMatch(ifMatch, tag)) {
      return Option.some<FileAnswer>(FILE_ANSWER.PreconditionFailed());
    }

    if (isNamedByIfNoneMatch(ifNoneMatch, tag)) {
      return Option.some<FileAnswer>(FILE_ANSWER.NotModified());
    }

    return Option.none();
  });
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
const ifRangeHolds = (condition: string, etag: Option.Option<string>) => {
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
const rangeHeaderAnswer = (header: RangeHeader, { ifRange }: FileConditions, { etag, size }: FileRequest) => {
  return Match.value(header).pipe(
    Match.tag('Ignored', () => {
      return FILE_ANSWER.Full();
    }),
    Match.tag('Malformed', () => {
      return FILE_ANSWER.BadRange();
    }),
    Match.tag('Set', ({ members }) => {
      if (size === 0 || !ifRangeHolds(ifRange, etag)) {
        return FILE_ANSWER.Full();
      }

      return rangeAnswer(members, size);
    }),
    Match.exhaustive,
  );
};

/**
 * Decides how to answer a request for a stored file, in the order of RFC 9110: a failed `If-Match` is a `412`, an
 * `If-None-Match` naming the file's ETag a `304`, and a `GET` with a `Range` of a file that is served in ranges the one
 * range, or a refusal of it; anything else is the whole file.
 */
export const answerFileRequest = (request: FileRequest): FileAnswer => {
  const conditions = conditionsOf(request.headers);
  const precondition = preconditionAnswer(conditions, request.etag);

  if (Option.isSome(precondition)) {
    return precondition.value;
  }

  if (!request.acceptsRanges || request.method !== 'GET' || Option.isNone(conditions.range)) {
    return FILE_ANSWER.Full();
  }

  return rangeHeaderAnswer(conditions.range.value, conditions, request);
};
