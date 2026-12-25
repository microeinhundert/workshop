#include "Stage/CommandRanges.h"

#include "ConfettiFall.h"
#include "FixturePersonality.h"
#include "Flash.h"
#include "LaserBeams.h"
#include "Score.h"
#include "ShowFrame.h"

namespace Perihelion::CommandRanges
{
	namespace
	{
		/**
		 * The fastest the transport plays, a multiple of real time. The command headers document this bound and the
		 * others here beside the fields they hold for.
		 */
		constexpr double FastestRate = 8.0;

		/**
		 * The fastest tempo the clock is programmed to, beats per minute.
		 */
		constexpr double FastestTempo = 300.0;

		/**
		 * The furthest down a watcher tilts a View, degrees.
		 */
		constexpr double LowestPitch = -75.0;

		/**
		 * The furthest up a watcher tilts a View, degrees.
		 */
		constexpr double HighestPitch = 70.0;

		/**
		 * The closest a watcher zooms, a multiple of the lens's focal length.
		 */
		constexpr double ClosestZoom = 7.0;

		/**
		 * The end of the score, beats from its start.
		 */
		constexpr double LastBeat = Score::BeatsPerAct * ActCount;

		/**
		 * The score's last bar, counted from 0.
		 */
		constexpr int32 LastBar = ActCount * Score::BeatsPerAct / Score::BeatsPerBar - 1;

		/**
		 * The score's last phrase, counted from 0.
		 */
		constexpr int32 LastPhrase = ActCount * Score::BeatsPerAct / Score::BeatsPerPhrase - 1;

		/**
		 * The beats an answer cue lasts, and as many before it that its beat counts back over.
		 */
		constexpr double CueBeats = Score::BeatsPerPhrase / 2.0;

		/**
		 * The furthest a framing blade is asked to turn against its edge either way, degrees.
		 */
		constexpr double SteepestBlade = 30.0;

		/**
		 * The highest a rail or flown batten is asked to hang, metres above the hall's floor.
		 */
		constexpr double HighestTruss = 30.0;

		/**
		 * The furthest a rail or flown batten is asked to tilt either way, degrees.
		 */
		constexpr double SteepestTruss = 45.0;

		/**
		 * The width and height of a laser projector's scan field, degrees.
		 */
		constexpr double ScanField = LaserPersonalities::ShowLaser.ScanDegrees;

		/**
		 * The jet mask with every jet's bit set.
		 */
		constexpr uint32 AllJets = (1U << JetCount) - 1U;

		/**
		 * The shortest flash a strobe gives, seconds.
		 */
		constexpr double ShortestFlash = 0.007;

		/**
		 * The longest it gives, seconds.
		 */
		constexpr double LongestFlash = 0.65;

		/**
		 * The longest a flash is asked to die away over, seconds.
		 */
		constexpr double LongestTail = 1.0;

		/**
		 * The most beats a chase is asked to take over the strobe field, either way.
		 */
		constexpr double WidestSpread = 4.0;

		/**
		 * The largest share of the field a sparkle lights at once: under what counts as a flash of the room, so a
		 * sparkle never meets the limit on flicker.
		 */
		constexpr double DensestSparkle = 0.05;

		/**
		 * The shortest runner or wave a pixel line draws, metres.
		 */
		constexpr double ShortestPattern = 0.1;

		/**
		 * The fastest it is asked to run either way, metres a second: a metre a frame.
		 */
		constexpr double FastestRunner = 60.0;

		/**
		 * The most pieces of confetti a shot throws, which is what the graphics card keeps room for.
		 */
		constexpr double MostConfetti = 1000000.0;
		static_assert(MostConfetti == ConfettiLayout::ConfettiMost, "The guard lets through as much confetti as the stage can let fall.");

		/**
		 * A field's declaration with a range.
		 */
		FDeclared Ranged(const FString& Pattern, const double Lowest, const double Highest)
		{
			return {Pattern, FBound(TInPlaceType<FRange>(), FRange{Lowest, Highest})};
		}

		/**
		 * A field's declaration that takes any finite number.
		 */
		FDeclared Wrapped(const FString& Pattern)
		{
			return {Pattern, FBound(TInPlaceType<FWrapped>())};
		}

		/**
		 * A head's index within the group its entry names.
		 */
		FDeclared GroupIndex(const FString& Pattern)
		{
			return {Pattern, FBound(TInPlaceType<FGroupIndex>())};
		}

		/**
		 * A field the stage takes no number for, and why.
		 */
		FDeclared Refused(const FString& Pattern, const TCHAR* const Reason)
		{
			return {Pattern, FBound(TInPlaceType<FRefused>(), FRefused{Reason})};
		}

		/**
		 * A field that names a colour preset, and what for.
		 */
		FDeclared PresetName(const FString& Pattern, const EPresetUse Use)
		{
			return {Pattern, FBound(TInPlaceType<FPresetName>(), FPresetName{Use})};
		}

		/**
		 * The fields of an effect cue under a path.
		 */
		void AddEffect(TArray<FDeclared>& Table, const FString& Path)
		{
			Table.Add(Ranged(Path + TEXT(".StartSeconds"), 0.0, Score::LoopSeconds));
			Table.Add(Ranged(Path + TEXT(".DurationSeconds"), 0.0, Score::LoopSeconds));
			Table.Add(Ranged(Path + TEXT(".Elapsed"), 0.0, Score::LoopSeconds));
		}

		/**
		 * The channels of a moving head under a path, each over the range the state documents (`FFixtureState`) and the
		 * head's personality reaches.
		 */
		void AddHead(TArray<FDeclared>& Table, const FString& Path, const FFixturePersonality& Head)
		{
			const FFixtureSpeeds& Speeds = Head.Speeds;
			const FString Parameters = Path + TEXT(".Parameters.");

			Table.Add(Ranged(Parameters + TEXT("Pan"), -Head.FurthestPan(), Head.FurthestPan()));
			Table.Add(Ranged(Parameters + TEXT("Tilt"), 0.0, 180.0));
			Table.Add(Ranged(Parameters + TEXT("StrobeRate"), 0.0, Head.FastestStrobe));
			Table.Add(Ranged(Parameters + TEXT("ColorWheel"), 0.0, Head.ColorWheel.Num()));
			Table.Add(Ranged(Parameters + TEXT("Zoom"), Head.NarrowestZoom, Head.WidestZoom));
			Table.Add(Ranged(Parameters + TEXT("FocusDistance"), Head.NearestFocus, Head.FurthestFocus));
			Table.Add(Ranged(Parameters + TEXT("RotatingGobo"), 0.0, Head.RotatingGobos.Num()));
			Table.Add(Wrapped(Parameters + TEXT("RotatingGoboAngle")));
			Table.Add(Ranged(Parameters + TEXT("RotatingGoboSpeed"), -Speeds.GoboRotation.Speed, Speeds.GoboRotation.Speed));
			Table.Add(Ranged(Parameters + TEXT("StaticGobo"), 0.0, Head.StaticGobos.Num()));
			Table.Add(Ranged(Parameters + TEXT("StaticGoboSpeed"), -Speeds.GoboWheel.Speed, Speeds.GoboWheel.Speed));
			Table.Add(Ranged(Parameters + TEXT("AnimationWheelSpeed"), -Speeds.AnimationRotation.Speed, Speeds.AnimationRotation.Speed));
			Table.Add(Wrapped(Parameters + TEXT("PrismAngle")));
			Table.Add(Ranged(Parameters + TEXT("PrismSpeed"), -Speeds.PrismRotation.Speed, Speeds.PrismRotation.Speed));
			Table.Add(Ranged(Parameters + TEXT("Framing[].Angle"), -SteepestBlade, SteepestBlade));
			Table.Add(Ranged(Parameters + TEXT("FramingRotation"), -Head.FramingTurn, Head.FramingTurn));

			// The shares, each 0 to 1.
			for (const TCHAR* const Share :
				{TEXT("MoveSpeed"), TEXT("Dimmer"), TEXT("Shutter"), TEXT("Cyan"), TEXT("Magenta"), TEXT("Yellow"), TEXT("Cto"), TEXT("Iris"), TEXT("LightFrost"), TEXT("HeavyFrost"), TEXT("AnimationWheel"), TEXT("Framing[].Insertion")})
			{
				Table.Add(Ranged(Parameters + Share, 0.0, 1.0));
			}
		}

		/**
		 * The channels of a colour under a path: red, green and blue, each 0 to 1.
		 */
		void AddChannels(TArray<FDeclared>& Table, const FString& Path)
		{
			for (const TCHAR* const Channel : {TEXT(".R"), TEXT(".G"), TEXT(".B")})
			{
				Table.Add(Ranged(Path + Channel, 0.0, 1.0));
			}
		}

		/**
		 * The fields of a truss entry under a path, with how many trusses its index counts and the bound of its travel.
		 */
		void AddTruss(TArray<FDeclared>& Table, const FString& Path, const int32 Count, FDeclared Travel)
		{
			Table.Add(Ranged(Path + TEXT(".Index"), 0.0, Count - 1.0));
			Table.Add(Ranged(Path + TEXT(".Parameters.Height"), 0.0, HighestTruss));
			Table.Add(Ranged(Path + TEXT(".Parameters.Tilt"), -SteepestTruss, SteepestTruss));
			Table.Add(MoveTemp(Travel));
		}

		/**
		 * Declares the bound of every number the stage's functions take, command by command.
		 */
		TArray<FDeclared> Declare()
		{
			TArray<FDeclared> Table = {
				Wrapped(TEXT("SetTransport.Command.Seconds")),
				Ranged(TEXT("SetTransport.Command.Rate"), 0.0, FastestRate),

				Wrapped(TEXT("SetView.Command.Yaw")),
				Ranged(TEXT("SetView.Command.Pitch"), LowestPitch, HighestPitch),
				Ranged(TEXT("SetView.Command.Zoom"), 1.0, ClosestZoom),

				Ranged(TEXT("SetShow.Command.Clock.Seconds"), 0.0, Score::LoopSeconds),
				Ranged(TEXT("SetShow.Command.Clock.Tempo"), 0.0, FastestTempo),
				Ranged(TEXT("SetShow.Command.Clock.Beat"), 0.0, LastBeat),
				Ranged(TEXT("SetShow.Command.Clock.Pulse"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Clock.Bar"), 0.0, LastBar),
				Ranged(TEXT("SetShow.Command.Clock.Phrase"), 0.0, LastPhrase),
				Ranged(TEXT("SetShow.Command.Clock.PhraseBeat"), 0.0, Score::BeatsPerPhrase),
				Ranged(TEXT("SetShow.Command.Clock.Act"), 0.0, ActCount - 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Cue.BackdropLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Level"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Beat"), -CueBeats, CueBeats),
				Ranged(TEXT("SetShow.Command.Screens.MotifLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Screens.BackdropLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Screens.WallLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Effects.FlameLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Effects.JetMask"), 0.0, AllJets),
				Ranged(TEXT("SetShow.Command.Effects.ConfettiPieces"), 0.0, MostConfetti),

				Ranged(TEXT("SetFixtures.Command.Fixtures[].Id"), 0.0, FixtureCount - 1.0),
				GroupIndex(TEXT("SetFixtures.Command.Fixtures[].Index")),
				Ranged(TEXT("SetLasers.Command.Lasers[].Index"), 0.0, LaserProjectorCount - 1.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Gap"), 0.0, Backdrop::GapCount - 1.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Beams"), 0.0, LaserBeams::MaximumBeams),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Pan"), -ScanField / 2.0, ScanField / 2.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Tilt"), -ScanField / 2.0, ScanField / 2.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Width"), 0.0, ScanField),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Height"), 0.0, ScanField),
				Wrapped(TEXT("SetLasers.Command.Lasers[].Parameters.Roll")),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Fill"), 0.0, 1.0),
				Wrapped(TEXT("SetLasers.Command.Lasers[].Parameters.Phase")),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Level"), 0.0, 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Index"), 0.0, StrobeCount - 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Row"), 0.0, StrobeRowCount - 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Column"), 0.0, StrobeColumnCount - 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.Intensity"), 0.0, 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.Plates"), 0.0, 1.0),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.Segments"), 0.0, AllStrobeSegments),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.Rate"), 0.0, FlashLimits::MostASecond),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.FlashSeconds"), ShortestFlash, LongestFlash),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.TailSeconds"), 0.0, LongestTail),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.SpreadAlong"), -WidestSpread, WidestSpread),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.SpreadAcross"), -WidestSpread, WidestSpread),
				Ranged(TEXT("SetStrobes.Command.Strobes[].Parameters.Density"), 0.0, DensestSparkle),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Line"), 0.0, PixelLineCount - 1.0),
				Ranged(TEXT("SetPixelLines.Command.Lines[].From"), 0.0, PixelTubesPerLine),
				Ranged(TEXT("SetPixelLines.Command.Lines[].To"), 0.0, PixelTubesPerLine),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Parameters.Level"), 0.0, 1.0),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Parameters.Length"), ShortestPattern, PixelTubesPerLine),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Parameters.Spacing"), 0.0, PixelTubesPerLine),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Parameters.Speed"), -FastestRunner, FastestRunner),
				Ranged(TEXT("SetPixelLines.Command.Lines[].Parameters.Tail"), 0.0, 1.0),

				PresetName(TEXT("SetColorPresets.Command.Presets[].Name"), EPresetUse::Stores),
				PresetName(TEXT("RemoveColorPresets.Command.Names[]"), EPresetUse::Removes),
			};

			for (const TCHAR* const Effect : {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets"), TEXT("SmokeColumns"), TEXT("SmokeBed"), TEXT("Confetti")})
			{
				AddEffect(Table, FString::Printf(TEXT("SetShow.Command.Effects.%s"), Effect));
			}

			for (const TCHAR* const Color : {TEXT("SetShow.Command.Palette.Primary"), TEXT("SetShow.Command.Palette.Secondary"), TEXT("SetShow.Command.Cue.Cue.Gel"), TEXT("SetShow.Command.Screens.Primary"), TEXT("SetShow.Command.Screens.Secondary"),
					 TEXT("SetFixtures.Command.Fixtures[].Parameters.Color"), TEXT("SetLasers.Command.Lasers[].Parameters.Color"), TEXT("SetStrobes.Command.Strobes[].Parameters.Color"), TEXT("SetPixelLines.Command.Lines[].Parameters.Color"),
					 TEXT("SetPixelLines.Command.Lines[].Parameters.SecondColor")})
			{
				AddChannels(Table, Color);
				Table.Add(PresetName(FString::Printf(TEXT("%s.Preset"), Color), EPresetUse::Follows));
			}

			AddChannels(Table, TEXT("SetColorPresets.Command.Presets[].Color"));
			AddHead(Table, TEXT("SetFixtures.Command.Fixtures[]"), Personalities::Profile);
			AddTruss(Table, TEXT("SetTrusses.Command.Rails[]"), RailCount, Refused(TEXT("SetTrusses.Command.Rails[].Parameters.Travel"), TEXT("a flown batten's: a rail stands on the deck and travels nowhere")));
			AddTruss(Table, TEXT("SetTrusses.Command.Flown[]"), FlownBattenCount, Ranged(TEXT("SetTrusses.Command.Flown[].Parameters.Travel"), 0.0, 1.0));

			return Table;
		}

		/**
		 * The declarations, made once.
		 */
		const TArray<FDeclared>& Table()
		{
			static const TArray<FDeclared> Declared = Declare();

			return Declared;
		}
	}

	const FDeclared* Find(const FStringView Pattern)
	{
		return Table().FindByPredicate([Pattern](const FDeclared& Declared) {
			return FStringView(Declared.Pattern).Equals(Pattern, ESearchCase::IgnoreCase);
		});
	}

	TConstArrayView<FDeclared> All()
	{
		return Table();
	}
}
