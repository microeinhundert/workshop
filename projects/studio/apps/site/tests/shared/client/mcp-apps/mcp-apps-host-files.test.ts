import { assert, describe, it } from '@effect/vitest';
import { Effect, Exit, Option } from 'effect';

import { canUploadFiles, type FileHostWindow, uploadToHost } from '#src/shared/client/mcp-apps/mcp-apps-host-files.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The host's answer to an upload: the ID of the file.
 */
const uploadFile = () => {
  return Promise.resolve({
    fileId: 'file-1',
  });
};

/**
 * The host's answer to a link request: the download link of the file.
 */
const getFileDownloadUrl = ({ fileId }: { readonly fileId: string }) => {
  return Promise.resolve({
    downloadUrl: `https://files.example/${fileId}`,
  });
};

/**
 * A window whose host answers an upload with a file ID and a link request with a download link.
 */
const OFFERING: FileHostWindow = {
  openai: {
    getFileDownloadUrl,
    uploadFile,
  },
};

/**
 * The message an upload through the window fails with, none when it succeeds.
 */
const failureMessage = Effect.fnUntraced(function* (window: FileHostWindow) {
  const exit = yield* Effect.exit(uploadToHost(window)(PHOTO));

  return Exit.findErrorOption(exit).pipe(
    Option.map(({ message }) => {
      return message;
    }),
  );
});

describe('Host file uploads', () => {
  it('can upload through a window that holds both file operations of the host', () => {
    assert.isTrue(canUploadFiles(OFFERING));
  });

  it.each<{
    readonly host: string;
    readonly window: FileHostWindow;
  }>([
    {
      host: 'no file extension',
      window: {},
    },
    {
      host: 'no download link operation',
      window: {
        openai: {
          uploadFile,
        },
      },
    },
    {
      host: 'no upload operation',
      window: {
        openai: {
          getFileDownloadUrl,
        },
      },
    },
  ])('cannot upload through a host with $host', ({ window }) => {
    assert.isFalse(canUploadFiles(window));
  });

  it.effect('answers the file ID and the download link of the uploaded file', () => {
    return Effect.gen(function* () {
      const file = yield* uploadToHost(OFFERING)(PHOTO);

      assert.deepStrictEqual(file, {
        downloadUrl: 'https://files.example/file-1',
        fileId: 'file-1',
      });
    });
  });

  it.effect('fails with a reason for the user when the host offers no file upload', () => {
    return Effect.gen(function* () {
      const message = yield* failureMessage({});

      assert.deepStrictEqual(message, Option.some('This ChatGPT app cannot upload files.'));
    });
  });

  it.effect('fails with a reason for the user when the host refuses the upload', () => {
    return Effect.gen(function* () {
      const message = yield* failureMessage({
        openai: {
          getFileDownloadUrl,
          uploadFile: () => {
            return Promise.reject(new Error('quota'));
          },
        },
      });

      assert.deepStrictEqual(message, Option.some('ChatGPT could not upload this photo. Try again.'));
    });
  });

  it.effect('fails with a reason for the user when the upload answers without a file ID', () => {
    return Effect.gen(function* () {
      const message = yield* failureMessage({
        openai: {
          getFileDownloadUrl,
          uploadFile: () => {
            return Promise.resolve({
              file: 'file-1',
            });
          },
        },
      });

      assert.deepStrictEqual(message, Option.some('ChatGPT could not upload this photo. Try again.'));
    });
  });

  it.effect.each([
    {
      answer: 'is refused',
      linkAnswer: () => {
        return Promise.reject(new Error('expired'));
      },
    },
    {
      answer: 'carries no download link',
      linkAnswer: () => {
        return Promise.resolve({});
      },
    },
  ])('fails with a reason for the user when the request for the download link $answer', ({ linkAnswer }) => {
    return Effect.gen(function* () {
      const message = yield* failureMessage({
        openai: {
          getFileDownloadUrl: linkAnswer,
          uploadFile,
        },
      });

      assert.deepStrictEqual(message, Option.some('ChatGPT uploaded this photo but gave no link to it. Try again.'));
    });
  });
});
