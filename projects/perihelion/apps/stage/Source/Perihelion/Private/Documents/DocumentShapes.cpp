#include "Documents/DocumentShapes.h"

#include "PerihelionColorPreset.h"
#include "PerihelionFixture.h"
#include "PerihelionLaser.h"
#include "PerihelionPixelLine.h"
#include "PerihelionScreenDrawing.h"
#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUse.h"
#include "PerihelionStrobe.h"
#include "PerihelionTruss.h"

#include "Backdrop.h"
#include "Score/ScoreLimits.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"
#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenPresets.h"

namespace Perihelion::DocumentShapes
{
	using namespace DocumentShape;

	namespace
	{
		// `packages/score/tests/files/stage-shapes.test.ts` reads the tables below as text and holds them to the
		// Schemas, so they give their numbers as they are. These hold the ones that the stage has a name for to it.
		static_assert(ScoreLimits::LongestScoreSeconds == 900.0);
		static_assert(ScoreLimits::FastestTempo == 300.0);
		static_assert(ScoreLimits::MostBeats == 4500.0);
		static_assert(ScoreLimits::MostActs == 64);
		static_assert(FColorPresets::MostStored == 64);
		static_assert(FScreenPresets::MostStored == 64);
		static_assert(FScreenDrawings::MostStored == 32);
		static_assert(ScreenLimits::MostUses == 39);
		static_assert(FixtureCount == 498);
		static_assert(Backdrop::GapCount == 10);

		/**
		 * A shape of a kind of value.
		 */
		template <typename KindType> FHeld Held(KindType Kind)
		{
			FShape Shape;
			Shape.Held.Emplace<KindType>(MoveTemp(Kind));

			return MakeShared<const FShape>(MoveTemp(Shape));
		}

		/**
		 * A number from one to another.
		 */
		FHeld Number(const double Lowest, const double Highest)
		{
			return Held(FNumber{.Lowest = Lowest, .Highest = Highest});
		}

		/**
		 * A whole number from one to another.
		 */
		FHeld Whole(const double Lowest, const double Highest)
		{
			return Held(FNumber{.Lowest = Lowest, .Highest = Highest, .bIsWhole = true});
		}

		/**
		 * One of a few words.
		 */
		FHeld Words(const std::initializer_list<const TCHAR*> Taken)
		{
			return Held(FWords{.Taken = TArray<const TCHAR*>(Taken)});
		}

		/**
		 * A list with this many of a shape.
		 */
		FHeld List(const FHeld& Element, const int32 Least, const int32 Most)
		{
			return Held(FList{.Element = Element, .Least = Least, .Most = Most});
		}

		/**
		 * An object with these fields.
		 */
		FHeld Object(const std::initializer_list<FField> Fields)
		{
			return Held(FObject{.Fields = TArray<FField>(Fields)});
		}

		/**
		 * An object in one of these forms.
		 */
		FHeld ByKind(const std::initializer_list<FForm> Forms)
		{
			return Held(FForms{.Taken = TArray<FForm>(Forms)});
		}

		/**
		 * What is written as a command takes it.
		 */
		template <typename StructType> FHeld Command(const TCHAR* const Pattern)
		{
			return Held(FCommandPart{.Pattern = Pattern, .Struct = &StructType::StaticStruct});
		}

		/**
		 * That a field may be left out.
		 */
		constexpr EPresence Optional = EPresence::Optional;

		/**
		 * The music of a Track.
		 */
		FHeld MakeMusic()
		{
			const FHeld Anchor = Object({
				{TEXT("Beat"), Number(0, 4500)},
				{TEXT("Seconds"), Number(-12, 900)},
			});

			const FHeld Onset = Object({
				{TEXT("Kind"), Words({TEXT("Kick"), TEXT("Snare"), TEXT("Hat"), TEXT("Other")})},
				{TEXT("Seconds"), Number(0, 900)},
				{TEXT("Strength"), Number(0, 1)},
			});

			const FHeld Grid = Object({
				{TEXT("Anchors"), List(Anchor, 1, 4500)},
				{TEXT("Tempo"), Number(20, 300)},
			});

			return Object({
				{TEXT("Version"), Whole(1, 1)},
				{TEXT("Track"), Held(FWriting{ETextForm::Digest})},
				{TEXT("LengthSeconds"), Number(1, 900)},
				{TEXT("Grid"), Grid},
				{TEXT("Onsets"), List(Onset, 0, 16384)},
				{TEXT("Energy"), List(Number(0, 1), 2, 3601)},
			});
		}

		/**
		 * A Score.
		 */
		FHeld MakeScore()
		{
			const FHeld Switch = Held(FSwitch());
			const FHeld Digest = Held(FWriting{ETextForm::Digest});
			const FHeld Id = Held(FWriting{ETextForm::Id});
			const FHeld Name = Held(FWriting{ETextForm::Name});
			const FHeld Title = Held(FWriting{ETextForm::Words});
			const FHeld Level = Number(0, 1);
			const FHeld Ride = Number(0, 2);
			const FHeld ShowBeat = Number(0, 4500);
			const FHeld ClipBeats = Number(0.0625, 4500);
			const FHeld WholeBeats = Whole(1, 4500);
			const FHeld Crossing = Words({TEXT("Cut"), TEXT("Cross"), TEXT("Dip"), TEXT("Wipe"), TEXT("Iris")});
			const FHeld CrossingBeats = Number(0, 64);
			const FHeld Onset = Words({TEXT("Kick"), TEXT("Snare"), TEXT("Hat"), TEXT("Other")});
			const FHeld Surfaces = Words({TEXT("All"), TEXT("Wall"), TEXT("Wings"), TEXT("Booth"), TEXT("Rails"), TEXT("Battens")});
			const FHeld Bank = Words({TEXT("Low"), TEXT("Wing"), TEXT("Upper"), TEXT("Gaps")});
			const FHeld Group = Words({TEXT("Apron"), TEXT("RearTruss"), TEXT("Rails"), TEXT("Ladders"), TEXT("BackRow"), TEXT("FlownFront"), TEXT("FlownSecond"), TEXT("FlownThird"), TEXT("FlownRear"), TEXT("GapColumns")});

			const FHeld ColourPreset = Command<FPerihelionColorPreset>(TEXT("SetColorPresets.Command.Presets[]"));
			const FHeld ScreenPreset = Command<FPerihelionScreenPreset>(TEXT("SetScreenPresets.Command.Presets[]"));
			const FHeld Drawing = Command<FPerihelionScreenDrawing>(TEXT("SetScreenDrawings.Command.Drawings[]"));
			const FHeld Fixture = Command<FPerihelionFixture>(TEXT("SetFixtures.Command.Fixtures[]"));
			const FHeld Rail = Command<FPerihelionTruss>(TEXT("SetTrusses.Command.Rails[]"));
			const FHeld Flown = Command<FPerihelionTruss>(TEXT("SetTrusses.Command.Flown[]"));
			const FHeld Laser = Command<FPerihelionLaser>(TEXT("SetLasers.Command.Lasers[]"));
			const FHeld Strobe = Command<FPerihelionStrobe>(TEXT("SetStrobes.Command.Strobes[]"));
			const FHeld PixelLine = Command<FPerihelionPixelLine>(TEXT("SetPixelLines.Command.Lines[]"));
			const FHeld Use = Command<FPerihelionScreenUse>(TEXT("SetScreens.Command.Uses[]"));

			const FHeld Colour = Object({
				{TEXT("R"), Level},
				{TEXT("G"), Level},
				{TEXT("B"), Level},
			});

			const FHeld Palette = Object({
				{TEXT("Primary"), Colour},
				{TEXT("Secondary"), Colour},
			});

			const FHeld Drop = Object({
				{TEXT("Beat"), ShowBeat},
				{TEXT("Lift"), Level},
			});

			const FHeld Act = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("Beats"), WholeBeats},
				{TEXT("PhraseBeats"), WholeBeats},
				{TEXT("Drop"), Drop, Optional},
				{TEXT("Energy"), Level},
				{TEXT("bIsCheered"), Switch},
				{TEXT("WallRide"), Ride},
				{TEXT("AudienceRide"), Ride},
				{TEXT("Palette"), Palette},
			});

			const FHeld Pick = Object({
				{TEXT("Every"), Whole(1, 114), Optional},
				{TEXT("Offset"), Whole(0, 113), Optional},
				{TEXT("Order"), Words({TEXT("Heads"), TEXT("Lines"), TEXT("Cells")}), Optional},
			});

			const FHeld PositionEntry = Object({
				{TEXT("Group"), Group},
				{TEXT("Index"), Whole(0, MAX_int32), Optional},
				{TEXT("Position"), Name},
				{TEXT("Selection"), Pick, Optional},
			});

			const FHeld Head = Held(FHeadEntry{.Position = PositionEntry, .Command = Fixture});

			const FHeld Position = Object({
				{TEXT("Name"), Name},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("Entries"), List(Fixture, 1, 498)},
			});

			const FHeld Look = Object({
				{TEXT("Name"), Name},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("Fixtures"), List(Head, 1, 498), Optional},
				{TEXT("Rails"), List(Rail, 1, 32), Optional},
				{TEXT("Flown"), List(Flown, 1, 32), Optional},
				{TEXT("Lasers"), List(Laser, 1, 32), Optional},
				{TEXT("Strobes"), List(Strobe, 1, 32), Optional},
				{TEXT("PixelLines"), List(PixelLine, 1, 32), Optional},
				{TEXT("Screens"), List(Use, 1, 39), Optional},
			});

			const FHeld Reaction = ByKind({
				{TEXT("Strike"), {{TEXT("Onset"), Onset}, {TEXT("RingBeats"), Number(0.0625, 16)}}},
				{TEXT("Step"), {{TEXT("Onset"), Onset}}},
				{TEXT("Energy"), {{TEXT("QuietLevel"), Level}, {TEXT("LoudLevel"), Level}}},
			});

			/**
			 * A Clip of a Lane that gives light, with this kind of entry.
			 */
			const auto LightClip = [&](const FHeld& Entry) {
				return Object({
					{TEXT("Id"), Id},
					{TEXT("bIsChangedByHand"), Switch},
					{TEXT("StartBeat"), ShowBeat},
					{TEXT("LengthBeats"), ClipBeats},
					{TEXT("FadeInBeats"), ShowBeat},
					{TEXT("FadeOutBeats"), ShowBeat},
					{TEXT("FadeRampBeats"), ShowBeat, Optional},
					{TEXT("OffsetBeats"), ShowBeat, Optional},
					{TEXT("Reaction"), Reaction, Optional},
					{TEXT("Entries"), List(Entry, 1, 32)},
				});
			};

			/**
			 * A Clip of a Lane that moves trusses, with this kind of entry.
			 */
			const auto TrussClip = [&](const FHeld& Entry) {
				return Object({
					{TEXT("Id"), Id},
					{TEXT("bIsChangedByHand"), Switch},
					{TEXT("StartBeat"), ShowBeat},
					{TEXT("LengthBeats"), ClipBeats},
					{TEXT("FadeInBeats"), ShowBeat},
					{TEXT("FadeOutBeats"), ShowBeat},
					{TEXT("FadeRampBeats"), ShowBeat, Optional},
					{TEXT("Entries"), List(Entry, 1, 32)},
				});
			};

			const FHeld ScreensClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
				{TEXT("FadeInBeats"), CrossingBeats},
				{TEXT("FadeOutBeats"), ShowBeat},
				{TEXT("FadeRampBeats"), ShowBeat, Optional},
				{TEXT("OffsetBeats"), ShowBeat, Optional},
				{TEXT("Reaction"), Reaction, Optional},
				{TEXT("Crossing"), Crossing},
				{TEXT("Entries"), List(Use, 1, 39)},
			});

			const FHeld LookClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
				{TEXT("FadeInBeats"), CrossingBeats},
				{TEXT("FadeOutBeats"), ShowBeat},
				{TEXT("FadeRampBeats"), ShowBeat, Optional},
				{TEXT("OffsetBeats"), ShowBeat, Optional},
				{TEXT("Reaction"), Reaction, Optional},
				{TEXT("Crossing"), Crossing, Optional},
				{TEXT("Look"), Name},
			});

			const FHeld EffectClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
			});

			const FHeld FlamesClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
				{TEXT("FlameLevel"), Level, Optional},
			});

			const FHeld JetsClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
				{TEXT("JetMask"), Whole(0, 63), Optional},
			});

			const FHeld ConfettiClip = Object({
				{TEXT("Id"), Id},
				{TEXT("bIsChangedByHand"), Switch},
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), ClipBeats},
				{TEXT("ConfettiPieces"), Whole(0, 1000000), Optional},
			});

			const FHeld KeptSpan = Object({
				{TEXT("StartBeat"), ShowBeat},
				{TEXT("LengthBeats"), Number(0.002, 4500)},
			});

			/**
			 * A Score has 4,096 Clips over all its Lanes, which is a rule of its own (`clip-count`).
			 */
			const auto Lane = [&](const TCHAR* const Kind, const FHeld& Clip, const std::initializer_list<FField> Plays = {}) {
				TArray<FField> Fields{
					{TEXT("Id"), Id},
					{TEXT("Clips"), List(Clip, 0, MAX_int32)},
					{TEXT("KeptEmpty"), List(KeptSpan, 0, 1024), Optional},
				};

				Fields.Append(Plays);

				return FForm{.Kind = Kind, .Fields = MoveTemp(Fields)};
			};

			const FHeld AnyLane = ByKind({
				Lane(TEXT("Fixtures"), LightClip(Head), {{TEXT("Group"), Group}}),
				Lane(TEXT("Rails"), TrussClip(Rail)),
				Lane(TEXT("Flown"), TrussClip(Flown)),
				Lane(TEXT("Lasers"), LightClip(Laser), {{TEXT("Bank"), Bank, Optional}, {TEXT("Gap"), Whole(0, 9), Optional}}),
				Lane(TEXT("Strobes"), LightClip(Strobe)),
				Lane(TEXT("PixelLines"), LightClip(PixelLine)),
				Lane(TEXT("Screens"), ScreensClip, {{TEXT("Surfaces"), Surfaces}}),
				Lane(TEXT("Looks"), LookClip),
				Lane(TEXT("Flames"), FlamesClip),
				Lane(TEXT("Sparks"), EffectClip),
				Lane(TEXT("Jets"), JetsClip),
				Lane(TEXT("SmokeBed"), EffectClip),
				Lane(TEXT("SmokeColumns"), EffectClip),
				Lane(TEXT("Confetti"), ConfettiClip),
			});

			const FHeld Song = Object({
				{TEXT("Title"), Title},
				{TEXT("Artist"), Title, Optional},
			});

			const FHeld SomeNames = List(Name, 0, 256);

			const FHeld Changed = Object({
				{TEXT("ColourPresets"), SomeNames, Optional},
				{TEXT("ScreenPresets"), SomeNames, Optional},
				{TEXT("Drawings"), SomeNames, Optional},
			});

			const FHeld Removed = Object({
				{TEXT("ColourPresets"), SomeNames, Optional},
				{TEXT("ScreenPresets"), SomeNames, Optional},
				{TEXT("Drawings"), SomeNames, Optional},
				{TEXT("Positions"), SomeNames, Optional},
				{TEXT("Looks"), SomeNames, Optional},
			});

			const FHeld ByHand = Object({
				{TEXT("Changed"), Changed, Optional},
				{TEXT("Removed"), Removed, Optional},
			});

			// What names something comes after what it may name: `ScoreReader` checks them in this order.
			return Object({
				{TEXT("Version"), Whole(1, 1)},
				{TEXT("Track"), Digest},
				{TEXT("Song"), Song},
				{TEXT("ByHand"), ByHand, Optional},
				{TEXT("Acts"), List(Act, 1, 64)},
				{TEXT("ColourPresets"), List(ColourPreset, 0, 64)},
				{TEXT("Drawings"), List(Drawing, 0, 32)},
				{TEXT("ScreenPresets"), List(ScreenPreset, 0, 64)},
				{TEXT("Positions"), List(Position, 0, 64)},
				{TEXT("Looks"), List(Look, 0, 64)},
				{TEXT("Lanes"), List(AnyLane, 0, 128)},
			});
			// NOLINTNEXTLINE(clang-analyzer-cplusplus.NewDeleteLeaks): the check loses the count of the engine's shared references, which let go of what they hold here.
		}
	}

	const FHeld& Music()
	{
		static const FHeld Shape = MakeMusic();

		return Shape;
	}

	const FHeld& Score()
	{
		static const FHeld Shape = MakeScore();

		return Shape;
	}
}
