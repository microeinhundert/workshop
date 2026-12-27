#include "Misc/AutomationTest.h"

#include "RigLayout.h"
#include "Screens/ScreenPanels.h"
#include "Stage/RigOrder.h"
#include "Stage/Selections.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A row of so many heads in one line.
	 */
	TArray<Perihelion::FRigPlace> RowOf(const int32 Count)
	{
		TArray<Perihelion::FRigPlace> Row;

		for (int32 Id = 0; Id < Count; ++Id)
		{
			Row.Add({.Id = Id, .Cell = Id});
		}

		return Row;
	}

	/**
	 * The place a selection gives each head of a row, `-` for one it passes over, and how many places there are.
	 */
	FString PlacesOn(const TConstArrayView<Perihelion::FRigPlace> Row, const FPerihelionSelection& Selection)
	{
		TArray<FString> Places;
		int32 Of = 0;

		for (const Perihelion::FRigPlace& Head : Row)
		{
			Places.Add(TEXT("-"));
		}

		for (const Perihelion::FSelectedPlace& Pick : Perihelion::Selections::Of(Row, Selection))
		{
			const int32 At = Row.IndexOfByPredicate([&Pick](const Perihelion::FRigPlace& Head) {
				return Head.Id == Pick.Id;
			});
			Places[At] = FString::FromInt(Pick.Place.Place);
			Of = Pick.Place.Of;
		}

		return FString::Printf(TEXT("%s of %d"), *FString::Join(Places, TEXT(" ")), Of);
	}
}

/**
 * The places a selection's rules give, and the order they count the rig in.
 */
BEGIN_DEFINE_SPEC(FSelectionsSpec, "Perihelion.Selections", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)
END_DEFINE_SPEC(FSelectionsSpec)

void FSelectionsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("the rules on a row of ten"), [this]() {
		/**
		 * A set of rules and the places they give the ten heads.
		 */
		struct FCase
		{
			/**
			 * What the rules are.
			 */
			const TCHAR* Name = TEXT("");

			/**
			 * The rules.
			 */
			FPerihelionSelection Selection;

			/**
			 * The places.
			 */
			const TCHAR* Places = TEXT("");
		};

		/**
		 * The rules by their numbers.
		 */
		const auto Rules = [](const int32 Every, const int32 Offset, const int32 Blocks, const int32 Wings, const int32 Groups) {
			FPerihelionSelection Selection;
			Selection.Every = Every;
			Selection.Offset = Offset;
			Selection.Blocks = Blocks;
			Selection.Wings = Wings;
			Selection.Groups = Groups;

			return Selection;
		};
		const TArray<FCase> Cases = {
			{TEXT("no rule"), Rules(1, 0, 1, 1, 0), TEXT("0 1 2 3 4 5 6 7 8 9 of 10")},
			{TEXT("every second"), Rules(2, 0, 1, 1, 0), TEXT("0 - 1 - 2 - 3 - 4 - of 5")},
			{TEXT("every second from the second"), Rules(2, 1, 1, 1, 0), TEXT("- 0 - 1 - 2 - 3 - 4 of 5")},
			{TEXT("every third"), Rules(3, 0, 1, 1, 0), TEXT("0 - - 1 - - 2 - - 3 of 4")},
			{TEXT("from the last"), Rules(1, 9, 1, 1, 0), TEXT("- - - - - - - - - 0 of 1")},
			{TEXT("blocks of three"), Rules(1, 0, 3, 1, 0), TEXT("0 0 0 1 1 1 2 2 2 3 of 4")},
			{TEXT("two wings"), Rules(1, 0, 1, 2, 0), TEXT("0 1 2 3 4 4 3 2 1 0 of 5")},
			{TEXT("three wings"), Rules(1, 0, 1, 3, 0), TEXT("0 1 2 3 3 2 1 0 0 1 of 4")},
			{TEXT("groups of two places"), Rules(1, 0, 1, 1, 2), TEXT("0 1 0 1 0 1 0 1 0 1 of 2")},
			{TEXT("blocks in wings"), Rules(1, 0, 2, 2, 0), TEXT("0 0 1 1 2 2 1 1 0 0 of 3")},
			{TEXT("groups in wings"), Rules(1, 0, 1, 2, 3), TEXT("0 1 2 0 1 1 0 2 1 0 of 3")},
			{TEXT("all of them"), Rules(2, 0, 2, 2, 2), TEXT("0 - 0 - 1 - 1 - 0 - of 2")},
			{TEXT("more groups than places"), Rules(1, 0, 5, 1, 7), TEXT("0 0 0 0 0 1 1 1 1 1 of 2")},
		};

		for (const FCase& Case : Cases)
		{
			It(FString::Printf(TEXT("give each head its place: %s"), Case.Name), [this, Case]() {
				TestEqual(TEXT("Places"), PlacesOn(RowOf(10), Case.Selection), FString(Case.Places));
			});
		}

		It(TEXT("give the middle head of an odd row under wings a place no other has"), [this, Rules]() {
			TestEqual(TEXT("Places"), PlacesOn(RowOf(11), Rules(1, 0, 1, 2, 0)), FString(TEXT("0 1 2 3 4 5 4 3 2 1 0 of 6")));
		});

		It(TEXT("give one head the first place, whatever they are"), [this, Rules]() {
			TestEqual(TEXT("Places"), PlacesOn(RowOf(1), Rules(3, 0, 4, 2, 5)), FString(TEXT("0 of 1")));
		});

		It(TEXT("tell the wings that run backwards"), [this, Rules]() {
			TArray<bool> Mirrored;

			for (const FSelectedPlace& Pick : Selections::Of(RowOf(5), Rules(1, 0, 1, 2, 0)))
			{
				Mirrored.Add(Pick.Place.bIsMirrored);
			}

			TestEqual(TEXT("Mirrored"), Mirrored, TArray<bool>{false, false, false, true, true});
		});
	});

	Describe(TEXT("the order"), [this]() {
		It(TEXT("holds every head of a group and every projector of a bank once"), [this]() {
			TSet<int32> Heads;
			TSet<int32> Projectors;

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				TestEqual(FString::Printf(TEXT("Heads of group %d"), Group), RigOrder::HeadsOf(static_cast<EFixtureGroup>(Group)).Num(), FixtureGroupSizes[Group]);

				for (const FRigPlace& Head : RigOrder::HeadsOf(static_cast<EFixtureGroup>(Group)))
				{
					TestTrue(TEXT("Of the group"), RigLayout::Fixtures()[Head.Id].Group == static_cast<EFixtureGroup>(Group));
					Heads.Add(Head.Id);
				}
			}

			for (int32 Bank = 0; Bank < LaserBankCount; ++Bank)
			{
				for (const FRigPlace& Projector : RigOrder::ProjectorsOf(static_cast<ELaserBank>(Bank)))
				{
					Projectors.Add(Projector.Id);
				}
			}

			TestEqual(TEXT("Heads"), Heads.Num(), FixtureCount);
			TestEqual(TEXT("Projectors"), Projectors.Num(), LaserProjectorCount);
		});

		It(TEXT("runs through every line from the audience's left, and up a standing one"), [this]() {
			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				const TConstArrayView<FRigPlace> Row = RigOrder::HeadsOf(static_cast<EFixtureGroup>(Group));

				for (int32 Place = 1; Place < Row.Num(); ++Place)
				{
					const FVector& Before = RigLayout::Fixtures()[Row[Place - 1].Id].PlanPosition;
					const FVector& Here = RigLayout::Fixtures()[Row[Place].Id].PlanPosition;
					const bool bIsAfter = Here.X > Before.X || (Here.X == Before.X && Here.Y > Before.Y);
					TestTrue(FString::Printf(TEXT("Head %d of group %d stands after the one before it"), Place, Group), bIsAfter);
				}
			}
		});

		It(TEXT("has a line for each rail, batten, ladder and gap column"), [this]() {
			const TPair<EFixtureGroup, int32> Lines[] = {{EFixtureGroup::Apron, 1}, {EFixtureGroup::RearTruss, 1}, {EFixtureGroup::Rails, 7}, {EFixtureGroup::Ladders, 2}, {EFixtureGroup::BackRow, 1}, {EFixtureGroup::FlownFront, 6},
				{EFixtureGroup::FlownSecond, 4}, {EFixtureGroup::GapColumns, Backdrop::GapCount}};

			for (const TPair<EFixtureGroup, int32>& Group : Lines)
			{
				TestEqual(FString::Printf(TEXT("Lines of group %d"), static_cast<int32>(Group.Key)), Selections::CountOf(RigOrder::HeadsOf(Group.Key), EPerihelionSelectionOrder::Lines), Group.Value);
			}

			TestEqual(TEXT("Cells of a rail"), Selections::CountOf(RigOrder::HeadsOf(EFixtureGroup::Rails), EPerihelionSelectionOrder::Cells), 7);
			TestEqual(TEXT("Lines of the gap lasers"), Selections::CountOf(RigOrder::ProjectorsOf(ELaserBank::Gaps), EPerihelionSelectionOrder::Lines), Backdrop::GapCount);
			TestEqual(TEXT("Cells of the low pair"), Selections::CountOf(RigOrder::ProjectorsOf(ELaserBank::Low), EPerihelionSelectionOrder::Cells), 2);
		});

		It(TEXT("holds every LED panel once, each in its own group, from the audience's left"), [this]() {
			const TPair<EPerihelionScreenSurfaces, int32> Groups[] = {{EPerihelionScreenSurfaces::Wall, 1}, {EPerihelionScreenSurfaces::Wings, 2 * Backdrop::WingsPerSide}, {EPerihelionScreenSurfaces::Booth, 1}, {EPerihelionScreenSurfaces::Rails, RailCount},
				{EPerihelionScreenSurfaces::Battens, FlownBattenCount}, {EPerihelionScreenSurfaces::All, ScreenPanels::Count}};

			for (const TPair<EPerihelionScreenSurfaces, int32>& Group : Groups)
			{
				const TConstArrayView<FRigPlace> Row = RigOrder::PanelsOf(Group.Key);
				const FString Name = FString::Printf(TEXT("Group %d"), static_cast<int32>(Group.Key));
				TSet<int32> Panels;

				for (int32 Place = 0; Place < Row.Num(); ++Place)
				{
					const FScreenPanel& Panel = ScreenPanels::All()[Row[Place].Id];
					Panels.Add(Row[Place].Id);
					TestTrue(Name + TEXT("'s panel is of the group"), Group.Key == EPerihelionScreenSurfaces::All || Panel.Group == Group.Key);

					if (Place > 0)
					{
						const FScreenPanel& Before = ScreenPanels::All()[Row[Place - 1].Id];
						TestTrue(Name + TEXT(" runs from the left"), Before.Across <= Panel.Across);
						TestEqual(Name + TEXT(" has one line for one place across"), Row[Place].Line - Row[Place - 1].Line, Before.Across == Panel.Across ? 0 : 1);
					}
				}

				TestEqual(Name + TEXT("'s panels"), Row.Num(), Group.Value);
				TestEqual(Name + TEXT("'s panels, each once"), Panels.Num(), Group.Value);
			}
		});

		It(TEXT("counts lines or cells in place of heads, which then share a place"), [this]() {
			const TConstArrayView<FRigPlace> Ladders = RigOrder::HeadsOf(EFixtureGroup::Ladders);
			FPerihelionSelection Selection;
			Selection.Order = EPerihelionSelectionOrder::Lines;
			Selection.Every = 2;

			TestEqual(TEXT("Every second ladder"), PlacesOn(Ladders, Selection), FString(TEXT("0 0 0 0 0 0 0 0 0 0 0 0 0 - - - - - - - - - - - - - of 1")));

			Selection.Order = EPerihelionSelectionOrder::Cells;

			TestEqual(TEXT("Every second head up both"), PlacesOn(Ladders, Selection), FString(TEXT("0 - 1 - 2 - 3 - 4 - 5 - 6 0 - 1 - 2 - 3 - 4 - 5 - 6 of 7")));
		});
	});
}

#endif
