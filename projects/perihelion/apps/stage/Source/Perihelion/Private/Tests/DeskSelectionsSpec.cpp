#include "Misc/AutomationTest.h"

#include "Algo/Count.h"

#include "FixtureColor.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "Stage/RigOrder.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a selection and a spread of values make of the rig's own rows: the back row, whose 29 heads are odd, and the gap
 * columns' lasers. Each expects what a hand would write per head, worked out from the head's place alone.
 */
BEGIN_DEFINE_SPEC(FDeskSelectionsSpec, "Perihelion.DeskSelections", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The first head of the back row.
 */
static constexpr int32 FirstOfRow = 195;

/**
 * How many heads it has.
 */
static constexpr int32 RowHeads = Perihelion::FixtureGroupSizes[4];

/**
 * A moment of the second act, seconds.
 */
static constexpr double Moment = 16.25;

/**
 * An entry for the back row.
 */
static FPerihelionFixture BackRow()
{
	FPerihelionFixture Entry;
	Entry.Group = EPerihelionFixtureGroup::BackRow;

	return Entry;
}

/**
 * What a desk that stands at the moment asks for once an entry has been set.
 */
static Perihelion::FShowFrame With(const FPerihelionFixture& Entry)
{
	Perihelion::FDesk Desk;
	Desk.SetTransport({.Seconds = Moment, .bIsPlaying = false});
	Desk.SetFixtures({{Entry}});

	return Desk.Targets();
}

/**
 * The place of a gap column's projector among its bank's: how many stand further to the audience's left, or beneath it
 * in its own column.
 */
static int32 PlaceOf(const Perihelion::FLaserProjector& Projector)
{
	using namespace Perihelion;

	return static_cast<int32>(Algo::CountIf(RigLayout::LaserProjectors(), [&Projector](const FLaserProjector& Other) {
		return Other.Bank == Projector.Bank && (Other.Housing.X < Projector.Housing.X - 0.01 || (FMath::Abs(Other.Housing.X - Projector.Housing.X) <= 0.01 && Other.Housing.Y < Projector.Housing.Y - 0.01));
	}));
}

/**
 * Tests that a head's flags are what makes a colour.
 */
void TestFlags(const FString& What, const Perihelion::FFixtureState& Head, const FLinearColor& Color)
{
	const Perihelion::FixtureColor::FFilters Flags = Perihelion::FixtureColor::FiltersFor(Color, Perihelion::Personalities::Profile);
	TestEqual(What + TEXT(", cyan"), Head.Cyan, Flags.Cyan, 1e-6);
	TestEqual(What + TEXT(", magenta"), Head.Magenta, Flags.Magenta, 1e-6);
	TestEqual(What + TEXT(", yellow"), Head.Yellow, Flags.Yellow, 1e-6);
}

END_DEFINE_SPEC(FDeskSelectionsSpec)

void FDeskSelectionsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("a selection"), [this]() {
		It(TEXT("spreads its values over every third head from the second, two at a time, and leaves the others to playback"), [this]() {
			FPerihelionFixture Entry = BackRow();
			Entry.Selection.Every = 3;
			Entry.Selection.Offset = 1;
			Entry.Selection.Blocks = 2;
			Entry.Parameters.Dimmer.Values = {0.2, 1.0};
			const FShowFrame Frame = With(Entry);
			const FShowFrame Playback = Score::FrameAt(Moment);

			// The heads 1, 4 … 28 are ten, in five blocks.
			for (int32 Head = 0; Head < RowHeads; ++Head)
			{
				const bool bIsPicked = Head % 3 == 1;
				const int32 Block = Head / 3 / 2;
				const double Expected = bIsPicked ? 0.2 + 0.2 * Block : Playback.Fixtures[FirstOfRow + Head].Dimmer;
				TestEqual(FString::Printf(TEXT("Head %d of the row"), Head), Frame.Fixtures[FirstOfRow + Head].Dimmer, Expected, 1e-9);
			}
		});

		It(TEXT("runs an odd row's wings to the one head in its middle, which alone has the last value"), [this]() {
			FPerihelionFixture Entry = BackRow();
			Entry.Selection.Wings = 2;
			Entry.Selection.bIsPanMirrored = true;
			Entry.Parameters.Dimmer.Values = {0.0, 1.0};
			Entry.Parameters.Pan.Values = {60.0, 4.0};
			const FShowFrame Frame = With(Entry);

			for (int32 Head = 0; Head < RowHeads; ++Head)
			{
				const int32 FromEnd = FMath::Min(Head, RowHeads - 1 - Head);
				const bool bIsMirrored = Head > RowHeads / 2;
				const FFixtureState& Shown = Frame.Fixtures[FirstOfRow + Head];
				TestEqual(FString::Printf(TEXT("Dimmer of head %d"), Head), Shown.Dimmer, FromEnd / 14.0, 1e-9);
				TestEqual(FString::Printf(TEXT("Pan of head %d"), Head), Shown.Pan, (60.0 - 4.0 * FromEnd) * (bIsMirrored ? -1.0 : 1.0), 1e-9);
			}
		});

		It(TEXT("counts a bank of lasers from the audience's left, and up a column, and spreads values over it as over heads"), [this]() {
			FDesk Desk;
			Desk.SetTransport({.Seconds = Moment, .bIsPlaying = false});
			FPerihelionLaser Entry;
			Entry.Bank = EPerihelionLaserBank::Gaps;
			Entry.Selection.Wings = 2;
			Entry.Selection.bIsPanMirrored = true;
			Entry.Parameters.Pan.Values = {-18.0, 0.0};
			Entry.Parameters.Level.Values = {0.1, 1.0};
			Entry.Parameters.Beams.Values = {3, 8};
			Desk.SetLasers({{Entry}});
			const FShowFrame Frame = Desk.Targets();

			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				if (Projector.Bank != ELaserBank::Gaps)
				{
					continue;
				}

				const int32 Place = PlaceOf(Projector);
				const int32 FromEnd = FMath::Min(Place, 19 - Place);
				const FLaserState& Shown = Frame.Lasers[Projector.Index];
				TestEqual(FString::Printf(TEXT("Level of projector %d"), Projector.Index), Shown.Level, 0.1 + 0.1 * FromEnd, 1e-9);
				TestEqual(FString::Printf(TEXT("Pan of projector %d"), Projector.Index), Shown.Pan, (2.0 * FromEnd - 18.0) * (Place > 9 ? -1.0 : 1.0), 1e-9);
				TestEqual(FString::Printf(TEXT("Beams of projector %d"), Projector.Index), Shown.Beams, FromEnd < 5 ? 3 : 8);
			}
		});
	});

	Describe(TEXT("a spread"), [this]() {
		It(TEXT("mixes two colours by the light of each, half of both in the middle"), [this]() {
			FPerihelionFixture Entry = BackRow();
			Entry.Parameters.Color.Values = {FPerihelionColor::Hard(FLinearColor::Red), FPerihelionColor::Hard(FLinearColor::Blue)};
			const FShowFrame Frame = With(Entry);

			TestFlags(TEXT("The first head"), Frame.Fixtures[FirstOfRow], FLinearColor::Red);
			TestFlags(TEXT("The eighth"), Frame.Fixtures[FirstOfRow + 7], FLinearColor(0.75f, 0.0f, 0.25f));
			TestFlags(TEXT("The middle one"), Frame.Fixtures[FirstOfRow + 14], FLinearColor(0.5f, 0.0f, 0.5f));
			TestFlags(TEXT("The last"), Frame.Fixtures[FirstOfRow + 28], FLinearColor::Blue);
		});

		It(TEXT("holds a preset's name among its colours, which its places follow by their shares"), [this]() {
			FPerihelionColorPreset House;
			House.Name = TEXT("House");
			House.Color.Take(FLinearColor::Green);
			FDesk Desk;
			Desk.SetTransport({.Seconds = Moment, .bIsPlaying = false});
			Desk.SetColorPresets({{House}});
			FPerihelionFixture Entry = BackRow();
			Entry.Parameters.Color.Values = {FPerihelionColor::Following(TEXT("House")), FPerihelionColor::Hard(FLinearColor::Blue)};
			Desk.SetFixtures({{Entry}});

			TestFlags(TEXT("The middle head"), Desk.Targets().Fixtures[FirstOfRow + 14], FLinearColor(0.0f, 0.5f, 0.5f));

			House.Color.Take(FLinearColor::Red);
			Desk.SetColorPresets({{House}});

			TestFlags(TEXT("The first head in the new colour"), Desk.Targets().Fixtures[FirstOfRow], FLinearColor::Red);
			TestFlags(TEXT("The middle one half in it"), Desk.Targets().Fixtures[FirstOfRow + 14], FLinearColor(0.5f, 0.0f, 0.5f));
			TestFlags(TEXT("The last as it was"), Desk.Targets().Fixtures[FirstOfRow + 28], FLinearColor::Blue);
		});

		It(TEXT("steps whole numbers from one to the next, and gives none between"), [this]() {
			FPerihelionFixture Entry = BackRow();
			Entry.Parameters.RotatingGobo.Values = {1, 5};
			const FShowFrame Frame = With(Entry);

			for (int32 Head = 0; Head < RowHeads; ++Head)
			{
				TestEqual(FString::Printf(TEXT("Gobo of head %d"), Head), Frame.Fixtures[FirstOfRow + Head].RotatingGobo, Head < 15 ? 1 : 5);
			}
		});
	});
}

#endif
