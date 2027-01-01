#pragma once

#include "Misc/Optional.h"

#include "Clips/ScreenLanes.h"

/**
 * Whether the stage has time to draw what some Lanes show on a panel at once (`ScreenLimits::MostPictures`).
 */
namespace Perihelion::ScreenLanesBudget
{
	/**
	 * A panel that Clips together ask too much of.
	 */
	struct FExcess
	{
		/**
		 * The beat they do so from.
		 */
		double Beat = 0.0;

		/**
		 * How many pictures a texel of it draws there.
		 */
		int32 Cost = 0;

		/**
		 * The pictures that show on it, the lowest first: two or more.
		 */
		TArray<FShownPicture> Pictures;
	};

	/**
	 * The first beat at which the pictures that show on one panel draw more than the stage has time for; none where
	 * they never do. A picture counts as long as anything of it shows, so both do while one comes in over another.
	 */
	TOptional<FExcess> ExcessIn(const FScreenLanes& Lanes);
}
