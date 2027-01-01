import { Function, Schema, Struct } from 'effect';

import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { ActIndex, BarIndex, Beat, ClockTempo, CueBeat, PhraseBeat, PhraseIndex, ScoreSeconds, Seconds } from '#src/shared/model/show-measures.ts';
import { AnswerCue, ConfettiPieces, CueFocus, CueState, EffectCue, EffectsState, JetMask, LaserCue, ScreenLook, ScreenMotif, ScreenState, ShowClock, ShowPalette, ShowParameters } from '#src/shared/model/show-parameters.ts';

/**
 * `EPerihelionCueFocus` by the names Remote Control reads and writes.
 */
const WireCueFocus = Schema.Literals(['Open', 'Cross', 'Halo', 'Relay', 'Blade', 'Iris']).transform(CueFocus.literals);

/**
 * `EPerihelionLaserCue` by the names Remote Control reads and writes, the lasers' look under an answer Cue.
 */
const WireLaserCue = Schema.Literals(['Sheet', 'Split', 'Off', 'Orbit']).transform(LaserCue.literals);

/**
 * `EPerihelionScreenLook` by the names Remote Control reads and writes.
 */
const WireScreenLook = Schema.Literals(['Corona', 'Horizon', 'Rings', 'Chevron', 'AmberStripes', 'MagentaStripes']).transform(ScreenLook.literals);

/**
 * `EPerihelionScreenMotif` by the names Remote Control reads and writes.
 */
const WireScreenMotif = Schema.Literals(['Wipe', 'Diamond', 'Ripple', 'Wave', 'Diagonals', 'Box']).transform(ScreenMotif.literals);

/**
 * `FPerihelionClockParameters`, where the Score stands.
 */
const WireClock = ShowClock.mapFields(
  Struct.evolve({
    act: Function.constant(deskOptional('Act', ActIndex)),
    bar: Function.constant(deskOptional('Bar', BarIndex)),
    beat: Function.constant(deskOptional('Beat', Beat)),
    phrase: Function.constant(deskOptional('Phrase', PhraseIndex)),
    phraseBeat: Function.constant(deskOptional('PhraseBeat', PhraseBeat)),
    pulse: Function.constant(deskOptional('Pulse', Level)),
    seconds: Function.constant(deskOptional('Seconds', ScoreSeconds)),
    tempo: Function.constant(deskOptional('Tempo', ClockTempo)),
  }),
).pipe(
  Schema.encodeKeys({
    act: 'Act',
    bar: 'Bar',
    beat: 'Beat',
    phrase: 'Phrase',
    phraseBeat: 'PhraseBeat',
    pulse: 'Pulse',
    seconds: 'Seconds',
    tempo: 'Tempo',
  }),
);

/**
 * `FPerihelionPaletteParameters`, the Act's colours.
 */
const WirePalette = ShowPalette.mapFields(
  Struct.evolve({
    primary: Function.constant(deskOptional('Primary', WireColour)),
    secondary: Function.constant(deskOptional('Secondary', WireColour)),
  }),
).pipe(
  Schema.encodeKeys({
    primary: 'Primary',
    secondary: 'Secondary',
  }),
);

/**
 * `FPerihelionAnswerCueParameters`, one answer Cue.
 */
const WireAnswerCue = AnswerCue.mapFields(
  Struct.evolve({
    backdropLevel: Function.constant(deskOptional('BackdropLevel', Level)),
    focus: Function.constant(deskOptional('Focus', WireCueFocus)),
    gel: Function.constant(deskOptional('Gel', WireColour)),
    laser: Function.constant(deskOptional('Laser', WireLaserCue)),
    motif: Function.constant(deskOptional('Motif', WireScreenMotif)),
  }),
).pipe(
  Schema.encodeKeys({
    backdropLevel: 'BackdropLevel',
    focus: 'Focus',
    gel: 'Gel',
    laser: 'Laser',
    motif: 'Motif',
  }),
);

/**
 * `FPerihelionCueParameters`, the Phrase's answer Cue and how far it has come.
 */
const WireCue = CueState.mapFields(
  Struct.evolve({
    beat: Function.constant(deskOptional('Beat', CueBeat)),
    cue: Function.constant(Schema.optionalKey(WireAnswerCue)),
    level: Function.constant(deskOptional('Level', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    beat: 'Beat',
    cue: 'Cue',
    level: 'Level',
  }),
);

/**
 * `FPerihelionScreenParameters`, what the screens show.
 */
const WireScreens = ScreenState.mapFields(
  Struct.evolve({
    backdropLevel: Function.constant(deskOptional('BackdropLevel', Level)),
    look: Function.constant(deskOptional('Look', WireScreenLook)),
    motif: Function.constant(deskOptional('Motif', WireScreenMotif)),
    motifLevel: Function.constant(deskOptional('MotifLevel', Level)),
    primary: Function.constant(deskOptional('Primary', WireColour)),
    secondary: Function.constant(deskOptional('Secondary', WireColour)),
    wallLevel: Function.constant(deskOptional('WallLevel', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    backdropLevel: 'BackdropLevel',
    look: 'Look',
    motif: 'Motif',
    motifLevel: 'MotifLevel',
    primary: 'Primary',
    secondary: 'Secondary',
    wallLevel: 'WallLevel',
  }),
);

/**
 * `FPerihelionEffectCueParameters`, one firing of an effect, a group of fields left out where none is programmed.
 */
const WireEffectCue = Schema.optionalKey(
  EffectCue.mapFields(
    Struct.evolve({
      durationSeconds: Function.constant(deskOptional('DurationSeconds', Seconds)),
      elapsed: Function.constant(deskOptional('Elapsed', Seconds)),
      isRunning: Function.constant(deskOptional('bIsRunning', Schema.Boolean)),
      startSeconds: Function.constant(deskOptional('StartSeconds', ScoreSeconds)),
    }),
  ).pipe(
    Schema.encodeKeys({
      durationSeconds: 'DurationSeconds',
      elapsed: 'Elapsed',
      isRunning: 'bIsRunning',
      startSeconds: 'StartSeconds',
    }),
  ),
);

/**
 * `FPerihelionEffectsParameters`, the special effects.
 */
const WireEffects = EffectsState.mapFields(
  Struct.evolve({
    confetti: Function.constant(WireEffectCue),
    confettiPieces: Function.constant(deskOptional('ConfettiPieces', ConfettiPieces)),
    flameLevel: Function.constant(deskOptional('FlameLevel', Level)),
    flames: Function.constant(WireEffectCue),
    jetMask: Function.constant(deskOptional('JetMask', JetMask)),
    jets: Function.constant(WireEffectCue),
    smokeBed: Function.constant(WireEffectCue),
    smokeColumns: Function.constant(WireEffectCue),
    sparks: Function.constant(WireEffectCue),
  }),
).pipe(
  Schema.encodeKeys({
    confetti: 'Confetti',
    confettiPieces: 'ConfettiPieces',
    flameLevel: 'FlameLevel',
    flames: 'Flames',
    jetMask: 'JetMask',
    jets: 'Jets',
    smokeBed: 'SmokeBed',
    smokeColumns: 'SmokeColumns',
    sparks: 'Sparks',
  }),
);

/**
 * `FPerihelionShowParameters`, the command of `SetShow`: each
 * group of fields left out where nothing of it is programmed.
 */
export const WireShow = ShowParameters.mapFields(
  Struct.evolve({
    areBafflesFlownIn: Function.constant(deskOptional('bAreBafflesFlownIn', Schema.Boolean)),
    clock: Function.constant(Schema.optionalKey(WireClock)),
    cue: Function.constant(Schema.optionalKey(WireCue)),
    effects: Function.constant(Schema.optionalKey(WireEffects)),
    palette: Function.constant(Schema.optionalKey(WirePalette)),
    screens: Function.constant(Schema.optionalKey(WireScreens)),
  }),
).pipe(
  Schema.encodeKeys({
    areBafflesFlownIn: 'bAreBafflesFlownIn',
    clock: 'Clock',
    cue: 'Cue',
    effects: 'Effects',
    palette: 'Palette',
    screens: 'Screens',
  }),
);
