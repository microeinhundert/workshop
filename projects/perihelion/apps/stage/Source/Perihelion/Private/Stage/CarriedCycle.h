#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How far ahead of the show's clock a cycle runs, cycles, so that it carries on at a beat of the show from where
	 * another is that ran so far ahead: each of so many beats, 0 for one that stands still. Two as long run alike, and
	 * what one shows stays a function of the show's beat alone.
	 */
	inline double CarriedCycle(const double BeforeAhead, const double BeforeBeats, const double Beats, const double Beat)
	{
		/**
		 * How many cycles have run at the beat.
		 */
		const auto RunOf = [Beat](const double Length) {
			return Length > 0.0 ? Beat / Length : 0.0;
		};

		return BeforeBeats == Beats ? BeforeAhead : BeforeAhead + RunOf(BeforeBeats) - RunOf(Beats);
	}
}
