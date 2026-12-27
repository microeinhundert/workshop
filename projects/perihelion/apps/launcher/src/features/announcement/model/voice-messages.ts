import { Schema } from 'effect';

import { AnnouncementSounds, AnnouncementWords } from '#src/features/announcement/model/announcement.ts';

/**
 * The bytes of the files the voice speaks with.
 */
export const VoiceBytes = Schema.Struct({
  config: Schema.Uint8Array,
  model: Schema.Uint8Array,
  runtime: Schema.Uint8Array,
  tokenizer: Schema.Uint8Array,
  voice: Schema.Uint8Array,
});

/**
 * The bytes of the files the voice speaks with.
 */
export type VoiceBytes = typeof VoiceBytes.Type;

/**
 * What the thread of the voice is asked: to speak the words, with all it needs for it.
 */
export const VoiceRequest = Schema.Struct({
  bytes: VoiceBytes,
  words: AnnouncementWords,
});

/**
 * What it answers: the sounds, why there are none, or the name of the error it crashed with.
 */
export const VoiceAnswer = Schema.TaggedUnion({
  Crashed: {
    error: Schema.String,
  },
  Failed: {
    reason: Schema.String,
  },
  Spoken: {
    sounds: AnnouncementSounds,
  },
});

/**
 * What it answers.
 */
export type VoiceAnswer = typeof VoiceAnswer.Type;
