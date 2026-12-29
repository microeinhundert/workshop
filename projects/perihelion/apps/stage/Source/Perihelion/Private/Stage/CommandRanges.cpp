#include "Stage/CommandRanges.h"

#include "Algo/AllOf.h"

#include "Backdrop.h"
#include "ConfettiFall.h"
#include "FixturePersonality.h"
#include "Flash.h"
#include "LaserBeams.h"
#include "Score.h"
#include "Screens/ScreenPanels.h"
#include "ShowFrame.h"
#include "Stage/ScreenLimits.h"
#include "Svg/SvgLimits.h"

namespace Perihelion::CommandRanges
{
	namespace
	{
		/**
		 * The fastest the transport plays, a multiple of real time. The command headers
		 * document this bound and the others here beside the fields they hold for.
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
		 * The largest share of the field a sparkle lights at once: under what counts
		 * as a flash of the room, so a sparkle never meets the limit on flicker.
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
		 * The shortest pass of a phaser, beats: a 64th note.
		 */
		constexpr double ShortestPass = 0.0625;

		/**
		 * The longest, beats: more than any act of the show.
		 */
		constexpr double LongestPass = 512.0;

		/**
		 * The narrowest step of a phaser beside one of 1.
		 */
		constexpr double NarrowestStep = 0.01;

		/**
		 * The widest beside one of 1.
		 */
		constexpr double WidestStep = 100.0;

		/**
		 * The most heads an entry names: the largest group's.
		 */
		constexpr int32 LargestGroup = [] {
			int32 Largest = 0;

			for (const int32 Size : FixtureGroupSizes)
			{
				Largest = Size > Largest ? Size : Largest;
			}

			return Largest;
		}();

		/**
		 * The shortest cycle of a layer or an effect of the screens, beats.
		 */
		constexpr double ShortestCycle = 0.25;

		/**
		 * The longest, beats: the show's loop.
		 */
		constexpr double LongestCycle = LastBeat;

		/**
		 * The longest the screens cross from one picture into another, beats.
		 */
		constexpr double LongestCrossing = 64.0;

		/**
		 * The highest seed, by which a layer or an effect of the screens picks one of its variations.
		 */
		constexpr double HighestSeed = 65535.0;

		/**
		 * The most forms a layer of the screens draws, and the most steps an effect cuts its light into.
		 */
		constexpr double MostForms = 64.0;

		/**
		 * The furthest a layer of the screens' content lies from its frame's centre, picture units.
		 */
		constexpr double FurthestAway = 4.0;

		/**
		 * The widest the edge of a drawing's surfaces is drawn, LEDs.
		 */
		constexpr double WidestOutline = 20.0;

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
		 * A field's declaration with a range and 0 beside it, which turns off what the field sets.
		 */
		FDeclared RangedOrOff(const FString& Pattern, const double Lowest, const double Highest)
		{
			return {Pattern, FBound(TInPlaceType<FRangeOrOff>(), FRangeOrOff{FRange{Lowest, Highest}})};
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
		 * A field that names a layer of the screens' content.
		 */
		FDeclared LayerName(const FString& Pattern)
		{
			return {Pattern, FBound(TInPlaceType<FLayerName>())};
		}

		/**
		 * A field that holds a text of so many characters at most, which is held to no form.
		 */
		FDeclared FreeText(const FString& Pattern, const int32 Longest)
		{
			return {Pattern, FBound(TInPlaceType<FFreeText>(), FFreeText{Longest})};
		}

		/**
		 * A field that holds an artist's name.
		 */
		FDeclared ArtistName(const FString& Pattern)
		{
			return {Pattern, FBound(TInPlaceType<FArtistName>())};
		}

		/**
		 * A field that holds a SHA-256.
		 */
		FDeclared Digest(const FString& Pattern)
		{
			return {Pattern, FBound(TInPlaceType<FDigest>())};
		}

		/**
		 * A field that names a preset, of which kind and what for.
		 */
		FDeclared PresetName(const FString& Pattern, const EPresetKind Kind, const EPresetUse Use)
		{
			return {Pattern, FBound(TInPlaceType<FPresetName>(), FPresetName{Kind, Use})};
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
		 * How long a phaser's pass takes and how its steps share it, under its path.
		 */
		void AddPhaser(TArray<FDeclared>& Table, const FString& Path)
		{
			Table.Add(Ranged(Path + TEXT(".Beats"), ShortestPass, LongestPass));
			Table.Add(Wrapped(Path + TEXT(".Phases[]")));
			Table.Add(Ranged(Path + TEXT(".Steps[].Width"), NarrowestStep, WidestStep));
		}

		/**
		 * The same of one whose steps go over into each other.
		 */
		void AddBlendingPhaser(TArray<FDeclared>& Table, const FString& Path)
		{
			AddPhaser(Table, Path);
			Table.Add(Ranged(Path + TEXT(".Steps[].Transition"), 0.0, 1.0));
		}

		/**
		 * A channel of numbers over a range: its values, its phaser's, and
		 * its swing's, which move it by the whole range at most either way.
		 */
		void AddNumbers(TArray<FDeclared>& Table, const FString& Path, const double Lowest, const double Highest)
		{
			Table.Add(Ranged(Path + TEXT(".Values[]"), Lowest, Highest));
			Table.Add(Ranged(Path + TEXT(".Phaser.Steps[].Value"), Lowest, Highest));
			Table.Add(Ranged(Path + TEXT(".Swing.Steps[].Value"), Lowest - Highest, Highest - Lowest));
			AddBlendingPhaser(Table, Path + TEXT(".Phaser"));
			AddBlendingPhaser(Table, Path + TEXT(".Swing"));
		}

		/**
		 * A channel of numbers any finite one suits.
		 */
		void AddWrappedNumbers(TArray<FDeclared>& Table, const FString& Path)
		{
			Table.Add(Wrapped(Path + TEXT(".Values[]")));
			Table.Add(Wrapped(Path + TEXT(".Phaser.Steps[].Value")));
			Table.Add(Wrapped(Path + TEXT(".Swing.Steps[].Value")));
			AddBlendingPhaser(Table, Path + TEXT(".Phaser"));
			AddBlendingPhaser(Table, Path + TEXT(".Swing"));
		}

		/**
		 * A channel of whole numbers over a range.
		 */
		void AddCounts(TArray<FDeclared>& Table, const FString& Path, const double Lowest, const double Highest)
		{
			Table.Add(Ranged(Path + TEXT(".Values[]"), Lowest, Highest));
			Table.Add(Ranged(Path + TEXT(".Phaser.Steps[].Value"), Lowest, Highest));
			AddPhaser(Table, Path + TEXT(".Phaser"));
		}

		/**
		 * The same with 0 beside the range, which turns off what the channel sets.
		 */
		void AddCountsOrOff(TArray<FDeclared>& Table, const FString& Path, const double Lowest, const double Highest)
		{
			Table.Add(RangedOrOff(Path + TEXT(".Values[]"), Lowest, Highest));
			Table.Add(RangedOrOff(Path + TEXT(".Phaser.Steps[].Value"), Lowest, Highest));
			AddPhaser(Table, Path + TEXT(".Phaser"));
		}

		/**
		 * What a layer of the screens' content and the mask of one both have under a path: the drawing and how it
		 * shows, the place, the level and the effects. An effect's strength, size and count are declared as wide as the
		 * widest kind takes them; the guard holds each to its own kind's (`FScreenEffectFields`).
		 */
		void AddDrawing(TArray<FDeclared>& Table, const FString& Path)
		{
			Table.Add(PresetName(Path + TEXT(".Drawing"), EPresetKind::Drawing, EPresetUse::Follows));
			AddNumbers(Table, Path + TEXT(".PositionAcross"), -FurthestAway, FurthestAway);
			AddNumbers(Table, Path + TEXT(".PositionUp"), -FurthestAway, FurthestAway);
			AddNumbers(Table, Path + TEXT(".Scale"), 0.05, 20.0);
			AddNumbers(Table, Path + TEXT(".Stretch"), 0.1, 10.0);
			AddNumbers(Table, Path + TEXT(".Rotation"), -3600.0, 3600.0);
			AddNumbers(Table, Path + TEXT(".Outline"), 0.0, WidestOutline);
			AddNumbers(Table, Path + TEXT(".RevealAngle"), -360.0, 360.0);

			// The shares, each 0 to 1.
			for (const TCHAR* const Share : {TEXT(".Level"), TEXT(".Draw"), TEXT(".Trace"), TEXT(".Fill"), TEXT(".Reveal"), TEXT(".Effects[].Wet")})
			{
				AddNumbers(Table, Path + Share, 0.0, 1.0);
			}

			AddNumbers(Table, Path + TEXT(".Effects[].Amount"), -720.0, 720.0);
			AddNumbers(Table, Path + TEXT(".Effects[].Angle"), -360.0, 360.0);
			AddNumbers(Table, Path + TEXT(".Effects[].Size"), 0.0, 4.0);
			AddCounts(Table, Path + TEXT(".Effects[].Count"), 1.0, MostForms);
			Table.Add(Ranged(Path + TEXT(".Effects[].Seed"), 0.0, HighestSeed));
			Table.Add(RangedOrOff(Path + TEXT(".Effects[].Beats"), ShortestCycle, LongestCycle));
		}

		/**
		 * The parameters of a layer of the screens' content under a path, but its colours.
		 */
		void AddLayerParameters(TArray<FDeclared>& Table, const FString& Path)
		{
			AddDrawing(Table, Path);
			AddDrawing(Table, Path + TEXT(".Mask"));
			Table.Add(RangedOrOff(Path + TEXT(".Beats"), ShortestCycle, LongestCycle));
			Table.Add(Ranged(Path + TEXT(".Seed"), 0.0, HighestSeed));
			AddNumbers(Table, Path + TEXT(".Phase"), -360.0, 360.0);
			AddNumbers(Table, Path + TEXT(".Distortion"), 0.0, 2.0);
			AddNumbers(Table, Path + TEXT(".Contrast"), 0.25, 8.0);
			Table.Add(FreeText(Path + TEXT(".Elements[].Id"), ScreenLimits::LongestElementId));
			AddCounts(Table, Path + TEXT(".Count"), 1.0, MostForms);
			AddCounts(Table, Path + TEXT(".Detail"), 1.0, 5.0);
			AddCounts(Table, Path + TEXT(".RepeatAcross"), 1.0, 16.0);
			AddCounts(Table, Path + TEXT(".RepeatUp"), 1.0, 16.0);
			AddCountsOrOff(Table, Path + TEXT(".Segments"), 2.0, 24.0);

			// The shares, each 0 to 1.
			for (const TCHAR* const Share : {TEXT(".PaletteShift"), TEXT(".Density"), TEXT(".Width"), TEXT(".Softness"), TEXT(".Glow"), TEXT(".First"), TEXT(".Second"), TEXT(".Elements[].Level"), TEXT(".Elements[].Draw")})
			{
				AddNumbers(Table, Path + Share, 0.0, 1.0);
			}
		}

		/**
		 * The rules of a selection under a path, over the most an entry names.
		 */
		void AddSelection(TArray<FDeclared>& Table, const FString& Path, const int32 Most)
		{
			Table.Add(Ranged(Path + TEXT(".Every"), 1.0, Most));
			Table.Add(Ranged(Path + TEXT(".Offset"), 0.0, Most - 1.0));
			Table.Add(Ranged(Path + TEXT(".Blocks"), 1.0, Most));
			Table.Add(Ranged(Path + TEXT(".Wings"), 1.0, Most));
			Table.Add(Ranged(Path + TEXT(".Groups"), 0.0, Most));
		}

		/**
		 * The channels of a moving head under a path, each over the range the
		 * state documents (`FFixtureState`) and the head's personality reaches.
		 */
		void AddHead(TArray<FDeclared>& Table, const FString& Path, const FFixturePersonality& Head)
		{
			const FFixtureSpeeds& Speeds = Head.Speeds;
			const FString Parameters = Path + TEXT(".Parameters.");

			AddNumbers(Table, Parameters + TEXT("Pan"), -Head.FurthestPan(), Head.FurthestPan());
			AddNumbers(Table, Parameters + TEXT("Tilt"), 0.0, 180.0);
			AddNumbers(Table, Parameters + TEXT("StrobeRate"), 0.0, Head.FastestStrobe);
			AddNumbers(Table, Parameters + TEXT("ColorWheel"), 0.0, Head.ColorWheel.Num());
			AddNumbers(Table, Parameters + TEXT("Zoom"), Head.NarrowestZoom, Head.WidestZoom);
			AddNumbers(Table, Parameters + TEXT("FocusDistance"), Head.NearestFocus, Head.FurthestFocus);
			AddCounts(Table, Parameters + TEXT("RotatingGobo"), 0.0, Head.RotatingGobos.Num());
			AddWrappedNumbers(Table, Parameters + TEXT("RotatingGoboAngle"));
			AddNumbers(Table, Parameters + TEXT("RotatingGoboSpeed"), -Speeds.GoboRotation.Speed, Speeds.GoboRotation.Speed);
			AddNumbers(Table, Parameters + TEXT("StaticGobo"), 0.0, Head.StaticGobos.Num());
			AddNumbers(Table, Parameters + TEXT("StaticGoboSpeed"), -Speeds.GoboWheel.Speed, Speeds.GoboWheel.Speed);
			AddNumbers(Table, Parameters + TEXT("AnimationWheelSpeed"), -Speeds.AnimationRotation.Speed, Speeds.AnimationRotation.Speed);
			AddWrappedNumbers(Table, Parameters + TEXT("PrismAngle"));
			AddNumbers(Table, Parameters + TEXT("PrismSpeed"), -Speeds.PrismRotation.Speed, Speeds.PrismRotation.Speed);
			AddNumbers(Table, Parameters + TEXT("Framing[].Angle"), -SteepestBlade, SteepestBlade);
			AddNumbers(Table, Parameters + TEXT("FramingRotation"), -Head.FramingTurn, Head.FramingTurn);

			// The shares, each 0 to 1.
			for (const TCHAR* const Share :
				{TEXT("MoveSpeed"), TEXT("Dimmer"), TEXT("Shutter"), TEXT("Cyan"), TEXT("Magenta"), TEXT("Yellow"), TEXT("Cto"), TEXT("Iris"), TEXT("LightFrost"), TEXT("HeavyFrost"), TEXT("AnimationWheel"), TEXT("Framing[].Insertion")})
			{
				AddNumbers(Table, Parameters + Share, 0.0, 1.0);
			}
		}

		/**
		 * The channels of a laser projector under a path.
		 */
		void AddProjector(TArray<FDeclared>& Table, const FString& Path)
		{
			const FString Parameters = Path + TEXT(".Parameters.");

			AddCounts(Table, Parameters + TEXT("Beams"), 0.0, LaserBeams::MaximumBeams);
			AddNumbers(Table, Parameters + TEXT("Pan"), -ScanField / 2.0, ScanField / 2.0);
			AddNumbers(Table, Parameters + TEXT("Tilt"), -ScanField / 2.0, ScanField / 2.0);
			AddNumbers(Table, Parameters + TEXT("Width"), 0.0, ScanField);
			AddNumbers(Table, Parameters + TEXT("Height"), 0.0, ScanField);
			AddWrappedNumbers(Table, Parameters + TEXT("Roll"));
			AddNumbers(Table, Parameters + TEXT("Fill"), 0.0, 1.0);
			AddWrappedNumbers(Table, Parameters + TEXT("Phase"));
			AddNumbers(Table, Parameters + TEXT("Level"), 0.0, 1.0);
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

				ArtistName(TEXT("StartShow.Command.Artist")),
				Digest(TEXT("StartShow.Command.Announcement")),

				Ranged(TEXT("SetFixtures.Command.Fixtures[].Id"), 0.0, FixtureCount - 1.0),
				GroupIndex(TEXT("SetFixtures.Command.Fixtures[].Index")),
				Ranged(TEXT("SetLasers.Command.Lasers[].Index"), 0.0, LaserProjectorCount - 1.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Gap"), 0.0, Backdrop::GapCount - 1.0),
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

				PresetName(TEXT("SetColorPresets.Command.Presets[].Name"), EPresetKind::Color, EPresetUse::Stores),
				PresetName(TEXT("RemoveColorPresets.Command.Names[]"), EPresetKind::Color, EPresetUse::Removes),

				PresetName(TEXT("SetScreens.Command.Uses[].Preset"), EPresetKind::Screen, EPresetUse::Follows),
				LayerName(TEXT("SetScreens.Command.Uses[].Layers[].Name")),
				LayerName(TEXT("SetScreens.Command.Uses[].Overrides[].Name")),
				Wrapped(TEXT("SetScreens.Command.Uses[].PhaseAcross")),
				Ranged(TEXT("SetScreens.Command.Uses[].Crossing.Beats"), 0.0, LongestCrossing),
				PresetName(TEXT("SetScreenPresets.Command.Presets[].Name"), EPresetKind::Screen, EPresetUse::Stores),
				LayerName(TEXT("SetScreenPresets.Command.Presets[].Layers[].Name")),
				PresetName(TEXT("RemoveScreenPresets.Command.Names[]"), EPresetKind::Screen, EPresetUse::Removes),
				PresetName(TEXT("SetScreenDrawings.Command.Drawings[].Name"), EPresetKind::Drawing, EPresetUse::Stores),
				FreeText(TEXT("SetScreenDrawings.Command.Drawings[].Svg"), SvgLimits::Characters),
				PresetName(TEXT("RemoveScreenDrawings.Command.Names[]"), EPresetKind::Drawing, EPresetUse::Removes),
			};

			for (const TCHAR* const Effect : {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets"), TEXT("SmokeColumns"), TEXT("SmokeBed"), TEXT("Confetti")})
			{
				AddEffect(Table, FString::Printf(TEXT("SetShow.Command.Effects.%s"), Effect));
			}

			for (const TCHAR* const Color : {TEXT("SetShow.Command.Palette.Primary"), TEXT("SetShow.Command.Palette.Secondary"), TEXT("SetShow.Command.Cue.Cue.Gel"), TEXT("SetShow.Command.Screens.Primary"), TEXT("SetShow.Command.Screens.Secondary"),
					 TEXT("SetFixtures.Command.Fixtures[].Parameters.Color.Values[]"), TEXT("SetFixtures.Command.Fixtures[].Parameters.Color.Phaser.Steps[].Value"), TEXT("SetLasers.Command.Lasers[].Parameters.Color.Values[]"),
					 TEXT("SetLasers.Command.Lasers[].Parameters.Color.Phaser.Steps[].Value"), TEXT("SetStrobes.Command.Strobes[].Parameters.Color"), TEXT("SetPixelLines.Command.Lines[].Parameters.Color"),
					 TEXT("SetPixelLines.Command.Lines[].Parameters.SecondColor"), TEXT("SetScreens.Command.Uses[].Layers[].Palette[]"), TEXT("SetScreens.Command.Uses[].Overrides[].Palette[]"), TEXT("SetScreenPresets.Command.Presets[].Layers[].Palette[]"),
					 TEXT("SetScreens.Command.Uses[].Layers[].Elements[].Color"), TEXT("SetScreens.Command.Uses[].Overrides[].Elements[].Color"), TEXT("SetScreenPresets.Command.Presets[].Layers[].Elements[].Color")})
			{
				AddChannels(Table, Color);
				Table.Add(PresetName(FString::Printf(TEXT("%s.Preset"), Color), EPresetKind::Color, EPresetUse::Follows));
			}

			AddChannels(Table, TEXT("SetColorPresets.Command.Presets[].Color"));
			AddHead(Table, TEXT("SetFixtures.Command.Fixtures[]"), Personalities::Profile);
			AddBlendingPhaser(Table, TEXT("SetFixtures.Command.Fixtures[].Parameters.Color.Phaser"));
			AddSelection(Table, TEXT("SetFixtures.Command.Fixtures[].Selection"), LargestGroup);
			AddProjector(Table, TEXT("SetLasers.Command.Lasers[]"));
			AddBlendingPhaser(Table, TEXT("SetLasers.Command.Lasers[].Parameters.Color.Phaser"));
			// The gap columns' bank is the largest.
			AddSelection(Table, TEXT("SetLasers.Command.Lasers[].Selection"), Backdrop::ColumnProjectorCount);
			AddSelection(Table, TEXT("SetScreens.Command.Uses[].Selection"), ScreenPanels::Count);
			AddLayerParameters(Table, TEXT("SetScreens.Command.Uses[].Layers[]"));
			AddLayerParameters(Table, TEXT("SetScreens.Command.Uses[].Overrides[]"));
			AddLayerParameters(Table, TEXT("SetScreenPresets.Command.Presets[].Layers[]"));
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

	bool FDigest::IsOne(const FStringView Text)
	{
		/**
		 * Whether a character is one of its digits.
		 */
		const auto IsDigit = [](const TCHAR Character) {
			return (Character >= TEXT('0') && Character <= TEXT('9')) || (Character >= TEXT('a') && Character <= TEXT('f'));
		};

		return Text.Len() == Digits && Algo::AllOf(Text, IsDigit);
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
