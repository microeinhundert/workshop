#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

/**
 * The show model: everything the stage shows at one moment, in a lighting desk's vocabulary. The score (`Score.h`) or Remote Control fills it, and every stage part reads its share. Positions are
 * metres in the stage plan's frame (`RigLayout.h`), angles degrees, colours linear, levels 0 to 1 of full output. Plain C++: nothing here is reflected.
 */
namespace Perihelion
{
	/** The moving heads of the rig, all groups together. */
	inline constexpr int32 FixtureCount = 384;

	/** The fixture groups (`EFixtureGroup`). */
	inline constexpr int32 FixtureGroupCount = 9;

	/** The heads of each group: the apron (65 positions less the 10 on pyro jets), the rear truss, 7 rails of 7, 2 ladders of 13, the back row, and 8 per flown batten on 6, 4, 6 and 4 battens. */
	inline constexpr int32 FixtureGroupSizes[FixtureGroupCount] = {55, 65, 49, 26, 29, 48, 32, 48, 32};

	/** The motorised rails over the stage, each a 9 m truss with seven heads and an LED strip. */
	inline constexpr int32 RailCount = 7;

	/** The flown battens over the audience: four banks of 6, 4, 6 and 4. */
	inline constexpr int32 FlownBattenCount = 20;

	/** The banks of flown battens, from the stage toward the back of the hall. */
	inline constexpr int32 FlownBankCount = 4;

	/** The laser projectors: three mirrored pairs. */
	inline constexpr int32 LaserProjectorCount = 6;

	/** The most beams one projector draws (the low pair's). */
	inline constexpr int32 MaximumLaserBeams = 26;

	/** The laser beams of all projectors: 2 × (26 + 9 + 9). */
	inline constexpr int32 LaserBeamCount = 88;

	/** The acts of the score, 32 beats each. */
	inline constexpr int32 ActCount = 6;

	/** The CO2 jets along the stage lip. */
	inline constexpr int32 JetCount = 6;

	/** The pyro flame units along the stage lip, which fire together. */
	inline constexpr int32 FlameUnitCount = 10;

	static_assert(FixtureGroupSizes[0] + FixtureGroupSizes[1] + FixtureGroupSizes[2] + FixtureGroupSizes[3] + FixtureGroupSizes[4] + FixtureGroupSizes[5] + FixtureGroupSizes[6] + FixtureGroupSizes[7] + FixtureGroupSizes[8] == FixtureCount,
		"The groups hold every head.");

	/** Where the score stands: the time and its musical position. */
	struct FShowClock
	{
		/** The show time, seconds from the score's start, 0 to 90 (the score loops). */
		double Seconds = 0.0;

		/** The tempo, beats per minute. */
		double Tempo = 128.0;

		/** The beat, counted from 0 at the start, with its fraction: 0 to 192. */
		double Beat = 0.0;

		/** The kick's envelope: 1 on each beat, falling toward 0 until the next. */
		double Pulse = 0.0;

		/** The bar (4 beats), 0 to 47. */
		int32 Bar = 0;

		/** The phrase (16 beats), 0 to 11: each starts with its act's look and ends with an answer cue. */
		int32 Phrase = 0;

		/** The beats into the phrase, 0 to 16; its answer cue runs from beat 8. */
		double PhraseBeat = 0.0;

		/** The act (32 beats), 0 to 5. */
		int32 Act = 0;
	};

	/** The act's two colours, which the fixtures, the screens and the ribbons share. */
	struct FShowPalette
	{
		/** The key colour, linear: the apron, the rails and the screens' highlights. */
		FLinearColor Primary = FLinearColor::Black;

		/** The accent colour, linear: the rear truss, the ladders, the back row and the screens' depths. */
		FLinearColor Secondary = FLinearColor::Black;
	};

	/** How an answer cue refocuses the stage's heads. */
	enum class ECueFocus : uint8
	{
		/** Every stage head opens toward the audience in a wave that runs out from the centre. */
		Open,

		/** The stage heads cross over the centre, swinging side to side. */
		Cross,

		/** The heads keep their focus; the rails swell and the flown banks ripple out from the centre. */
		Halo,

		/** The heads keep their focus; the flown banks relay the light from bank to bank. */
		Relay,

		/** The stage heads cut in narrow blades that swing across together. */
		Blade,

		/** Every stage head closes on one point 9 m over the pit, circling toward the audience and back. */
		Iris,
	};

	/** The laser look an answer cue calls. */
	enum class ELaserCue : uint8
	{
		/** The wing projectors draw a flat sheet over the audience. */
		Sheet,

		/** The upper projectors split into two fans. */
		Split,

		/** No laser look: the lasers fade out under the cue. */
		Off,

		/** The low projectors trace an orbit. */
		Orbit,
	};

	/** The LED wall's look for an act. */
	enum class EScreenLook : uint8
	{
		/** A corona of filaments round the wall's centre. */
		Corona,

		/** One horizon line drifting across a dark wall. */
		Horizon,

		/** The corona with rings that pulse out on the beat. */
		Rings,

		/** Chevrons fanning out from the centre. */
		Chevron,

		/** Warm stripes over a patchwork, the lower half of the wall only. */
		AmberStripes,

		/** The stripes in magenta. */
		MagentaStripes,
	};

	/** The LED wall's graphic during an answer cue, drawn over the act's look. */
	enum class EScreenMotif : uint8
	{
		/** Vertical lines wiping out from the centre. */
		Wipe,

		/** A diamond opening and closing. */
		Diamond,

		/** A ring rippling out and back. */
		Ripple,

		/** A sine wave travelling across. */
		Wave,

		/** Diagonal stripes sliding across. */
		Diagonals,

		/** A rectangle growing from the centre. */
		Box,
	};

	/** One answer cue of the score: what a phrase's second half turns to. */
	struct FAnswerCue
	{
		/** How the heads refocus. */
		ECueFocus Focus = ECueFocus::Open;

		/** The LED wall's graphic. */
		EScreenMotif Motif = EScreenMotif::Wipe;

		/** The level the act's screen look falls to under the motif, 0 to 1. */
		double BackdropLevel = 1.0;

		/** The laser look. */
		ELaserCue Laser = ELaserCue::Off;

		/** The gel the heads take on, linear. */
		FLinearColor Gel = FLinearColor::White;
	};

	/** The answer cue of the current phrase and how far it has taken over. */
	struct FCueState
	{
		/** The cue. */
		FAnswerCue Cue;

		/** How far the cue has taken over from the act's look: 0 before beat 8 of the phrase, fading up to 1 within 1.35 beats and back to 0 by beat 16. */
		double Level = 0.0;

		/** The beats since the cue began, 0 to 8 (negative before it), which times its movement. */
		double Beat = 0.0;
	};

	/** What the LED wall and the screens show. */
	struct FScreenState
	{
		/** The act's look. */
		EScreenLook Look = EScreenLook::Corona;

		/** The cue's graphic. */
		EScreenMotif Motif = EScreenMotif::Wipe;

		/** How strongly the cue's graphic shows, 0 to 1 (the cue's level). */
		double MotifLevel = 0.0;

		/** The level the look falls to under the motif, 0 to 1. */
		double BackdropLevel = 1.0;
	};

	/** One firing of a special effect, for a particle system to start and follow. */
	struct FEffectCue
	{
		/** Whether the effect runs now. */
		bool bIsRunning = false;

		/** The show time it fired at, seconds. */
		double StartSeconds = 0.0;

		/** How long it runs, seconds. */
		double DurationSeconds = 0.0;

		/** The seconds since it fired, 0 to the duration while it runs. */
		double Elapsed = 0.0;
	};

	// The effect devices' channels (package X's block; the stage actor's branch reconciles it with the wire). Every device is its real unit: a CO2 jet, a propane flame unit, a cold-spark
	// fountain, each with its desk's safety channel and its fire channel. What each can do and its timing are its personality's (`EffectDevices.h`).

	/** The spark machines at the flame units' places, one beside each unit. */
	inline constexpr int32 SparkMachineCount = FlameUnitCount;

	/** The last firing of an effect device's valve, as the desk fired it: the device's state is a pure function of it, so a held moment shows what a played one does. */
	struct FDeviceShot
	{
		/** Whether the device has fired since the show began; while it has not, the rest is ignored. */
		bool bHasFired = false;

		/** The seconds since the valve opened, 0 or more. */
		double SinceFiredSeconds = 0.0;

		/** How long the valve stays open, seconds. */
		double DurationSeconds = 0.0;
	};

	/** One CO2 jet's channels: its safety channel and its valve. */
	struct FCo2JetState
	{
		/** Whether the safety channel enables the jet: a disabled jet ignores its valve. */
		bool bIsArmed = false;

		/** The valve's last opening. */
		FDeviceShot Shot;
	};

	/** One flame unit's channels: its safety channel, its flame valve and its big-flame valve. */
	struct FFlameUnitState
	{
		/** Whether the safety channel enables the unit: a disabled unit ignores its valves. */
		bool bIsArmed = false;

		/** The flame valve's last opening. */
		FDeviceShot Shot;

		/** Whether the big-flame valve adds the aerosol's liquid fuel to the gas, for the personality's taller flame. */
		bool bIsBigFlame = false;
	};

	/** One cold-spark fountain's channels: its safety channel, its fire channel, its height and its granule feed. */
	struct FSparkMachineState
	{
		/** Whether the safety channel enables the machine: a disabled machine ignores its fire channel. */
		bool bIsArmed = false;

		/** The fire channel's last opening. */
		FDeviceShot Shot;

		/** How high the fountain throws, metres, within the personality's range. */
		double HeightMetres = 3.0;

		/** The granule feed, 0 to 1 of the machine's fullest stream. */
		double Density = 1.0;
	};

	/** Every effect device on the apron, in `PropsLayout`'s order of their places: the jets as `PropsLayout::Co2Nozzles`, the flame units and the spark machines as `PropsLayout::PyroJets`. */
	struct FEffectDevicesState
	{
		/** The CO2 jets, the audience's left (x < 0) first, each side from the centre out. */
		TStaticArray<FCo2JetState, JetCount> Co2Jets;

		/** The flame units, the audience's left (x < 0) first, each side from the centre out. */
		TStaticArray<FFlameUnitState, FlameUnitCount> FlameUnits;

		/** The spark machines, one beside each flame unit, in the units' order. */
		TStaticArray<FSparkMachineState, SparkMachineCount> SparkMachines;
	};

	// End of package X's block.

	/** The special effects. */
	struct FEffectsState
	{
		/** The flame units' burst: all ten fire together at the start of each phrase of acts 0 and 3. */
		FEffectCue Flames;

		/** The sparks the flame units throw with each burst. */
		FEffectCue Sparks;

		/** The fireballs' brightness, 0 to 1: up within .19 s of the burst, out between .54 and 1.06 s; it lights the stage and dims the heads. */
		double FlameLevel = 0.0;

		/** The CO2 jets' blast: 4.4 s of every 7.5 s through acts 4 and 5. */
		FEffectCue Jets;

		/** Which jets blast, bit j for jet j: 0 to 2 on the audience's left from the centre out, 3 to 5 on the right: all six in act 4, the two nearest the centre in act 5. */
		uint8 JetMask = 0;

		/** The effect devices' channels, which the cues above program in the built-in show (`EffectDevices::Program`) and a desk sets directly (package X). */
		FEffectDevicesState Devices;
	};

	/** The show's state beside the rig: the clock, the palette, the cue, the screens, the effects and the baffles. */
	struct FShowState
	{
		/** Where the score stands. */
		FShowClock Clock;

		/** The act's colours. */
		FShowPalette Palette;

		/** The phrase's answer cue. */
		FCueState Cue;

		/** The screens. */
		FScreenState Screens;

		/** The special effects. */
		FEffectsState Effects;

		/** Whether the baffles are flown in: the three slatted panels, 65 m by 2.56 m, hung across the stage over the rig (18.9 to 22.2 m up, from 12 m behind to 1.6 m in front of the
		 * wall's line), which close the space over the stage in acts 4 and 5 and are out of sight otherwise. The LED wall's wing screens, five a side, always show. */
		bool bAreBafflesFlownIn = false;

		/** Whether the solo view shows its own set, with its own palette and no cue or effects, while the main stage is hidden. */
		bool bIsSolo = false;
	};

	/** One moving head's channels, as a desk sends them. How it hangs is the rig's (`FRigFixture`), not the frame's. */
	struct FFixtureState
	{
		/** The pan, degrees about the base's axis, -180 to 180: 0 faces the audience, positive turns toward the base's +x. */
		double Pan = 0.0;

		/** The tilt, degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when hung), 90 level. */
		double Tilt = 0.0;

		/** The dimmer, 0 to 1 of the head's full output. */
		double Dimmer = 0.0;

		/** The colour, linear, each channel 0 to 1. */
		FLinearColor Color = FLinearColor::Black;

		/** The zoom: the beam's full angle, degrees. */
		double Zoom = 6.0;

		/** The shutter, 0 (closed) to 1 (open): the circuit chases run on it. */
		double Shutter = 1.0;
	};

	/** Where a motorised rail or a flown batten hangs. */
	struct FTrussState
	{
		/** The height of its centre above the stage plan's floor (y = 0), metres. */
		double Height = 0.0;

		/** Its tilt, degrees about the stage plan's z axis (toward the audience): positive raises its +x end. */
		double Tilt = 0.0;

		/** How far a flown batten has travelled down toward the audience, 0 (flown out) to 1 (at its low trim); 0 for a rail. */
		double Travel = 0.0;

		/** Whether two states pose a carrier the same, field for field. */
		bool operator==(const FTrussState& Other) const = default;
	};

	/** The fan a laser projector draws; each pair of projectors draws it in its own shape. */
	enum class ELaserPattern : uint8
	{
		/** The low pair sways a fan of every third beam; the wing pair fans every second beam; the upper pair is dark. */
		Sway,

		/** The low pair fans its beams in pairs, alternately high and low; the upper pair fans every second beam; the wing pair is dark. */
		Comb,

		/** The low pair turns every beam round a cone; the wing pair fans two beams in three; the upper pair is dark. */
		Tunnel,

		/** The low pair lays a shallow fan of two beams in six; the upper pair fans every second beam; the wing pair is dark. */
		Ladder,
	};

	/** One laser projector's look. */
	struct FLaserState
	{
		/** The fan it draws. */
		ELaserPattern Pattern = ELaserPattern::Sway;

		/** The pattern's movement, degrees: one turn every 16 beats. */
		double Phase = 0.0;

		/** The colour, linear. */
		FLinearColor Color = FLinearColor::Black;

		/** The output, 0 to 1. */
		double Level = 0.0;

		/** Whether the answer cue's laser look runs on this projector. */
		bool bIsCued = false;

		/** How far the cue's look has taken over the beams, 0 to 1. */
		double CueLevel = 0.0;

		/** The cue's laser look. */
		ELaserCue Cue = ELaserCue::Off;

		/** The cue look's movement, degrees: one turn every 8 beats. */
		double CuePhase = 0.0;
	};

	/** One laser beam, as its projector's pattern places it; the renderer clips it where it meets the hall. */
	struct FLaserBeam
	{
		/** The beam's bearing, degrees about the stage plan's up axis: 0 toward the audience, positive toward +x. */
		double Pan = 0.0;

		/** The beam's elevation above level, degrees. */
		double Tilt = 0.0;

		/** The beam's output, 0 to 1 (its projector's level times the pattern's share). */
		double Level = 0.0;
	};

	/** Everything the stage shows at one moment, indexed as `RigLayout` orders the rig. */
	struct FShowFrame
	{
		/** The show's state beside the rig. */
		FShowState Show;

		/** The rails, from x = -30 m (the audience's left) to x = 30 m. */
		TStaticArray<FTrussState, RailCount> Rails;

		/** The flown battens, in `RigLayout::FlownBattens()` order. */
		TStaticArray<FTrussState, FlownBattenCount> Flown;

		/** The moving heads, in `RigLayout::Fixtures()` order. */
		TStaticArray<FFixtureState, FixtureCount> Fixtures;

		/** The laser projectors, in `RigLayout::LaserProjectors()` order. */
		TStaticArray<FLaserState, LaserProjectorCount> Lasers;

		/** The laser beams, projector by projector, beam by beam across its fan; a projector's `FLaserProjector::FirstBeam` is its first. */
		TStaticArray<FLaserBeam, LaserBeamCount> LaserBeams;
	};
}
