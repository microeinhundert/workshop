import { Array, ByteSize, Effect, Function, Match, Option, pipe, Predicate, Schema, Stream, String } from 'effect';
import { type HttpServerError, type HttpServerRequest, Multipart } from 'effect/http';

import { FormTooLargeError } from '#src/app/http/inbound-failures.ts';
import { MediaTypeFromContentType } from '#src/app/http/media-type.ts';

/**
 * Most parts a submitted form may have.
 */
const MAX_PARTS = 1000;

/**
 * Largest size of one part of a multipart form and of a whole form's body (`MaxBodySize` also caps a URL-encoded form
 * at this size in total); the forms are short text.
 */
const MAX_FIELD_SIZE = ByteSize.kibibytes(64);

/**
 * The limits a submitted form is read under. The parser counts a part's headers against its size, so a limit of no
 * bytes would reject every part, fields included: a part is held to the size of a field and a file part is rejected
 * after.
 */
const FORM_LIMITS = Multipart.limitsServices({
  maxFieldSize: MAX_FIELD_SIZE,
  maxFileSize: MAX_FIELD_SIZE,
  maxParts: MAX_PARTS,
  maxTotalSize: MAX_FIELD_SIZE,
});

/**
 * A form's text pairs, in the order they were posted.
 */
type FormPart = readonly [name: string, value: string];

/**
 * A form holding the given parts.
 */
const formOf = (parts: readonly FormPart[]) => {
  const form = new FormData();

  Array.forEach(parts, ([name, value]) => {
    form.append(name, value);
  });

  return form;
};

/**
 * The failure of a form over one of the limits.
 */
const tooLarge = () => {
  return FormTooLargeError.make();
};

/**
 * Reads a URL-encoded body as a form: every pair becomes a field.
 */
const urlEncodedForm = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
  const { params } = yield* request.urlParamsBody;

  if (params.length > MAX_PARTS) {
    return yield* tooLarge();
  }

  return formOf(
    Array.map(params, ([name, value]): FormPart => {
      return [name, String.isString(value) ? value : ''];
    }),
  );
});

/**
 * Reads a `multipart/form-data` body as a form of its text parts. A form carries no files: the first file part fails
 * the read, before its bytes are collected.
 */
const multipartForm = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
  const fields = yield* request.multipartStream.pipe(
    Stream.mapEffect((part) => {
      if (Multipart.isField(part)) {
        return Effect.succeed(part);
      }

      return tooLarge();
    }),
    Stream.runCollect,
  );

  return formOf(
    Array.map(fields, (field): FormPart => {
      return [field.key, field.value];
    }),
  );
});

/**
 * Decodes the media type of a request's `Content-Type`, none when the request has none.
 */
const decodeMediaType = Schema.decodeOption(MediaTypeFromContentType);

/**
 * The media type of a request's `Content-Type`, empty when the request has none.
 */
const mediaTypeOf = (request: HttpServerRequest.HttpServerRequest) => {
  return pipe(Option.fromNullishOr(request.headers['content-type']), Option.flatMap(decodeMediaType), Option.getOrElse(Function.constant('')));
};

/**
 * What can fail while a body is read: the request's own reading, or the multipart parser.
 */
type ReadFailure = HttpServerError.HttpServerError | Multipart.MultipartError;

/**
 * Reads a posted body as a form; only URL-encoded and multipart bodies are forms.
 */
const postedForm = (request: HttpServerRequest.HttpServerRequest): Effect.Effect<FormData, FormTooLargeError | ReadFailure> => {
  const mediaType = mediaTypeOf(request);

  if (pipe(mediaType, String.startsWith('multipart/'))) {
    return multipartForm(request);
  }

  return Match.value(mediaType).pipe(
    Match.when('application/x-www-form-urlencoded', () => {
      return urlEncodedForm(request);
    }),
    Match.orElse(() => {
      return Effect.succeed(new FormData());
    }),
  );
};

/**
 * Whether a multipart body failed on one of the limits, not on its syntax.
 */
const isMultipartLimit = (error: Multipart.MultipartError) => {
  return Match.value(error.reason._tag).pipe(Match.whenOr('InternalError', 'Parse', Function.constFalse), Match.orElse(Function.constTrue));
};

/**
 * Whether a body that could not be read failed on one of the limits, not on its syntax.
 */
const isOverLimit = (error: ReadFailure) => {
  return Match.value(error).pipe(
    Match.tag('MultipartError', isMultipartLimit),
    Match.tag('HttpServerError', ({ reason }) => {
      return Predicate.isTagged(reason, 'RequestParseError') && reason.reason === 'BodyTooLarge';
    }),
    Match.exhaustive,
  );
};

/**
 * Recovers from a body that could not be read: an unparsable body is an empty form, a body over a limit a failure.
 */
const recoverRead = (error: ReadFailure) => {
  if (isOverLimit(error)) {
    return Effect.fail(tooLarge());
  }

  return Effect.succeed(new FormData());
};

/**
 * The form a request with a body posts, as `requestForm` reads it.
 */
const parsedForm = (request: HttpServerRequest.HttpServerRequest) => {
  return postedForm(request).pipe(
    Effect.provideContext(FORM_LIMITS),
    Effect.catchTags({
      HttpServerError: recoverRead,
      MultipartError: recoverRead,
    }),
  );
};

/**
 * The form a request posts, an empty form for a request that posts none. A body that cannot be parsed is an empty form,
 * which the form's schema then rejects, while a body over a limit of the parser fails the request.
 */
export const requestForm = (request: HttpServerRequest.HttpServerRequest) => {
  return Match.value(request.method).pipe(
    Match.whenOr('GET', 'HEAD', () => {
      return Effect.succeed(new FormData());
    }),
    Match.orElse(() => {
      return parsedForm(request);
    }),
  );
};
