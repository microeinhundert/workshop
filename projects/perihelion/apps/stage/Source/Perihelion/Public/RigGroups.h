#pragma once

#include "CoreMinimal.h"

/**
 * How the rig is divided for the score, which programs each part of it together: its heads into groups and its laser
 * projectors into banks. What stands where is the lighting plot's (`RigLayout.h`).
 */
namespace Perihelion
{
	/**
	 * A group of heads that the score programs together.
	 */
	enum class EFixtureGroup : uint8
	{
		/**
		 * 55 heads standing along the stage lip, 1.2 m apart, between the pyro units.
		 */
		Apron,

		/**
		 * 65 heads hung under the truss over the back of the stage, 1.2 m apart.
		 */
		RearTruss,

		/**
		 * Seven heads under each of the seven rails, 1.29 m apart.
		 */
		Rails,

		/**
		 * Thirteen heads on each of the two ladders at the stage's sides, 1.067 m apart, hung under their shelves.
		 */
		Ladders,

		/**
		 * 29 heads standing on the floor behind the riser, 1.16 m apart.
		 */
		BackRow,

		/**
		 * Eight heads under each flown batten of the front bank, 1.09 m apart.
		 */
		FlownFront,

		/**
		 * The second bank's.
		 */
		FlownSecond,

		/**
		 * The third bank's.
		 */
		FlownThird,

		/**
		 * The rear bank's.
		 */
		FlownRear,

		/**
		 * The heads of the gap columns (`FGapColumn`), hung at the
		 * ladders' pitch up the masts in the backdrop's ten gaps.
		 */
		GapColumns,

		/**
		 * How many there are.
		 */
		Count,
	};

	/**
	 * A bank of laser projectors that the score programs together.
	 */
	enum class ELaserBank : uint8
	{
		/**
		 * The low pair on stands beside the riser.
		 */
		Low,

		/**
		 * The pair cantilevered from the ladders' masts.
		 */
		Wing,

		/**
		 * The pair hung under the front hang bar, high over the stage's front.
		 */
		Upper,

		/**
		 * Two in each gap column, a third and two thirds of the way up it.
		 */
		Gaps,

		/**
		 * How many there are.
		 */
		Count,
	};
}
