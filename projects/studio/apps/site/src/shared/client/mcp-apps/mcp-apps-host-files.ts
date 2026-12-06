import { Effect, Option, Predicate, Schema, Struct } from 'effect';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { HostFileSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import type { HostFileId } from '#src/shared/model/host-file-id.ts';

/**
 * What the host answers a file operation with: JSON, untrusted until decoded.
 */
type HostAnswer = Promise<Schema.Json>;

/**
 * The file operations ChatGPT adds to a widget's window as `window.openai`, an extension of MCP Apps that other hosts
 * lack: each may be missing.
 */
export interface HostFileApi {
  /**
   * Answers a temporary download link of an uploaded file, as `{ downloadUrl }`.
   */
  readonly getFileDownloadUrl?: (request: { readonly fileId: HostFileId }) => HostAnswer;

  /**
   * Uploads a file the user chose to the host, answering its ID as `{ fileId }`.
   */
  readonly uploadFile?: (file: File) => HostAnswer;
}

/**
 * The window of a widget, as far as its file uploads use it: the host's file extension, when the host adds one.
 */
export interface FileHostWindow {
  readonly openai?: HostFileApi;
}

/**
 * The host's file operations an upload needs, once both are known to be there.
 */
interface HostUploads {
  readonly getFileDownloadUrl: NonNullable<HostFileApi['getFileDownloadUrl']>;
  readonly uploadFile: NonNullable<HostFileApi['uploadFile']>;
}

/**
 * What the user is told when the host offers no file upload.
 */
const UPLOADS_UNAVAILABLE = 'This ChatGPT app cannot upload files.';

/**
 * What the user is told when the host could not upload the photo.
 */
const UPLOAD_FAILED = 'ChatGPT could not upload this photo. Try again.';

/**
 * What the user is told when the host uploaded the photo but gave no link to it.
 */
const LINK_FAILED = 'ChatGPT uploaded this photo but gave no link to it. Try again.';

/**
 * Decodes the host's answer to an upload as the uploaded file's ID.
 */
const decodeUploaded = Schema.decodeUnknownEffect(HostFileSchema.mapFields(Struct.pick(['fileId'])));

/**
 * Decodes the host's answer to a link request as the file's download link.
 */
const decodeLink = Schema.decodeUnknownEffect(HostFileSchema.mapFields(Struct.pick(['downloadUrl'])));

/**
 * A failed request to the host, with the message the user is shown and what caused it.
 */
const hostFailure = (message: string) => {
  return (cause: unknown) => {
    return HostRequestFailed.make({
      cause,
      message,
    });
  };
};

/**
 * Asks the host for something and decodes its answer; a refused request or an answer of another shape fails with the
 * message the user is shown.
 */
const askHost = Effect.fnUntraced(function* <Type>(request: () => HostAnswer, decode: (answer: Schema.Json) => Effect.Effect<Type, Schema.SchemaError>, message: string) {
  const answer = yield* Effect.tryPromise({
    catch: hostFailure(message),
    try: request,
  });

  return yield* Effect.mapError(decode(answer), hostFailure(message));
});

/**
 * The host's file operations an upload needs, if the widget's window holds both.
 */
const hostUploads = ({ openai }: FileHostWindow): Option.Option<HostUploads> => {
  const uploadFile = openai?.uploadFile;
  const getFileDownloadUrl = openai?.getFileDownloadUrl;

  if (!Predicate.isFunction(uploadFile) || !Predicate.isFunction(getFileDownloadUrl)) {
    return Option.none();
  }

  return Option.some({
    getFileDownloadUrl: getFileDownloadUrl.bind(openai),
    uploadFile: uploadFile.bind(openai),
  });
};

/**
 * Whether the host adds the file operations an upload needs to the widget's window.
 */
export const canUploadFiles = (window: FileHostWindow) => {
  return Option.isSome(hostUploads(window));
};

/**
 * Uploads a file through the host's file operations and answers its ID and download link.
 */
const uploadThrough = Effect.fnUntraced(function* (uploads: HostUploads, file: File) {
  const { fileId } = yield* askHost(
    () => {
      return uploads.uploadFile(file);
    },
    decodeUploaded,
    UPLOAD_FAILED,
  );

  const { downloadUrl } = yield* askHost(
    () => {
      return uploads.getFileDownloadUrl({
        fileId,
      });
    },
    decodeLink,
    LINK_FAILED,
  );

  return HostFileSchema.make({
    downloadUrl,
    fileId,
  });
});

/**
 * Uploads a file the user chose to the host and answers its ID and download link; it fails with the message the user
 * is shown when the host offers no file upload, refuses it or answers in another shape.
 */
export const uploadToHost = (window: FileHostWindow) => {
  return (file: File) => {
    return Option.match(hostUploads(window), {
      onNone: () => {
        return Effect.fail(
          HostRequestFailed.make({
            message: UPLOADS_UNAVAILABLE,
          }),
        );
      },
      onSome: (uploads) => {
        return uploadThrough(uploads, file);
      },
    });
  };
};
