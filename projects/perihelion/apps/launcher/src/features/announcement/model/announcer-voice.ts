import { Context, type Effect } from 'effect';

import type { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementSounds, AnnouncementWords } from '#src/features/announcement/model/announcement.ts';

/**
 * The voice of the Opening.
 */
interface AnnouncerVoicePort {
  /**
   * Speaks both parts of an announcement. The same words sound the same each time.
   */
  readonly speak: (words: AnnouncementWords) => Effect.Effect<AnnouncementSounds, VoiceFailed | VoiceMissing>;
}

/**
 * The voice of the Opening, which speaks on this machine and asks nothing of any other.
 */
export class AnnouncerVoice extends Context.Service<AnnouncerVoice, AnnouncerVoicePort>()('@microeinhundert/perihelion-launcher/features/announcement/model/announcer-voice/AnnouncerVoice') {}
