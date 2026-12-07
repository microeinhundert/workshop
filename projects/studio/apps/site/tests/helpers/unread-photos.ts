/**
 * A chosen photo whose bytes the browser cannot read, as a file the user chose and then moved or deleted.
 */
class UnreadableFile extends File {
  /**
   * Errors, as a browser's read of a file it can no longer read does.
   */
  override stream = () => {
    return new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull: (controller) => {
        controller.error(new Error('unreadable'));
      },
    });
  };
}

/**
 * A chosen photo whose read never ends, as a large file on a slow disk.
 */
class EndlessFile extends File {
  /**
   * Delivers no bytes and never ends.
   */
  override stream = () => {
    return new ReadableStream<Uint8Array<ArrayBuffer>>();
  };
}

/**
 * A chosen PNG photo the browser cannot read.
 */
export const UNREADABLE_PHOTO = new UnreadableFile([], 'photo.png', {
  type: 'image/png',
});

/**
 * A chosen PNG photo the browser is still reading.
 */
export const ENDLESS_PHOTO = new EndlessFile([], 'photo.png', {
  type: 'image/png',
});
