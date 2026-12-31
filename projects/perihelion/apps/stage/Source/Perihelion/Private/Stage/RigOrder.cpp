#include "Stage/RigOrder.h"

#include "Algo/StableSort.h"
#include "Containers/StaticArray.h"

#include "Screens/ScreenPanels.h"

namespace Perihelion::RigOrder
{
	namespace
	{
		/**
		 * One line of a row, as the rig lists it.
		 */
		struct FLine
		{
			/**
			 * How far across the stage its first head stands, metres.
			 */
			double Across = 0.0;

			/**
			 * Its heads or projectors, by their places in the rig's list.
			 */
			TArray<int32> Ids;
		};

		/**
		 * Whether two neighbours of the rig's list stand in one line.
		 */
		bool AreInLine(const FRigFixture& Before, const FRigFixture& Fixture)
		{
			switch (Fixture.Group)
			{
				case EFixtureGroup::Apron:
				case EFixtureGroup::RearTruss:
				case EFixtureGroup::BackRow:
					return true;
				case EFixtureGroup::Ladders:
				case EFixtureGroup::GapColumns:
					return Before.PlanPosition.X == Fixture.PlanPosition.X;
				case EFixtureGroup::Rails:
				case EFixtureGroup::FlownFront:
				case EFixtureGroup::FlownSecond:
				case EFixtureGroup::FlownThird:
				case EFixtureGroup::FlownRear:
					return Before.Carrier == Fixture.Carrier;
				case EFixtureGroup::Count:
					break;
			}

			checkNoEntry();
			return false;
		}

		/**
		 * The lines from the audience's left, each member with its line and cell.
		 */
		TArray<FRigPlace> PlacesOf(TArray<FLine> Lines)
		{
			Algo::StableSortBy(Lines, &FLine::Across);

			TArray<FRigPlace> Places;

			for (int32 Line = 0; Line < Lines.Num(); ++Line)
			{
				for (int32 Cell = 0; Cell < Lines[Line].Ids.Num(); ++Cell)
				{
					Places.Add({.Id = Lines[Line].Ids[Cell], .Line = Line, .Cell = Cell});
				}
			}

			return Places;
		}

		/**
		 * Every group's heads in their order.
		 */
		TStaticArray<TArray<FRigPlace>, FixtureGroupCount> OrderHeads()
		{
			const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
			TStaticArray<TArray<FLine>, FixtureGroupCount> Lines;

			for (int32 Id = 0; Id < Fixtures.Num(); ++Id)
			{
				TArray<FLine>& Row = Lines[static_cast<int32>(Fixtures[Id].Group)];

				if (Row.IsEmpty() || !AreInLine(Fixtures[Id - 1], Fixtures[Id]))
				{
					Row.Add({.Across = Fixtures[Id].PlanPosition.X});
				}

				Row.Last().Ids.Add(Id);
			}

			TStaticArray<TArray<FRigPlace>, FixtureGroupCount> Ordered;

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				Ordered[Group] = PlacesOf(MoveTemp(Lines[Group]));
			}

			return Ordered;
		}

		/**
		 * Every bank's projectors in their order.
		 */
		TStaticArray<TArray<FRigPlace>, LaserBankCount> OrderProjectors()
		{
			TStaticArray<TArray<FLine>, LaserBankCount> Lines;

			for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
			{
				TArray<FLine>& Bank = Lines[static_cast<int32>(Projector.Bank)];
				const bool bIsLineNew = Bank.IsEmpty() || (Projector.Gap && RigLayout::LaserProjectors()[Bank.Last().Ids.Last()].Gap != Projector.Gap);

				if (bIsLineNew)
				{
					Bank.Add({.Across = Projector.Housing.X});
				}

				Bank.Last().Ids.Add(Projector.Index);
			}

			TStaticArray<TArray<FRigPlace>, LaserBankCount> Ordered;

			for (int32 Bank = 0; Bank < LaserBankCount; ++Bank)
			{
				Ordered[Bank] = PlacesOf(MoveTemp(Lines[Bank]));
			}

			return Ordered;
		}

		/**
		 * How many groups of panels there are, all of them together among them.
		 */
		constexpr int32 SurfacesCount = static_cast<int32>(EPerihelionScreenSurfaces::Battens) + 1;

		/**
		 * A group's panels in their order.
		 */
		TArray<FRigPlace> OrderPanels(const EPerihelionScreenSurfaces Surfaces)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TArray<FRigPlace> Ordered;

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				if (Surfaces == EPerihelionScreenSurfaces::All || Panels[Panel].Group == Surfaces)
				{
					Ordered.Add({.Id = Panel, .Cell = Panels[Panel].Bank});
				}
			}

			Algo::StableSortBy(Ordered, [Panels](const FRigPlace& Place) {
				return Panels[Place.Id].Across;
			});

			for (int32 Place = 1; Place < Ordered.Num(); ++Place)
			{
				const FRigPlace& Before = Ordered[Place - 1];
				Ordered[Place].Line = Before.Line + (Panels[Before.Id].Across == Panels[Ordered[Place].Id].Across ? 0 : 1);
			}

			return Ordered;
		}
	}

	TConstArrayView<FRigPlace> HeadsOf(const EFixtureGroup Group)
	{
		static const TStaticArray<TArray<FRigPlace>, FixtureGroupCount> Heads = OrderHeads();

		return Heads[static_cast<int32>(Group)];
	}

	TConstArrayView<FRigPlace> ProjectorsOf(const ELaserBank Bank)
	{
		static const TStaticArray<TArray<FRigPlace>, LaserBankCount> Projectors = OrderProjectors();

		return Projectors[static_cast<int32>(Bank)];
	}

	TConstArrayView<FRigPlace> PanelsOf(const EPerihelionScreenSurfaces Surfaces)
	{
		static const TStaticArray<TArray<FRigPlace>, SurfacesCount> Panels = [] {
			TStaticArray<TArray<FRigPlace>, SurfacesCount> Ordered;

			for (int32 Group = 0; Group < SurfacesCount; ++Group)
			{
				Ordered[Group] = OrderPanels(static_cast<EPerihelionScreenSurfaces>(Group));
			}

			return Ordered;
		}();

		return Panels[static_cast<int32>(Surfaces)];
	}
}
