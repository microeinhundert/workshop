#pragma once

#include "PerihelionSelection.h"
#include "Stage/RigPlace.h"
#include "Stage/SelectedPlace.h"

/**
 * The rules of a selection (`FPerihelionSelection`): which of the heads or projectors an entry names they pick, and the
 * place they give each.
 */
namespace Perihelion::Selections
{
	/**
	 * How many of the places named a selection counts: the heads, their lines or the cells of the longest line.
	 */
	int32 CountOf(TConstArrayView<FRigPlace> Named, EPerihelionSelectionOrder Order);

	/**
	 * Those a selection picks of the places named, in their order.
	 */
	TArray<FSelectedPlace> Of(TConstArrayView<FRigPlace> Named, const FPerihelionSelection& Selection);
}
