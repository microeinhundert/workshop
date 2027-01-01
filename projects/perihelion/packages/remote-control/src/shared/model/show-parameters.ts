// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';
import { ActIndex, BarIndex, Beat, ClockTempo, CueBeat, PhraseBeat, PhraseIndex, ScoreSeconds, Seconds } from '#src/shared/model/show-measures.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * Which CO2 jets blast, bit j for jet j, 0 to 63: jets 0 to 2 on
 * the audience's left from the centre out, 3 to 5 on the right.
 */
export const JetMask = Schema.Int.check(between(0, 63)).pipe(Schema.brand('JetMask'));

/**
 * How many pieces of confetti the cannons throw together, 0 to a million.
 */
export const ConfettiPieces = Schema.Int.check(between(0, 1_000_000)).pipe(Schema.brand('ConfettiPieces'));

/**
 * How an answer Cue refocuses the stage's heads.
 */
export const CueFocus = Schema.Literals(['open', 'cross', 'halo', 'relay', 'blade', 'iris']);

/**
 * How an answer Cue refocuses the stage's heads.
 */
export type CueFocus = typeof CueFocus.Type;

/**
 * The laser look an answer Cue calls: a ceiling of sheets over the audience,
 * fans that part from the centre line, none, or tunnels toward the audience.
 */
export const LaserCue = Schema.Literals(['sheet', 'split', 'off', 'orbit']);

/**
 * The laser look an answer Cue calls.
 */
export type LaserCue = typeof LaserCue.Type;

/**
 * The LED wall's look for an Act.
 */
export const ScreenLook = Schema.Literals(['corona', 'horizon', 'rings', 'chevron', 'amber-stripes', 'magenta-stripes']);

/**
 * The LED wall's look for an Act.
 */
export type ScreenLook = typeof ScreenLook.Type;

/**
 * The LED wall's graphic during an answer Cue, drawn over the Act's look.
 */
export const ScreenMotif = Schema.Literals(['wipe', 'diamond', 'ripple', 'wave', 'diagonals', 'box']);

/**
 * The LED wall's graphic during an answer Cue.
 */
export type ScreenMotif = typeof ScreenMotif.Type;

/**
 * Where the Score stands as the Looks see it. A programmed field
 * holds what every Look reads, whatever the transport's moment.
 */
export const ShowClock = Schema.Struct({
  act: ActIndex.annotate({
    description: 'The Act whose Looks play, counted from 0. One the Score does not have is its last. Programmed without a beat it plays on and never crosses into the next.',
  }).pipe(Schema.optionalKey),
  bar: BarIndex.annotate({
    description: 'The bar of the Score, counted from 0. One past its end is its last.',
  }).pipe(Schema.optionalKey),
  beat: Beat.annotate({
    description: 'The beat with its fraction. Every chase and every truss moves on it, so a program that follows a track sets its beat here. One past the end of the Score is its end.',
  }).pipe(Schema.optionalKey),
  phrase: PhraseIndex.annotate({
    description: 'The Phrase of the Score, counted from 0. One past its end is its last.',
  }).pipe(Schema.optionalKey),
  phraseBeat: PhraseBeat.annotate({
    description: 'The beats into the Phrase. The Cue of the built-in Score runs from beat 8.',
  }).pipe(Schema.optionalKey),
  pulse: Level.annotate({
    description: 'The kick: 1 on each beat, falling toward 0 until the next.',
  }).pipe(Schema.optionalKey),
  seconds: ScoreSeconds.annotate({
    description: 'The show time the Looks animate on, seconds. A time past the end of the Score is its end.',
  }).pipe(Schema.optionalKey),
  tempo: ClockTempo.annotate({
    description: 'The tempo, beats per minute.',
  }).pipe(Schema.optionalKey),
});

/**
 * The Act's two colours, which the Fixtures, the screens and the lasers share.
 */
export const ShowPalette = Schema.Struct({
  primary: StageColour.annotate({
    description: 'The key colour: the apron, the Rails and the screens’ highlights. A colour follows it by the preset `Key`.',
  }).pipe(Schema.optionalKey),
  secondary: StageColour.annotate({
    description: 'The accent colour: the rear truss, the ladders, the back row and the screens’ depths. A colour follows it by the preset `Accent`.',
  }).pipe(Schema.optionalKey),
});

/**
 * One answer Cue, what a Phrase's second half turns to.
 */
export const AnswerCue = Schema.Struct({
  backdropLevel: Level.annotate({
    description: 'The level the Act’s screen look falls to under the Cue’s graphic: 0 is dark, 1 is unchanged.',
  }).pipe(Schema.optionalKey),
  focus: CueFocus.annotate({
    description: 'Where the Cue’s heads aim.',
  }).pipe(Schema.optionalKey),
  gel: StageColour.annotate({
    description: 'The colour the Cue’s heads take on.',
  }).pipe(Schema.optionalKey),
  laser: LaserCue.annotate({
    description: 'What the lasers draw under the Cue.',
  }).pipe(Schema.optionalKey),
  motif: ScreenMotif.annotate({
    description: 'The graphic the LED wall shows under the Cue.',
  }).pipe(Schema.optionalKey),
});

/**
 * The Phrase's answer Cue and how far it has come.
 */
export const CueState = Schema.Struct({
  beat: CueBeat.annotate({
    description: 'The beats since the Cue began, negative before it. Its heads move to their Marks in the dark over the eight beats before it, so a level programmed without a beat moves them in the light.',
  }).pipe(Schema.optionalKey),
  cue: AnswerCue.annotate({
    description: 'What the Cue shows.',
  }).pipe(Schema.optionalKey),
  level: Level.annotate({
    description: 'How far the Cue has taken over from the Act’s main Look: 0 is not at all, 1 is wholly.',
  }).pipe(Schema.optionalKey),
});

/**
 * What the LED wall and the screens show.
 */
export const ScreenState = Schema.Struct({
  backdropLevel: Level.annotate({
    description: 'The level the look falls to under the graphic: 0 is dark, 1 is unchanged.',
  }).pipe(Schema.optionalKey),
  look: ScreenLook.annotate({
    description: 'The look the screens show.',
  }).pipe(Schema.optionalKey),
  motif: ScreenMotif.annotate({
    description: 'The graphic drawn over the look.',
  }).pipe(Schema.optionalKey),
  motifLevel: Level.annotate({
    description: 'How strongly the graphic shows: 0 is not at all, 1 is full.',
  }).pipe(Schema.optionalKey),
  primary: StageColour.annotate({
    description: 'The colour of the look’s highlights on the LED wall. Left out, it is the palette’s key colour.',
  }).pipe(Schema.optionalKey),
  secondary: StageColour.annotate({
    description: 'The colour of the look’s depths on the LED wall. Left out, it is the palette’s accent colour.',
  }).pipe(Schema.optionalKey),
  wallLevel: Level.annotate({
    description: 'The master level of every LED surface, a share of the panels’ full white. The Show runs at 0.12, which leaves the beams visible in front of the wall.',
  }).pipe(Schema.optionalKey),
});

/**
 * One firing of a special effect. To fire one, program its start (and its duration where playback's does not suit).
 */
export const EffectCue = Schema.Struct({
  durationSeconds: Seconds.annotate({
    description: 'How long it runs, seconds. Left out, it runs as long as Playback’s.',
  }).pipe(Schema.optionalKey),
  elapsed: Seconds.annotate({
    description: 'The seconds since it fired. Left out, it follows the show time.',
  }).pipe(Schema.optionalKey),
  isRunning: Schema.Boolean.annotate({
    description: 'Whether it runs now. Left out, it follows the show time.',
  }).pipe(Schema.optionalKey),
  startSeconds: ScoreSeconds.annotate({
    description: 'The show time it fires at, seconds. This one field is enough to fire it. At a time past the end of the Score that plays it does not fire.',
  }).pipe(Schema.optionalKey),
});

/**
 * The special effects.
 */
export const EffectsState = Schema.Struct({
  confetti: EffectCue.annotate({
    description: 'The shot of the twelve confetti cannons under the roof. Its pieces take a minute and more to come down, and lie until another shot’s come down on them.',
  }).pipe(Schema.optionalKey),
  confettiPieces: ConfettiPieces.annotate({
    description: 'How many pieces of confetti the cannons throw together. The Show throws 500000.',
  }).pipe(Schema.optionalKey),
  flameLevel: Level.annotate({
    description: 'The fireballs’ brightness, which lights the Stage and dims the heads: 0 is dark, 1 is full. Left out, it rises and falls with the burst.',
  }).pipe(Schema.optionalKey),
  flames: EffectCue.annotate({
    description: 'The burst of the ten flame units, which fire together.',
  }).pipe(Schema.optionalKey),
  jetMask: JetMask.annotate({
    description: 'Which CO2 jets blast, as a sum: 1, 2 and 4 for the three on the audience’s left from the centre out, 8, 16 and 32 for the three on the right. 63 is all six. Left out beside a start of the jets, all six blast.',
  }).pipe(Schema.optionalKey),
  jets: EffectCue.annotate({
    description: 'The blast of the CO2 jets.',
  }).pipe(Schema.optionalKey),
  smokeBed: EffectCue.annotate({
    description: 'The bed of smoke the six machines upstage and in the wings lay over the deck. They blow for at most 30 seconds, and their smoke hangs for most of a minute after.',
  }).pipe(Schema.optionalKey),
  smokeColumns: EffectCue.annotate({
    description: 'The columns of smoke the six machines along the stage lip throw straight up. They blow for at most 15 seconds, and their smoke hangs for most of a minute after.',
  }).pipe(Schema.optionalKey),
  sparks: EffectCue.annotate({
    description: 'The sparks the flame units throw.',
  }).pipe(Schema.optionalKey),
});

/**
 * The show's state to program beside the Rig (`setShow`), every field left out where it is not programmed. Playback
 * builds the Rig's frame from the state as programmed, so a programmed Act plays that Act's Looks.
 */
export const ShowParameters = Schema.Struct({
  areBafflesFlownIn: Schema.Boolean.annotate({
    description: 'Whether the three baffles close the space over the Rig. They take 6 seconds to come down or go up.',
  }).pipe(Schema.optionalKey),
  clock: ShowClock.annotate({
    description: 'Where the Score stands as the Looks see it, whatever the transport’s moment.',
  }).pipe(Schema.optionalKey),
  cue: CueState.annotate({
    description: 'The Phrase’s Cue and how far it has come.',
  }).pipe(Schema.optionalKey),
  effects: EffectsState.annotate({
    description: 'The flames, the sparks, the CO2 jets, the smoke machines and the confetti cannons.',
  }).pipe(Schema.optionalKey),
  palette: ShowPalette.annotate({
    description: 'The two colours the whole Stage shares.',
  }).pipe(Schema.optionalKey),
  screens: ScreenState.annotate({
    description: 'What the LED wall and the screens show.',
  }).pipe(Schema.optionalKey),
});

/**
 * The show's state to program beside the Rig.
 */
export type ShowParameters = typeof ShowParameters.Type;
