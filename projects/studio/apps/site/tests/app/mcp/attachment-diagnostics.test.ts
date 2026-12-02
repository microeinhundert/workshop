import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { encodeJson, type WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Function, Schema } from 'effect';

import { AttachmentFailureContentSchema, attachmentFailureResult } from '#src/app/mcp/attachment-diagnostics.ts';
import { AttachmentError, AttachmentValidationBusy } from '#src/shared/model/attachment-failures.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { attachmentFailureOf, summaryText } from '#tests/helpers/tool-content.ts';

/**
 * Parses JSON log lines into their messages and annotations.
 */
const decodeLogs = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.fromJsonString(
      Schema.Struct({
        annotations: Schema.Record(Schema.String, Schema.Json),
        message: Schema.String,
      }),
    ),
  ),
);

/**
 * Decodes the host a rejected-URL log annotation names.
 */
const decodeRejectedHost = Schema.decodeUnknownEffect(
  Schema.Struct({
    host: Schema.String,
  }),
);

/**
 * First structured warning the Worker logged.
 */
const firstWarning = Effect.fn('firstWarning')(function* (fixture: Studio) {
  const warnings = yield* Effect.flatMap(fixture.loggedLines('warn'), decodeLogs);

  return yield* firstOf(warnings);
});

/**
 * Attaches a scene through MCP from the given native file fields that Studio must refuse, and returns the fixture,
 * the response and its machine-readable failure.
 */
const attachThroughMcp = Effect.fn('attachThroughMcp')(function* (file?: WireArguments) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');

  const response = yield* fixture.call('compose_attach_image', {
    draftId: draft.id,
    file,
    role: 'scene',
  });

  const failure = yield* attachmentFailureOf(response);

  return {
    failure,
    fixture,
    response,
  };
});

/**
 * Attachment whose file host refuses access.
 */
const forbiddenAttachment = Effect.gen(function* () {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  answerAlways(
    fixture.fetch,
    Function.constant(
      Promise.resolve(
        new Response(null, {
          status: 403,
        }),
      ),
    ),
  );
  yield* fixture.call('compose_attach_image', {
    draftId: draft.id,
    file: imageFile(),
    role: 'scene',
  });

  return fixture;
});

/**
 * Attaches a file from a URL the Studio must reject, returning the response and its warning log.
 */
const rejectedUrl = Effect.fn('rejectedUrl')(function* (downloadUrl: string) {
  const attempt = yield* attachThroughMcp({
    ...imageFile(),
    download_url: downloadUrl,
  });

  const warning = yield* firstWarning(attempt.fixture);

  return {
    ...attempt,
    log: warning.annotations,
  };
});

describe('Attachment diagnostics', () => {
  describe('upload failures', () => {
    it.effect('reports a missing native file input with an actionable code', () => {
      return Effect.gen(function* () {
        const { failure } = yield* attachThroughMcp();

        assert.strictEqual(failure.code, 'ATTACHMENT_FILE_INPUT_REQUIRED');
      });
    });

    it.effect('does not recommend retrying a missing file binding', () => {
      return Effect.gen(function* () {
        const { failure } = yield* attachThroughMcp();

        assert.isFalse(failure.retryable);
      });
    });

    it.effect('recommends retrying an upload that waited too long for other image checks', () => {
      return Effect.gen(function* () {
        const busy = AttachmentError.make({
          message: 'Studio is busy checking other images. Try again in a moment.',
          reason: AttachmentValidationBusy.make(),
        });

        const content = yield* Schema.decodeUnknownEffect(AttachmentFailureContentSchema)(attachmentFailureResult(busy).structuredContent);

        assert.deepStrictEqual(content.error, {
          code: 'ATTACHMENT_VALIDATION_BUSY',
          message: busy.message,
          retryable: true,
        });
      });
    });

    it.effect('records the upstream HTTP status in upload failure logs', () => {
      return Effect.gen(function* () {
        const fixture = yield* forbiddenAttachment;

        const warning = yield* firstWarning(fixture);

        assert.strictEqual(warning.message, 'compose_attachment_failed');
        assert.deepInclude(warning.annotations, {
          code: 'ATTACHMENT_HTTP_ERROR',
          httpStatus: 403,
          stage: 'download',
          tool: 'compose_attach_image',
        });
      });
    });

    it.effect('keeps file URLs and IDs out of upload diagnostics', () => {
      return Effect.gen(function* () {
        const fixture = yield* forbiddenAttachment;

        const lines = yield* fixture.everyLoggedLine;

        assert.notMatch(Array.join(lines, '\n'), /test-private|file-scene|oaiusercontent/u);
      });
    });
  });

  describe('URL rejections', () => {
    it.effect('records only the rejected HTTP hostname', () => {
      return Effect.gen(function* () {
        const { log } = yield* rejectedUrl('https://unknown.example/private-photo?signature=secret');

        const rejected = yield* decodeRejectedHost(log.rejectedUrl);

        assert.strictEqual(rejected.host, 'unknown.example');
      });
    });

    it.effect('logs a rejected non-HTTP file pointer with its rejection, no host and no download status', () => {
      return Effect.gen(function* () {
        const { failure, log } = yield* rejectedUrl('sediment://file-secret');

        assert.deepStrictEqual(
          [log, failure.rejectedUrl],
          [
            {
              code: 'ATTACHMENT_URL_UNSUPPORTED',
              rejectedUrl: {
                rejection: failure.rejectedUrl?.rejection,
              },
              stage: 'file_binding',
              tool: 'compose_attach_image',
            },
            {
              rejection: failure.rejectedUrl?.rejection,
            },
          ],
        );
      });
    });

    it.effect('reports why the URL was rejected in the structured failure', () => {
      return Effect.gen(function* () {
        const { failure } = yield* rejectedUrl('https://unknown.example/photo?signature=secret');

        assert.strictEqual(failure.rejectedUrl?.rejection, 'untrusted_host');
      });
    });

    it.effect('keeps signed URL secrets out of the failure response and logs', () => {
      return Effect.gen(function* () {
        const { log, response } = yield* rejectedUrl('https://private:password@unknown.example/private-photo?signature=secret#fragment');

        const summary = yield* summaryText(response);

        const captured = yield* encodeJson({
          log,
          structured: response.structuredContent,
          summary,
        });

        assert.notMatch(captured, /password|private-photo|signature|secret|fragment/u);
      });
    });

    it.effect('rejects an unsupported host before fetching it', () => {
      return Effect.gen(function* () {
        const { fixture } = yield* rejectedUrl('https://unknown.example/photo');

        assert.lengthOf(fixture.requests(''), 0);
      });
    });
  });
});
