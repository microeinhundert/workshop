#pragma once

#include "Containers/ArrayView.h"
#include "Containers/Set.h"
#include "Containers/UnrealString.h"
#include "Misc/Optional.h"
#include "Templates/Function.h"

/**
 * The room in what the desk stores under names: its presets and its drawings.
 */
namespace Perihelion::StoreRoom
{
	/**
	 * The place among some names of the first that a store has no room for, storing them in their order; none where
	 * there is room for all. A name it holds takes the room it has, and one given twice takes room once.
	 */
	inline TOptional<int32> FirstWithout(const TConstArrayView<FString> Names, const int32 Taken, const int32 Most, const TFunctionRef<bool(const FString& Name)>& IsHeld)
	{
		// A set of strings compares them without regard to case, as the desk compares names.
		TSet<FString> Added;

		for (int32 Place = 0; Place < Names.Num(); ++Place)
		{
			if (!IsHeld(Names[Place]))
			{
				Added.Add(Names[Place]);
			}

			if (Taken + Added.Num() > Most)
			{
				return Place;
			}
		}

		return {};
	}
}
