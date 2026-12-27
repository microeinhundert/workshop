import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A file the voice speaks with cannot be read: this build of the Launcher came without the voice, or was damaged.
 */
export class VoiceMissing extends Schema.TaggedError<
  VoiceMissing,
  {
    readonly brand: unique symbol;
  }
>()('VoiceMissing', {
  cause: ServerOnlyCause,
  /**
   * The name of the file.
   */
  file: Schema.String,
}) {}

/**
 * The voice did not speak: the model did not load, broke off, gave no sound or took too long.
 */
export class VoiceFailed extends Schema.TaggedError<
  VoiceFailed,
  {
    readonly brand: unique symbol;
  }
>()('VoiceFailed', {
  /**
   * What was thrown, where something was. It may hold what was to be said, so it goes into no log.
   */
  cause: ServerOnlyCause,
  /**
   * Why, in words of the Launcher's own or of the model's, never with what was to be said.
   */
  reason: Schema.String,
}) {
  /**
   * The reason, for whoever prints it as a crash.
   */
  override get message() {
    return this.reason;
  }
}

/**
 * An announcement could not be kept on the disk, so nobody can ask for it.
 */
export class AnnouncementNotKept extends Schema.TaggedError<
  AnnouncementNotKept,
  {
    readonly brand: unique symbol;
  }
>()('AnnouncementNotKept', {
  cause: ServerOnlyCause,
}) {}

/**
 * The failures an announcement may end with.
 */
export const AnnouncementFailure = Schema.Union([VoiceMissing, VoiceFailed, AnnouncementNotKept]);

/**
 * A failure an announcement may end with.
 */
export type AnnouncementFailure = typeof AnnouncementFailure.Type;
