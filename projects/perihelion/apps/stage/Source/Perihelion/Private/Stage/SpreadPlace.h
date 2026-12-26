#pragma once

#include "CoreMinimal.h"

#include "Stage/Between.h"

namespace Perihelion
{
	/**
	 * Where a head stands in a spread of values: its place among as many as the selection has.
	 */
	struct FSpreadPlace
	{
		/**
		 * Its place, from 0.
		 */
		int32 Place = 0;

		/**
		 * How many places there are, at least 1.
		 */
		int32 Of = 1;

		/**
		 * Whether it is in a wing that runs backwards.
		 */
		bool bIsMirrored = false;

		/**
		 * Which of a list of values it takes, at least one: stepped, the places are shared out among them in their
		 * order; otherwise the first place takes the first, the last the last, and those between blend.
		 */
		FBetween Among(int32 Values, bool bIsStepped) const;

		/**
		 * How far it runs behind the clock under a phaser's phases (`FPerihelionPhaser::Phases`), passes.
		 */
		double DelayOver(TConstArrayView<double> Phases) const;
	};
}
