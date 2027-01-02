#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Backdrop.h"
#include "DeviceSeconds.h"
#include "PanelsLight.h"
#include "RigGroups.h"
#include "ScreenUse.h"
#include "Views.h"

/**
 * The show model: everything the stage shows at one moment, in a lighting desk's vocabulary. The score (`Score.h`) or
 * Remote Control fills it, and every stage part reads its share. Positions are metres in the stage plan's frame
 * (`RigLayout.h`), angles degrees, colours linear, levels 0 to 1 of full output. Plain C++: nothing here is reflected.
 */
namespace Perihelion
{
	class IPlaybackSource;
	struct FWallName;

	/**
	 * The fixture groups (`EFixtureGroup`).
	 */
	inline constexpr int32 FixtureGroupCount = static_cast<int32>(EFixtureGroup::Count);

	/**
	 * The heads of each group: the apron (65 positions less the 10 on pyro jets),
	 * the rear truss, 7 rails of 7, 2 ladders of 13, the back row, 8 per flown
	 * batten on 6, 4, 6 and 4 battens, and the gap columns' heads (`Backdrop.h`).
	 */
	inline constexpr int32 FixtureGroupSizes[] = {55, 65, 49, 26, 29, 48, 32, 48, 32, Backdrop::ColumnHeadCount};

	static_assert(UE_ARRAY_COUNT(FixtureGroupSizes) == FixtureGroupCount, "Every group has its heads.");

	/**
	 * The moving heads of the rig, all groups together.
	 */
	inline constexpr int32 FixtureCount = [] {
		int32 Heads = 0;

		for (const int32 Size : FixtureGroupSizes)
		{
			Heads += Size;
		}

		return Heads;
	}();

	/**
	 * The heads of the design sheet's plot, the first ids: every group but the gap columns, which come last.
	 */
	inline constexpr int32 ReferenceFixtureCount = FixtureCount - Backdrop::ColumnHeadCount;

	/**
	 * The motorised rails over the stage, each a 9 m truss with seven heads and an LED strip.
	 */
	inline constexpr int32 RailCount = 7;

	/**
	 * The flown battens over the audience: four banks of 6, 4, 6 and 4.
	 */
	inline constexpr int32 FlownBattenCount = 20;

	/**
	 * The banks of flown battens, from the stage toward the back of the hall.
	 */
	inline constexpr int32 FlownBankCount = 4;

	/**
	 * The banks of laser projectors (`ELaserBank`).
	 */
	inline constexpr int32 LaserBankCount = static_cast<int32>(ELaserBank::Count);

	/**
	 * The projectors of each bank: a mirrored pair low, on the wings'
	 * masts and high over the stage, and two in each gap column.
	 */
	inline constexpr int32 LaserBankProjectors[] = {2, 2, 2, Backdrop::ColumnProjectorCount};

	static_assert(UE_ARRAY_COUNT(LaserBankProjectors) == LaserBankCount, "Every bank has its projectors.");

	/**
	 * The laser projectors of every bank.
	 */
	inline constexpr int32 LaserProjectorCount = [] {
		int32 Projectors = 0;

		for (const int32 Bank : LaserBankProjectors)
		{
			Projectors += Bank;
		}

		return Projectors;
	}();

	/**
	 * The laser projectors of the design sheet's plot, the first
	 * indices: every bank but the gap columns', which come last.
	 */
	inline constexpr int32 ReferenceLaserProjectorCount = LaserProjectorCount - Backdrop::ColumnProjectorCount;

	/**
	 * The CO2 jets along the stage lip.
	 */
	inline constexpr int32 JetCount = 6;

	/**
	 * All of the jets, a bit each.
	 */
	inline constexpr uint8 AllJets = (1u << JetCount) - 1u;

	/**
	 * The pyro flame units along the stage lip, which fire together.
	 */
	inline constexpr int32 FlameUnitCount = 10;

	/**
	 * The smoke machines along the stage lip that throw their smoke straight up, which fire together.
	 */
	inline constexpr int32 SmokeColumnCount = 6;

	/**
	 * The smoke machines upstage and in the wings that lay a bed of smoke over the deck, which fire together.
	 */
	inline constexpr int32 SmokeBedCount = 6;

	/**
	 * Every smoke machine on the stage: the columns' first, then the bed's.
	 */
	inline constexpr int32 SmokeMachineCount = SmokeColumnCount + SmokeBedCount;

	/**
	 * Where the score stands: the time and its musical position.
	 */
	struct FShowClock
	{
		/**
		 * The show time, seconds from the score's start, 0 to its length (the score loops).
		 */
		double Seconds = 0.0;

		/**
		 * The tempo, beats per minute; 0 on a clock nothing has set.
		 */
		double Tempo = 0.0;

		/**
		 * The beat, counted from 0 at the start, with its fraction: 0 to 192 in the built-in score.
		 */
		double Beat = 0.0;

		/**
		 * The kick's envelope: up to 1 within a sixth of each beat, falling
		 * toward 0 until the next. The LED strips alone breathe with it.
		 */
		double Pulse = 0.0;

		/**
		 * The bar (4 beats), 0 to 47 in the built-in score.
		 */
		int32 Bar = 0;

		/**
		 * The phrase; those of the built-in score, 0 to 11, have
		 * 16 beats and start with their act's look and end with an answer cue.
		 */
		int32 Phrase = 0;

		/**
		 * The beats into the phrase; the built-in score's answer cue runs from beat 8.
		 */
		double PhraseBeat = 0.0;

		/**
		 * The act; those of the built-in score, 0 to 5, have 32 beats.
		 */
		int32 Act = 0;

		/**
		 * Whether the clocks stand the same.
		 */
		bool operator==(const FShowClock& Other) const = default;
	};

	/**
	 * The act's two colours, which the fixtures, the screens and the
	 * ribbons share: over an act's last bar they cross into the next act's.
	 */
	struct FShowPalette
	{
		/**
		 * The key colour, linear: the apron, the rails and the screens' highlights.
		 */
		FLinearColor Primary = FLinearColor::Black;

		/**
		 * The accent colour, linear: the rear truss, the ladders, the back row and the screens' depths.
		 */
		FLinearColor Secondary = FLinearColor::Black;
	};

	/**
	 * How an answer cue refocuses the rows of the stage it takes, while the others hold their look below it.
	 */
	enum class ECueFocus : uint8
	{
		/**
		 * The apron and the back row open toward the audience in a wave that runs out from the centre.
		 */
		Open,

		/**
		 * The rear truss and the ladders cross over the centre, swinging side to side.
		 */
		Cross,

		/**
		 * The heads keep their focus; the rails swell and the flown banks ripple out from the centre.
		 */
		Halo,

		/**
		 * The heads keep their focus; the flown banks relay the light from bank to bank.
		 */
		Relay,

		/**
		 * The apron and the rear truss cut across the stage once in narrow blades, together.
		 */
		Blade,

		/**
		 * The rails, the ladders and the back row close on one point
		 * 9 m over the pit, circling toward the audience and back.
		 */
		Iris,
	};

	/**
	 * The laser look an answer cue calls.
	 */
	enum class ELaserCue : uint8
	{
		/**
		 * A ceiling of light over the audience: the low pair scan flat sheets that graze the safe height, so a watcher
		 * under them looks along them, and every other gap column's lower projector one a little higher.
		 */
		Sheet,

		/**
		 * The upper pair's and the gap columns' upper projectors' fans
		 * of beams open from the centre line and part to either side.
		 */
		Split,

		/**
		 * No laser look: the lasers fade out under the cue.
		 */
		Off,

		/**
		 * Tunnels toward the audience: the low pair scan wide ones and the
		 * innermost gap columns' upper projectors narrow ones inside them.
		 */
		Orbit,
	};

	/**
	 * The LED walls' master level at the show: 12% of their panels' outdoor-rated white, 600 nits of a 5,000-nit panel,
	 * so the wall is the bright centre of the stage and the flagship heads' shafts still read in front of it. It is the
	 * low end of what suppliers name for indoor walls, roughly 600 to 1,500 nits: figures of the trade, no standard. At
	 * 1,000 nits the picture's colours pale and its brightest parts burn out to white on camera. The level is tied to
	 * the haze (`StageHaze`): in a thicker one the wall sinks, and the shafts before it glow brighter. A moment that
	 * belongs to the picture raises the fader from the desk (`FScreenState::WallLevel`).
	 */
	inline constexpr double WallLevelIndoors = 0.12;

	/**
	 * The LED wall's look for an act.
	 */
	enum class EScreenLook : uint8
	{
		/**
		 * A corona of filaments round the wall's centre.
		 */
		Corona,

		/**
		 * One horizon line drifting across a dark wall.
		 */
		Horizon,

		/**
		 * The corona with rings that pulse out on the beat.
		 */
		Rings,

		/**
		 * Chevrons fanning out from the centre.
		 */
		Chevron,

		/**
		 * Warm stripes over a patchwork, the lower half of the wall only.
		 */
		AmberStripes,

		/**
		 * The stripes in magenta.
		 */
		MagentaStripes,
	};

	/**
	 * The LED wall's graphic during an answer cue, drawn over the act's look.
	 */
	enum class EScreenMotif : uint8
	{
		/**
		 * Vertical lines wiping out from the centre.
		 */
		Wipe,

		/**
		 * A diamond opening and closing.
		 */
		Diamond,

		/**
		 * A ring rippling out and back.
		 */
		Ripple,

		/**
		 * A sine wave travelling across.
		 */
		Wave,

		/**
		 * Diagonal stripes sliding across.
		 */
		Diagonals,

		/**
		 * A rectangle growing from the centre.
		 */
		Box,
	};

	/**
	 * One answer cue of the score: what a phrase's second half turns to.
	 */
	struct FAnswerCue
	{
		/**
		 * How the heads refocus.
		 */
		ECueFocus Focus = ECueFocus::Open;

		/**
		 * The LED wall's graphic.
		 */
		EScreenMotif Motif = EScreenMotif::Wipe;

		/**
		 * The level the act's screen look falls to under the motif, 0 to 1.
		 */
		double BackdropLevel = 1.0;

		/**
		 * The laser look.
		 */
		ELaserCue Laser = ELaserCue::Off;

		/**
		 * The gel the heads take on, linear.
		 */
		FLinearColor Gel = FLinearColor::White;
	};

	/**
	 * The answer cue of the current phrase and how far it has taken over.
	 */
	struct FCueState
	{
		/**
		 * What the cue does: how it aims the heads, in what gel, and its graphic and laser look.
		 */
		FAnswerCue Cue;

		/**
		 * How far the cue has taken over from the act's look: 0 before beat 8 of
		 * the phrase, fading up to 1 within 1.35 beats and back to 0 by beat 16.
		 */
		double Level = 0.0;

		/**
		 * The beats since the cue began, 0 to 8 (negative before it), which times its movement.
		 */
		double Beat = 0.0;

		/**
		 * Whether the heads the cue takes find their marks in the dark over the beats before it, as the score's own
		 * cues have them; those of a cue the programmer levels by hand move with its level.
		 */
		bool bIsMarked = false;
	};

	/**
	 * What the LED wall and the screens show.
	 */
	struct FScreenState
	{
		/**
		 * The act's look.
		 */
		EScreenLook Look = EScreenLook::Corona;

		/**
		 * The look the pictures cross into, the next act's.
		 */
		EScreenLook NextLook = EScreenLook::Corona;

		/**
		 * How far they have crossed into it: 0 to 1 over an act's last bar, 0 the rest of the time.
		 */
		double ActCross = 0.0;

		/**
		 * The cue's graphic.
		 */
		EScreenMotif Motif = EScreenMotif::Wipe;

		/**
		 * How strongly the cue's graphic shows, 0 to 1 (the cue's level).
		 */
		double MotifLevel = 0.0;

		/**
		 * The level the look falls to under the motif, 0 to 1.
		 */
		double BackdropLevel = 1.0;

		/**
		 * The LED walls' master level, 0 to 1 of their panels' rated full white, as a
		 * wall's processor sets it: every LED surface (the wall, the wings, the booth's
		 * front and the carriers' screens) at once. The show runs at `WallLevelIndoors`.
		 */
		double WallLevel = WallLevelIndoors;

		/**
		 * The colour of the picture's highlights, linear: the palette's key, unless the screens are given their own.
		 */
		FLinearColor Primary = FLinearColor::Black;

		/**
		 * The colour of the picture's depths, linear: the palette's accent, unless the screens are given their own.
		 */
		FLinearColor Secondary = FLinearColor::Black;

		/**
		 * The beat of the opening the pictures stand at, counted on through the first beats of the show it led into for
		 * as long as it rings on; none in a show that did not come out of it.
		 */
		TOptional<double> OpeningBeat;

		/**
		 * The name the opening puts on the LED wall; null where it has none.
		 */
		TSharedPtr<const FWallName> OpeningName;

		/**
		 * Whether the screens stand the same.
		 */
		bool operator==(const FScreenState& Other) const = default;
	};

	/**
	 * The special effects, each with a cue of its own (`FEffectsState`).
	 */
	enum class EEffect : uint8
	{
		/**
		 * The fireballs of the flame units.
		 */
		Flames,

		/**
		 * The fountains of cold sparks.
		 */
		Sparks,

		/**
		 * The blasts of the CO2 jets.
		 */
		Jets,

		/**
		 * The columns of smoke that the machines throw up.
		 */
		SmokeColumns,

		/**
		 * The bed of smoke that they lay over the stage.
		 */
		SmokeBed,

		/**
		 * The paper of the confetti cannons.
		 */
		Confetti,

		/**
		 * How many there are.
		 */
		Count
	};

	/**
	 * One firing of a special effect, for a particle system to start and follow.
	 */
	struct FEffectCue
	{
		/**
		 * Whether the effect runs now.
		 */
		bool bIsRunning = false;

		/**
		 * The show time it fired at, seconds.
		 */
		double StartSeconds = 0.0;

		/**
		 * How long it runs, seconds.
		 */
		double DurationSeconds = 0.0;

		/**
		 * The seconds since it fired, 0 to the duration while it runs and negative before it fires.
		 */
		double Elapsed = 0.0;

		/**
		 * How long its devices' valves stand open once it has fired, seconds: they are
		 * armed for as long as it runs, so that what a valve let out can burn out.
		 */
		double ValveSeconds = 0.0;
	};

	/**
	 * The rows of the strobe field under the roof, across the hall, from the stage to the back.
	 */
	inline constexpr int32 StrobeRowCount = 8;

	/**
	 * Its columns, along the hall, from house left.
	 */
	inline constexpr int32 StrobeColumnCount = 7;

	/**
	 * The strobes of the field.
	 */
	inline constexpr int32 StrobeCount = StrobeRowCount * StrobeColumnCount;

	/**
	 * The segments of a strobe's bar, from its house left end.
	 */
	inline constexpr int32 StrobeSegmentCount = 12;

	/**
	 * All of a strobe's segments, a bit each.
	 */
	inline constexpr int32 AllStrobeSegments = 4095;
	static_assert(FMath::CountBits(static_cast<uint32>(AllStrobeSegments)) == StrobeSegmentCount);

	/**
	 * The pixel lines under the roof, along the hall, from house left.
	 */
	inline constexpr int32 PixelLineCount = 7;

	/**
	 * The places a line has for a tube of a metre, from its end over the stage, those left out counted in.
	 */
	inline constexpr int32 PixelTubesPerLine = 87;

	/**
	 * The places of all lines.
	 */
	inline constexpr int32 PixelTubeCount = PixelLineCount * PixelTubesPerLine;

	/**
	 * The spark machines at the flame units' places, one beside each unit.
	 */
	inline constexpr int32 SparkMachineCount = FlameUnitCount;

	/**
	 * The last firing of an effect device's valve, as the desk fired it: the device's
	 * state is a pure function of it, so a held moment shows what a played one does.
	 */
	struct FDeviceShot
	{
		/**
		 * Whether the device has fired since the show began; while it has not, the rest is ignored.
		 */
		bool bHasFired = false;

		/**
		 * The seconds since the valve opened, 0 or more.
		 */
		double SinceFiredSeconds = 0.0;

		/**
		 * How long the valve stays open, seconds.
		 */
		double DurationSeconds = 0.0;
	};

	/**
	 * One CO2 jet's channels: its safety channel and its valve.
	 */
	struct FCo2JetState
	{
		/**
		 * Whether the safety channel enables the jet: a disabled jet ignores its valve.
		 */
		bool bIsArmed = false;

		/**
		 * The valve's last opening.
		 */
		FDeviceShot Shot;
	};

	/**
	 * One flame unit's channels: its safety channel, its flame valve and its big-flame valve.
	 */
	struct FFlameUnitState
	{
		/**
		 * Whether the safety channel enables the unit: a disabled unit ignores its valves.
		 */
		bool bIsArmed = false;

		/**
		 * The flame valve's last opening.
		 */
		FDeviceShot Shot;

		/**
		 * Whether the big-flame valve adds the aerosol's liquid fuel to the gas, for the personality's taller flame.
		 */
		bool bIsBigFlame = false;

		/**
		 * How much of its full light the flame gives, 0 to 1, which its gas is turned down for.
		 */
		double Level = 1.0;
	};

	/**
	 * One cold-spark fountain's channels: its safety channel, its fire channel, its height and its granule feed.
	 */
	struct FSparkMachineState
	{
		/**
		 * Whether the safety channel enables the machine: a disabled machine ignores its fire channel.
		 */
		bool bIsArmed = false;

		/**
		 * The fire channel's last opening.
		 */
		FDeviceShot Shot;

		/**
		 * How high the fountain throws, metres, within the personality's range.
		 */
		double HeightMetres = 3.0;

		/**
		 * The granule feed, 0 to 1 of the machine's fullest stream.
		 */
		double Density = 1.0;
	};

	/**
	 * One smoke machine's channels: its safety channel and its pump. Its smoke hangs in the air for most of a minute,
	 * so the machine still shows what it threw before its latest burst.
	 */
	struct FSmokeMachineState
	{
		/**
		 * Whether the safety channel enables the machine: a disabled machine ignores its pump's channel.
		 */
		bool bIsArmed = false;

		/**
		 * The pump's last run.
		 */
		FDeviceShot Shot;

		/**
		 * The run before that, as the desk recorded it.
		 */
		FDeviceShot Earlier;
	};

	/**
	 * The confetti cannons' channels, all twelve on one: their safety channel and their valves. What they threw lies on
	 * the ground through the show's start over, so the cannons still show it, and what they threw before that.
	 */
	struct FConfettiState
	{
		/**
		 * Whether the safety channel enables the cannons.
		 */
		bool bIsArmed = false;

		/**
		 * How many pieces they throw together.
		 */
		int32 Pieces = 0;

		/**
		 * Their last shot, whose pieces are in the air or on the ground.
		 */
		FDeviceShot Shot;

		/**
		 * The shot before it, whose pieces lie until those of the last come down on them.
		 */
		FDeviceShot Earlier;
	};

	/**
	 * Every effect device on the stage, in `PropsLayout`'s order of their places: the jets as
	 * `PropsLayout::Co2Nozzles`, the flame units and the spark machines as `PropsLayout::PyroJets`, the smoke machines
	 * as `PropsLayout::SmokeMachines`. Each is a real unit's channels, a safety channel and a fire channel among them;
	 * what it can do and its timing are its personality's (`EffectDevices.h`, `SmokeMachines.h`).
	 */
	struct FEffectDevicesState
	{
		/**
		 * The CO2 jets, the audience's left (x < 0) first, each side from the centre out.
		 */
		TStaticArray<FCo2JetState, JetCount> Co2Jets;

		/**
		 * The flame units, the audience's left (x < 0) first, each side from the centre out.
		 */
		TStaticArray<FFlameUnitState, FlameUnitCount> FlameUnits;

		/**
		 * The spark machines, one beside each flame unit, in the units' order.
		 */
		TStaticArray<FSparkMachineState, SparkMachineCount> SparkMachines;

		/**
		 * The smoke machines, the columns' first, each kind the audience's
		 * left (x < 0) first and each side from the centre out.
		 */
		TStaticArray<FSmokeMachineState, SmokeMachineCount> SmokeMachines;

		/**
		 * The confetti cannons under the roof (`ConfettiCannons`), which fire together.
		 */
		FConfettiState Confetti;
	};

	/**
	 * The special effects.
	 */
	struct FEffectsState
	{
		/**
		 * The flame units' burst: all ten fire together at the start of each phrase of acts 0 and 3.
		 */
		FEffectCue Flames;

		/**
		 * The sparks the flame units throw with each burst.
		 */
		FEffectCue Sparks;

		/**
		 * The fireballs' brightness, 0 to 1: up within .19 s of the
		 * burst, out between .54 and 1.06 s; it lights the stage.
		 */
		double FlameLevel = 0.0;

		/**
		 * The brightness the fireballs keep while the flames' valves stand
		 * open, 0 to 1; none where they rise and fall with the burst.
		 */
		TOptional<double> KeptFlameLevel;

		/**
		 * The CO2 jets' blast: 4.4 s of every 7.5 s through acts 4 and 5.
		 */
		FEffectCue Jets;

		/**
		 * Which jets blast, bit j for jet j: 0 to 2 on the audience's left from the centre out, 3 to 5 on the right:
		 * all six in act 4, the two nearest the centre in act 5.
		 */
		uint8 JetMask = 0;

		/**
		 * The columns of smoke along the stage lip: once, as the drop lands.
		 */
		FEffectCue SmokeColumns;

		/**
		 * The bed of smoke from upstage and the wings: once, as the build before the drop begins.
		 */
		FEffectCue SmokeBed;

		/**
		 * The confetti cannons' one shot: once, as the drop lands.
		 */
		FEffectCue Confetti;

		/**
		 * How many pieces of confetti the cannons throw together.
		 */
		int32 ConfettiPieces = 0;

		/**
		 * The effect devices' channels, which the cues above program in the
		 * built-in show (`EffectDevices::Program`) and a desk sets directly.
		 */
		FEffectDevicesState Devices;
	};

	/**
	 * The show's state beside the rig: the clock, the palette, the cue, the screens, the effects and the baffles.
	 */
	struct FShowState
	{
		/**
		 * Where the score stands.
		 */
		FShowClock Clock;

		/**
		 * The act's colours.
		 */
		FShowPalette Palette;

		/**
		 * The phrase's answer cue.
		 */
		FCueState Cue;

		/**
		 * The screens.
		 */
		FScreenState Screens;

		/**
		 * The special effects.
		 */
		FEffectsState Effects;

		/**
		 * How far down the baffles hang, 0 (rolled up out of sight) to 1: the three slatted panels, 65 m by 2.56 m,
		 * across the stage over the rig (18.9 to 22.2 m up, from 12 m behind to 1.6 m in front of the wall's line),
		 * which close the space over the stage in acts 4 and 5. The score lowers them over the last phrase before the
		 * finale and raises them over the opening's first. The LED wall's wing screens, five a side, always show.
		 */
		double BafflesDown = 0.0;

		/**
		 * Whether the programmer holds the act against the score's clock: it then
		 * plays on, where the score crosses into the next over an act's last bar.
		 */
		bool bIsActHeld = false;

		/**
		 * Whether its acts are a loaded Score's own, whose numbers say nothing of the built-in score's:
		 * no act tints the hall's canopy then, and the Views are framed as in the first (`Views::ActFraming`).
		 */
		bool bHasOwnActs = false;

		/**
		 * Whether the show has ended with its track: its act is still the last one, and lights nothing.
		 */
		bool bIsOver = false;

		/**
		 * The beat of the score the lights under the roof are struck and run on: playback's own whatever clock the
		 * programmer holds, as the effects are, so that a held beat never leaves a flash burning.
		 */
		double RoofBeat = 0.0;

		/**
		 * How long ago the opening before the show began, seconds, while it plays and for as long as what it struck
		 * rings on in the show's first beats (`Opening.h`); none in a show that did not come out of it. While it plays,
		 * the show's clock reads the last seconds of the score's loop, so what moves on its own (the mist, the crane,
		 * the crowd) moves on into the show's first beat without a jump.
		 */
		TOptional<double> OpeningSeconds;

		/**
		 * What plays the state (`PlaybackSource.h`), which gives the rest of its frame and its
		 * pictures. Null in a state nothing played, over which the built-in score's looks lie.
		 */
		TSharedPtr<const IPlaybackSource> Source;

		/**
		 * Whether what the programmer holds lies over it. Over the
		 * opening it does not: it waits for the show's first beat.
		 */
		bool bIsProgrammable = true;
	};

	/**
	 * How a moving head's shutter runs.
	 */
	enum class EShutterMode : uint8
	{
		/**
		 * The shutter stands at its opening.
		 */
		Steady,
		/**
		 * It flashes at the strobe rate, even flashes.
		 */
		Strobe,
		/**
		 * It flashes at random intervals around the strobe rate.
		 */
		RandomStrobe,
		/**
		 * It snaps open and closes slowly, at the strobe rate.
		 */
		PulseClose,
		/**
		 * It opens slowly and snaps closed, at the strobe rate.
		 */
		PulseOpen
	};

	/**
	 * Which prism sits in a moving head's beam.
	 */
	enum class EPrism : uint8
	{
		/**
		 * No prism: the plain image.
		 */
		None,
		/**
		 * Three images around the axis.
		 */
		Circular,
		/**
		 * Images in a row.
		 */
		Linear
	};

	/**
	 * One framing blade of a moving head.
	 */
	struct FFramingBlade
	{
		/**
		 * How far it is pushed into the beam, 0 (out) to 1 (past the centre).
		 */
		double Insertion = 0.0;

		/**
		 * Its angle against its own edge of the gate, degrees, -30 to 30.
		 */
		double Angle = 0.0;

		/**
		 * Whether two blades stand the same, field for field.
		 */
		bool operator==(const FFramingBlade& Other) const = default;
	};

	/**
	 * One moving head's channels, as a desk sends them: the targets its mechanics move to. How it hangs is the rig's
	 * (`FRigFixture`), what it is able to do its personality's (`FFixturePersonality`).
	 */
	struct FFixtureState
	{
		/**
		 * The pan, degrees about the base's axis, -270 to 270: 0
		 * faces the audience, positive turns toward the base's +x.
		 */
		double Pan = 0.0;

		/**
		 * The tilt, degrees from the base's axis, 0 to 180: 0 points straight
		 * out of the base (up when upright, down when hung), 90 level.
		 */
		double Tilt = 0.0;

		/**
		 * How fast pan and tilt move to their targets, 0 to 1 of the head's fastest.
		 */
		double MoveSpeed = 1.0;

		/**
		 * The dimmer, 0 (dark) to 1 (full); the light goes by its square (`RigLights::Output`).
		 */
		double Dimmer = 0.0;

		/**
		 * The shutter's opening, 0 (closed) to 1 (open).
		 */
		double Shutter = 1.0;

		/**
		 * How the shutter runs.
		 */
		EShutterMode ShutterMode = EShutterMode::Steady;

		/**
		 * The strobe rate, flashes a second, for every mode but Steady.
		 */
		double StrobeRate = 0.0;

		/**
		 * The cyan flag, 0 (out of the beam) to 1 (fully in).
		 */
		double Cyan = 0.0;

		/**
		 * The magenta flag, 0 (out of the beam) to 1 (fully in).
		 */
		double Magenta = 0.0;

		/**
		 * The yellow flag, 0 (out of the beam) to 1 (fully in).
		 */
		double Yellow = 0.0;

		/**
		 * The colour temperature correction, 0 (the source's white) to 1 (the warmest the head reaches).
		 */
		double Cto = 0.0;

		/**
		 * The colour wheel's position in slots: 0 is open, a whole number a filter
		 * of the personality's wheel, a fraction a split of two neighbours.
		 */
		double ColorWheel = 0.0;

		/**
		 * The zoom: the beam's full angle, degrees.
		 */
		double Zoom = 6.0;

		/**
		 * The distance at which the projected image is sharp, metres.
		 */
		double FocusDistance = 20.0;

		/**
		 * The iris, 0 (closed to its smallest) to 1 (open).
		 */
		double Iris = 1.0;

		/**
		 * The light frost, 0 (out of the beam) to 1 (fully in).
		 */
		double LightFrost = 0.0;

		/**
		 * The heavy frost, 0 (out of the beam) to 1 (fully in).
		 */
		double HeavyFrost = 0.0;

		/**
		 * The rotating gobo wheel's slot, 0 open.
		 */
		int32 RotatingGobo = 0;

		/**
		 * The rotating gobo's index angle, degrees.
		 */
		double RotatingGoboAngle = 0.0;

		/**
		 * The rotating gobo's rotation, degrees a second; 0 holds the index.
		 */
		double RotatingGoboSpeed = 0.0;

		/**
		 * The static gobo wheel's position in slots, 0 open, a fraction between two gobos.
		 */
		double StaticGobo = 0.0;

		/**
		 * The static gobo wheel's own rotation, slots a second; 0 holds the position.
		 */
		double StaticGoboSpeed = 0.0;

		/**
		 * How far the animation wheel is in the beam, 0 to 1.
		 */
		double AnimationWheel = 0.0;

		/**
		 * The animation wheel's rotation, degrees a second.
		 */
		double AnimationWheelSpeed = 0.0;

		/**
		 * The prism in the beam: in a target the one asked for, in what the mechanics
		 * report the one on the arm once it is half in, `EPrism::None` before.
		 */
		EPrism Prism = EPrism::None;

		/**
		 * The prism's index angle, degrees.
		 */
		double PrismAngle = 0.0;

		/**
		 * The prism's rotation, degrees a second; 0 holds the index.
		 */
		double PrismSpeed = 0.0;

		/**
		 * The four framing blades, clockwise from the top as the head looks down its beam.
		 */
		TStaticArray<FFramingBlade, 4> Framing;

		/**
		 * The whole framing module's rotation, degrees, -60 to 60.
		 */
		double FramingRotation = 0.0;

		/**
		 * Where the animation wheel stands, degrees, 0 to 360, as the head's mechanics report it
		 * (`FRigMechanics`); no command sets it, and in a target it is ignored: the wheel has no
		 * index, so only its speed is commanded and its angle is wherever it has turned to.
		 */
		double AnimationWheelAngle = 0.0;

		/**
		 * How far the prism's arm has swung into the beam, 0 (out) to 1 (in), as the
		 * head's mechanics report it; no command sets it, and in a target it is ignored.
		 */
		double PrismInsertion = 0.0;

		/**
		 * How much of its light the head shows in the frame, 0 to 1, as the desk plays it: the flash its shutter is in
		 * on the devices' clock (`FShowFrame::DeviceSeconds`), less what the limit on flicker leaves out
		 * (`FFlickerLimit`). No command sets it, and in a target it is ignored.
		 */
		double Flashed = 1.0;

		/**
		 * Whether two heads are the same, field for field.
		 */
		bool operator==(const FFixtureState& Other) const = default;
	};

	/**
	 * Where a motorised rail or a flown batten hangs.
	 */
	struct FTrussState
	{
		/**
		 * The height of its centre above the stage plan's floor (y = 0), metres.
		 */
		double Height = 0.0;

		/**
		 * Its tilt, degrees about the stage plan's z axis (toward the audience): positive raises its +x end.
		 */
		double Tilt = 0.0;

		/**
		 * How far a flown batten has travelled down toward the
		 * audience, 0 (flown out) to 1 (at its low trim); 0 for a rail.
		 */
		double Travel = 0.0;

		/**
		 * Whether two states pose a carrier the same, field for field.
		 */
		bool operator==(const FTrussState& Other) const = default;
	};

	/**
	 * The figure a laser projector's scanners draw, in the box its look places in the scan field.
	 */
	enum class ELaserPattern : uint8
	{
		/**
		 * A line from the box's left edge to its right: scanned whole it is a sheet of light, bent into a wave where
		 * the box has a height, and drawn as beams it is a fan.
		 */
		Line,

		/**
		 * The ellipse that fills the box: scanned whole it is a tunnel, and drawn as beams a cone of them.
		 */
		Circle,
	};

	/**
	 * One laser projector's look, as a laser desk addresses it: a figure with its place, size
	 * and turn in the scan field, how it is drawn and its movement, colour and output. A
	 * default-constructed look with a level above 0 is one beam along the projector's axis.
	 */
	struct FLaserState
	{
		/**
		 * The figure.
		 */
		ELaserPattern Pattern = ELaserPattern::Line;

		/**
		 * How many separate beams the figure is drawn as, spread evenly
		 * along it, 1 to 48; 0 scans it whole, one unbroken line.
		 */
		int32 Beams = 1;

		/**
		 * How far across the scan field the figure's centre lies, degrees off the projector's
		 * axis, positive toward the plan's +x. What lies outside the field is not drawn.
		 */
		double Pan = 0.0;

		/**
		 * How far up the scan field the figure's centre lies, degrees off the
		 * projector's axis, positive up. What lies outside the field is not drawn.
		 */
		double Tilt = 0.0;

		/**
		 * The width of the figure's box, degrees.
		 */
		double Width = 0.0;

		/**
		 * The height of the figure's box, degrees.
		 */
		double Height = 0.0;

		/**
		 * The figure's turn about its centre, degrees: positive raises its +x end.
		 */
		double Roll = 0.0;

		/**
		 * The share of the figure that is lit at once, 0 to 1: under 1, a lit stretch
		 * that runs along the figure with the phase, a chase where it is drawn as beams.
		 */
		double Fill = 1.0;

		/**
		 * The figure's movement, degrees: a turn sends a line's wave through one
		 * wavelength, a circle round once and a lit stretch once along the figure.
		 */
		double Phase = 0.0;

		/**
		 * The colour as a laser desk sets it: each channel the modulation of the projector's red, green or blue diode
		 * line, 0 to 1. The beam's colour is the mix of the three spectral lines (`LaserBeams::DrawnFlux`), so a
		 * channel of 1 is the line's full power, and red and green together make the lines' yellow.
		 */
		FLinearColor Color = FLinearColor::Black;

		/**
		 * The output, 0 to 1: the projector's master, scaling every line.
		 */
		double Level = 0.0;

		/**
		 * Whether two looks are the same, field for field: a projector whose look did not change is not drawn anew.
		 */
		bool operator==(const FLaserState& Other) const = default;
	};

	/**
	 * What a strobe of the field does with its light.
	 */
	enum class EStrobeMode : uint8
	{
		/**
		 * It burns.
		 */
		Steady,

		/**
		 * It flashes at its rate, or once where the rate is 0.
		 */
		Flash,

		/**
		 * It flashes at moments of its own, so that a share of the field is lit at once.
		 */
		Sparkle
	};

	/**
	 * One strobe of the field under the roof, as a lighting desk addresses
	 * it: how bright its bar and its plates are and when they flash.
	 */
	struct FStrobeState
	{
		/**
		 * The dimmer of its bar, 0 to 1; the light goes by its square, as a head's.
		 */
		double Intensity = 0.0;

		/**
		 * The dimmer of the two plates beside the bar, 0 to 1, by the same curve.
		 */
		double Plates = 0.0;

		/**
		 * The plates' colour, linear, each channel 0 to 1 of what the plate gives; the bar is white.
		 */
		FLinearColor Color = FLinearColor::White;

		/**
		 * Which segments of the bar are lit, a bit each, the first its house left end's.
		 */
		int32 Segments = AllStrobeSegments;

		/**
		 * What it does with its light.
		 */
		EStrobeMode Mode = EStrobeMode::Steady;

		/**
		 * How often it flashes, flashes a second; 0 for a single flash.
		 */
		double Rate = 0.0;

		/**
		 * How long a flash holds its full light, seconds.
		 */
		double FlashSeconds = 0.05;

		/**
		 * How long the light then takes to die away, seconds.
		 */
		double TailSeconds = 0.0;

		/**
		 * How much later the last row flashes than the first, beats; under 0 the first follows the last.
		 */
		double SpreadAlong = 0.0;

		/**
		 * How much later the last column flashes than the first, beats; under 0 the first follows the last.
		 */
		double SpreadAcross = 0.0;

		/**
		 * How long a beat of the two spreads lasts, seconds: at the tempo of the music
		 * that plays, on average where that changes before this strobe has its turn.
		 */
		double BeatSeconds = 0.0;

		/**
		 * The share of the field a sparkle lights at once.
		 */
		double Density = 0.05;

		/**
		 * How long its flashes have run, seconds: since the score struck it, or since the desk programmed it.
		 */
		double SinceStart = 0.0;

		/**
		 * How much of its light it shows in the frame, 0 to 1, as the desk plays it: the flash it is in, less what the
		 * limit on flicker leaves out (`FFlickerLimit`). No command sets it, and in a target it is ignored.
		 */
		double Flashed = 1.0;

		/**
		 * Whether two strobes are the same, field for field.
		 */
		bool operator==(const FStrobeState& Other) const = default;
	};

	/**
	 * What a pixel line draws.
	 */
	enum class EPixelLineSource : uint8
	{
		/**
		 * Its colour, still.
		 */
		Plain,

		/**
		 * A wave between its two colours that travels along it.
		 */
		Wave,

		/**
		 * Stretches of its colour that run along it over its second colour.
		 */
		Runner,

		/**
		 * The screens' picture, which runs on over the whole roof.
		 */
		Screens
	};

	/**
	 * What one tube of a pixel line shows, as a lighting desk addresses it. What travels is laid out along the whole
	 * line, so it runs on from tube to tube where they are in one state.
	 */
	struct FPixelTubeState
	{
		/**
		 * How bright it is, 0 to 1 of the pixels' full light.
		 */
		double Level = 0.0;

		/**
		 * Its colour, linear, each channel 0 to 1 of what the pixels give.
		 */
		FLinearColor Color = FLinearColor::White;

		/**
		 * The colour of a wave's troughs and of what lies between two runners.
		 */
		FLinearColor SecondColor = FLinearColor::Black;

		/**
		 * What it draws.
		 */
		EPixelLineSource Source = EPixelLineSource::Plain;

		/**
		 * How long a runner is, or a wave from crest to crest, metres.
		 */
		double Length = 8.0;

		/**
		 * How far behind a runner the next one follows, head to head, metres; 0 for one alone.
		 */
		double Spacing = 0.0;

		/**
		 * How fast it travels, metres a second, from the stage to the back of the hall; under 0 the other way.
		 */
		double Speed = 20.0;

		/**
		 * The share of a runner that fades out behind its head.
		 */
		double Tail = 0.5;

		/**
		 * How long it has travelled, seconds: since the score sent it, or since the desk programmed it.
		 */
		double SinceStart = 0.0;

		/**
		 * How much of its light the limit on flicker lets it show in the frame, 0 to
		 * 1 (`FFlickerLimit`). No command sets it, and in a target it is ignored.
		 */
		double Passed = 1.0;

		/**
		 * Whether two tubes are the same, field for field.
		 */
		bool operator==(const FPixelTubeState& Other) const = default;
	};

	/**
	 * The audience as the desk addresses it: the crowd follows the music unless the programmer holds its energy.
	 */
	struct FCrowdState
	{
		/**
		 * Whether the programmer holds the crowd's energy at `Energy`, in place of the energy the music gives it.
		 */
		bool bIsEnergyHeld = false;

		/**
		 * The energy the programmer holds, 0 (everyone standing,
		 * listening) to 1 (everyone jumping, arms up in every drop).
		 */
		double Energy = 0.0;

		/**
		 * Through how many of the last beats of the music that plays, on the show's clock, the audience
		 * stood and filmed what came before the show, as it does through the opening; 0 where nothing did.
		 */
		int32 StoodBeats = 0;

		/**
		 * How bright what the audience films is, a share of a lit stage, 0 to 1: the screens of its phones show it.
		 */
		double Filmed = 1.0;

		/**
		 * When the show ended, on the clock of the music that played, seconds, once it is over: the
		 * show's clock runs on past it, and the audience and the performer come to rest from there.
		 */
		TOptional<double> EndSeconds;
	};

	/**
	 * Everything the stage shows at one moment, indexed as `RigLayout` orders the rig.
	 */
	struct FShowFrame
	{
		/**
		 * The clock the LED faces' pictures are drawn at: the show's, unless they are held.
		 */
		const FShowClock& PictureClock() const
		{
			return HeldPictureClock ? *HeldPictureClock : Show.Clock;
		}

		/**
		 * The show's state beside the rig.
		 */
		FShowState Show;

		/**
		 * What the programmer has on the LED panels over the show's own picture, each over the ones before it.
		 */
		TArray<FScreenUse> ScreenUses;

		/**
		 * The light of what the LED faces show, before the walls' master level.
		 */
		FPanelsLight Picture;

		/**
		 * How much of its light each group of LED panels shows of what the walls' master level
		 * leaves, 0 to 1, in the order of `FPanelsLight`: under 1 where the limit on flicker
		 * holds one group and not another. No command sets it, and `Picture` has it already.
		 */
		TStaticArray<double, PanelGroupCount> PanelsPassed = TStaticArray<double, PanelGroupCount>(InPlace, 1.0);

		/**
		 * The clock the LED faces' pictures stand at where the limit on flicker holds them as the desk's last step had
		 * them (`FRoomLights::Show`); none where they run with the show.
		 */
		TOptional<FShowClock> HeldPictureClock;

		/**
		 * The rig's devices' own clock, seconds: the show's moment at a jump, running with the show
		 * while it plays and with the world's time while the desk holds, as a real rig's devices run on
		 * with their timecode stopped, and still in a capture's hold (`FDesk::Freeze`). What a device
		 * does on its own while the show stands (an effect device's shot running out) runs on it.
		 */
		FDeviceSeconds DeviceSeconds;

		/**
		 * The clock of the hall's air, seconds, from 0 up to the 90 it goes round
		 * in (`StageAirLayout::AirLoopSeconds`): it counts from the show's first
		 * beat, and runs on through the opening and from one track into the next.
		 */
		double AirSeconds = 0.0;

		/**
		 * The rails, from x = -30 m (the audience's left) to x = 30 m.
		 */
		TStaticArray<FTrussState, RailCount> Rails;

		/**
		 * The flown battens, in `RigLayout::FlownBattens()` order.
		 */
		TStaticArray<FTrussState, FlownBattenCount> Flown;

		/**
		 * The moving heads, in `RigLayout::Fixtures()` order.
		 */
		TStaticArray<FFixtureState, FixtureCount> Fixtures;

		/**
		 * The laser projectors, in `RigLayout::LaserProjectors()` order.
		 */
		TStaticArray<FLaserState, LaserProjectorCount> Lasers;

		/**
		 * The strobe field, row by row from the stage, each row from house left (`StrobeField`).
		 */
		TStaticArray<FStrobeState, StrobeCount> Strobes;

		/**
		 * The pixel lines' tubes, line by line from house left, each from its end over the stage (`PixelLines`); a
		 * place left out of a line keeps a state that nothing shows.
		 */
		TStaticArray<FPixelTubeState, PixelTubeCount> PixelTubes;

		/**
		 * The audience.
		 */
		FCrowdState Crowd;

		/**
		 * Where the views' cameras stand, which the stage fills in as it takes the frame from
		 * the desk: it puts its own camera at the watched view's place, and the lasers keep
		 * out of them all. The one place both read, so neither can move without the other.
		 */
		FCameraPlaces Cameras;

		/**
		 * How fast the crane's camera moves, metres a second, filled in with them: no other moves within an act.
		 */
		FVector CraneVelocity = FVector::ZeroVector;

		/**
		 * How far each view's camera is opened over its line-up, stops, in `EPerihelionView`'s order and below 0
		 * stopped down, as the desk rides them all with the show (`ViewExposure::Opened`).
		 */
		TStaticArray<double, ViewCount> OpenStops = TStaticArray<double, ViewCount>(InPlace, 0.0);
	};
}
