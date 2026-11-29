import { Array, ByteSize, Effect, Function, Match, pipe, Predicate, Stream, String } from 'effect';
import { type HttpServerError, type HttpServerRequest, Multipart } from 'effect/http';

import { FormTooLargeError } from '#src/app/http/inbound-failures.ts';

/**
 * Most parts a submitted form may have.
 */
const MAX_PARTS = 1000;

/**
 * Most files a submitted form may carry.
 */
const MAX_FILES = 20;

/**
 * Largest file or field a submitted form may carry.
 */
const MAX_PART_SIZE = ByteSize.mebibytes(2);

/**
 * Largest submitted form: all the files it may carry and a mebibyte of fields.
 */
const MAX_FORM_SIZE = ByteSize.mebibytes(MAX_FILES * 2 + 1);

/**
 * The limits a submitted form is read under.
 */
const FORM_LIMITS = Multipart.limitsServices({
  maxFieldSize: MAX_PART_SIZE,
  maxFileSize: MAX_PART_SIZE,
  maxParts: MAX_PARTS,
  maxTotalSize: MAX_FORM_SIZE,
});

/**
 * A form's text pairs and files, in the order they were posted.
 */
type FormPart = readonly [name: string, value: File | string];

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
 * A multipart part as a form part: a text part keeps its text and a file part its bytes as a file held in memory.
 */
const formPartOf = (part: Multipart.Part): Effect.Effect<FormPart, Multipart.MultipartError> => {
  if (Multipart.isField(part)) {
    return Effect.succeed([part.key, part.value]);
  }

  return Effect.map(part.contentEffect, (bytes): FormPart => {
    return [
      part.key,
      new File([new Uint8Array(bytes)], part.name, {
        type: part.contentType,
      }),
    ];
  });
};

/**
 * Reads a `multipart/form-data` body as a form: text parts become fields, file parts files held in memory.
 */
const multipartForm = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
  const parts = yield* Stream.runCollect(request.multipartStream);

  if (Array.filter(parts, Multipart.isFile).length > MAX_FILES) {
    return yield* tooLarge();
  }

  const formParts = yield* Effect.forEach(parts, formPartOf, {
    concurrency: 1,
  });

  return formOf(formParts);
});

/**
 * The media type of a request's `Content-Type`, lower case and without its parameters.
 */
const mediaTypeOf = (request: HttpServerRequest.HttpServerRequest) => {
  const [mediaType] = String.split(request.headers['content-type'] ?? '', ';');

  return pipe(mediaType, String.trim, String.toLowerCase);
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
 * The form a request posts, an empty form for a request that posts none. A body that cannot be parsed is an empty form,
 * which the form's schema then rejects, while a body over a limit of the parser fails the request.
 */
export const requestForm = (request: HttpServerRequest.HttpServerRequest) => {
  if (request.method === 'GET' || request.method === 'HEAD') {
    return Effect.succeed(new FormData());
  }

  return postedForm(request).pipe(
    Effect.provideContext(FORM_LIMITS),
    Effect.catchTags({
      HttpServerError: recoverRead,
      MultipartError: recoverRead,
    }),
  );
};
