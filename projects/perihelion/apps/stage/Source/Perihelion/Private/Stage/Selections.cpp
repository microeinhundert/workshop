#include "Stage/Selections.h"

namespace Perihelion::Selections
{
	namespace
	{
		/**
		 * The number a selection counts one of the places named by, from 0.
		 */
		int32 NumberOf(const TConstArrayView<FRigPlace> Named, const int32 Index, const EPerihelionSelectionOrder Order)
		{
			switch (Order)
			{
				case EPerihelionSelectionOrder::Heads:
					return Index;
				case EPerihelionSelectionOrder::Lines:
					return Named[Index].Line - Named[0].Line;
				case EPerihelionSelectionOrder::Cells:
					return Named[Index].Cell;
			}

			checkNoEntry();
			return 0;
		}

		/**
		 * The place the wings give one of the places before them.
		 */
		FSpreadPlace InWings(const int32 Place, const int32 Of, const int32 Wings)
		{
			const int32 Length = FMath::DivideAndRoundUp(Of, Wings);
			const int32 Wing = Place / Length;
			const int32 Along = Place % Length;

			if (Wing % 2 == 0)
			{
				return {.Place = Along, .Of = Length};
			}

			// A last wing that is not full ends where the first begins, so the outer ends match and the middle is the
			// one place that has no other.
			const int32 Filled = FMath::Min(Of - Wing * Length, Length);

			return {.Place = Filled - 1 - Along, .Of = Length, .bIsMirrored = true};
		}
	}

	int32 CountOf(const TConstArrayView<FRigPlace> Named, const EPerihelionSelectionOrder Order)
	{
		int32 Count = 0;

		for (int32 Index = 0; Index < Named.Num(); ++Index)
		{
			Count = FMath::Max(Count, NumberOf(Named, Index, Order) + 1);
		}

		return Count;
	}

	TArray<FSelectedPlace> Of(const TConstArrayView<FRigPlace> Named, const FPerihelionSelection& Selection)
	{
		const int32 Left = CountOf(Named, Selection.Order) - Selection.Offset;
		const int32 Picked = FMath::DivideAndRoundUp(Left, Selection.Every);
		const int32 Blocks = FMath::DivideAndRoundUp(Picked, Selection.Blocks);
		TArray<FSelectedPlace> Selected;

		for (int32 Index = 0; Index < Named.Num(); ++Index)
		{
			const int32 Number = NumberOf(Named, Index, Selection.Order) - Selection.Offset;

			if (Number < 0 || Number % Selection.Every != 0)
			{
				continue;
			}

			FSpreadPlace Place = InWings(Number / Selection.Every / Selection.Blocks, Blocks, Selection.Wings);

			if (Selection.Groups > 0)
			{
				Place.Place %= Selection.Groups;
				Place.Of = FMath::Min(Place.Of, Selection.Groups);
			}

			Selected.Add({.Id = Named[Index].Id, .Place = Place});
		}

		return Selected;
	}
}
