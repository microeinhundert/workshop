#pragma once

#include "CoreMinimal.h"

/**
 * The opening's crossing: the whole sun, and the Earth that comes from the left and covers it. Places lie in the
 * stage's front elevation from the sun's middle, in the unit of the shots that run across the hall (`ShotUnit`).
 */
namespace Perihelion::Opening
{
	/**
	 * Where the sun stands from the LED wall's middle, in that unit.
	 */
	inline const FVector2D SunPlace(0.1, 0.0);

	/**
	 * Its radius.
	 */
	inline constexpr double SunRadius = 0.7;

	/**
	 * The Earth, a black disc.
	 */
	struct FEarth
	{
		/**
		 * Its middle, from the sun's.
		 */
		FVector2D Centre = FVector2D::ZeroVector;

		/**
		 * Its radius.
		 */
		double Radius = 0.0;
	};

	/**
	 * The Earth at a beat of the crossing (`projects/perihelion/docs/design-sheet/opening.md`): it comes from beyond
	 * the left wings, so near that it hides them all, and draws away as it covers the sun.
	 */
	FEarth EarthAt(double Beat);

	/**
	 * How much of the sun's breadth still shows beside the Earth at a beat, 0 to 1: the light the hall has of it.
	 */
	double SunShownAt(double Beat);
}
