import { Schema } from 'effect';

import { JetMask, Level } from '#src/shared/model/desk-measures.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { ActIndex, BarIndex, Beat, ClockTempo, CueBeat, PhraseBeat, PhraseIndex, Seconds, ShowSeconds } from '#src/shared/model/show-measures.ts';

/**
 * How an answer Cue refocuses the stage's heads.
 */
export const CueFocus = Schema.Literals(['open', 'cross', 'halo', 'relay', 'blade', 'iris']);

/**
 * The laser look an answer Cue calls: a ceiling of sheets over the audience, fans that part from the centre line, none,
 * or tunnels toward the audience.
 */
export const LaserCue = Schema.Literals(['sheet', 'split', 'off', 'orbit']);

/**
 * The LED wall's look for an Act.
 */
export const ScreenLook = Schema.Literals(['corona', 'horizon', 'rings', 'chevron', 'amber-stripes', 'magenta-stripes']);

/**
 * The LED wall's graphic during an answer Cue, drawn over the Act's look.
 */
export const ScreenMotif = Schema.Literals(['wipe', 'diamond', 'ripple', 'wave', 'diagonals', 'box']);

/**
 * Where the Score stands as the Looks see it: the show time, the tempo, the beat, the kick's envelope (1 on each beat),
 * the bar, the Phrase, the beats into it and the Act whose Looks play. A programmed field holds what every Look reads,
 * whatever the transport's moment.
 */
export const ShowClock = Schema.Struct({
  act: Schema.optionalKey(ActIndex),
  bar: Schema.optionalKey(BarIndex),
  beat: Schema.optionalKey(Beat),
  phrase: Schema.optionalKey(PhraseIndex),
  phraseBeat: Schema.optionalKey(PhraseBeat),
  pulse: Schema.optionalKey(Level),
  seconds: Schema.optionalKey(ShowSeconds),
  tempo: Schema.optionalKey(ClockTempo),
});

/**
 * The Act's two colours: the key colour (the apron, the Rails, the screens' highlights) and the accent (the rear
 * truss, the ladders, the back row, the screens' depths).
 */
export const ShowPalette = Schema.Struct({
  primary: Schema.optionalKey(LightColour),
  secondary: Schema.optionalKey(LightColour),
});

/**
 * One answer Cue: how the heads refocus, the LED wall's graphic, the level the Act's screen look falls to under it, the
 * laser look and the gel the heads take on.
 */
export const AnswerCue = Schema.Struct({
  backdropLevel: Schema.optionalKey(Level),
  focus: Schema.optionalKey(CueFocus),
  gel: Schema.optionalKey(LightColour),
  laser: Schema.optionalKey(LaserCue),
  motif: Schema.optionalKey(ScreenMotif),
});

/**
 * The Phrase's answer Cue, how far it has taken over (0 to 1) and the beats since it began (-8 to 8).
 */
export const CueState = Schema.Struct({
  beat: Schema.optionalKey(CueBeat),
  cue: Schema.optionalKey(AnswerCue),
  level: Schema.optionalKey(Level),
});

/**
 * What the LED wall and the screens show: the Act's look, the Cue's graphic, how strongly it shows, the level the look
 * falls to under it, and the walls' master level, 0 to 1 of their panels' rated full white (the show runs at 0.035).
 */
export const ScreenState = Schema.Struct({
  backdropLevel: Schema.optionalKey(Level),
  look: Schema.optionalKey(ScreenLook),
  motif: Schema.optionalKey(ScreenMotif),
  motifLevel: Schema.optionalKey(Level),
  wallLevel: Schema.optionalKey(Level),
});

/**
 * One firing of a special effect: whether it runs, the show time it fires at, how long it runs and the seconds since
 * it fired. To fire one, program its start (and its duration where playback's does not suit).
 */
export const EffectCue = Schema.Struct({
  durationSeconds: Schema.optionalKey(Seconds),
  elapsed: Schema.optionalKey(Seconds),
  isRunning: Schema.optionalKey(Schema.Boolean),
  startSeconds: Schema.optionalKey(ShowSeconds),
});

/**
 * The special effects: the flame units' burst, their sparks and the CO2 jets' blast, the fireballs' brightness (which
 * lights the stage and dims the heads) and which jets blast.
 */
export const EffectsState = Schema.Struct({
  flameLevel: Schema.optionalKey(Level),
  flames: Schema.optionalKey(EffectCue),
  jetMask: Schema.optionalKey(JetMask),
  jets: Schema.optionalKey(EffectCue),
  sparks: Schema.optionalKey(EffectCue),
});

/**
 * The show's state to program beside the Rig (`setShow`), every field left out where it is not programmed: the clock,
 * the palette, the answer Cue, the screens, the effects and whether the baffles are flown in over the Rig. Playback
 * builds the Rig's frame from the state as programmed, so a programmed Act plays that Act's Looks.
 */
export const ShowParameters = Schema.Struct({
  areBafflesFlownIn: Schema.optionalKey(Schema.Boolean),
  clock: Schema.optionalKey(ShowClock),
  cue: Schema.optionalKey(CueState),
  effects: Schema.optionalKey(EffectsState),
  palette: Schema.optionalKey(ShowPalette),
  screens: Schema.optionalKey(ScreenState),
});

/**
 * The show's state to program beside the Rig.
 */
export type ShowParameters = typeof ShowParameters.Type;
