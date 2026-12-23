#pragma once

#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"

/**
 * Which people the camera sees close enough to draw in full: the people within a few metres of the lens and inside its
 * view, or right beside it, nearest first. They become skeletal actors of the same body, in the same pose, and their
 * instances are hidden; everyone else stays an instance.
 */
namespace Perihelion::CrowdLens
{
	/**
	 * The most people drawn in full at once.
	 */
	inline constexpr int32 MaximumPeople = 24;

	/**
	 * How far from the lens a person is drawn in full, metres, to the nearest point of their body.
	 */
	inline constexpr double Reach = 4.0;

	/**
	 * How far outside the view a person is already drawn in full, degrees, so a moving camera meets them as actors
	 * before they enter its frame.
	 */
	inline constexpr double ViewMargin = 12.0;

	/**
	 * How near someone stands beside the lens for a raised arm of theirs to reach into any view, metres: they are drawn
	 * in full as far outside the view as `BesideAngle`.
	 */
	inline constexpr double BesideReach = 1.7;

	/**
	 * How far off the way the lens looks someone still stands beside it and not behind it, degrees.
	 */
	inline constexpr double BesideAngle = 105.0;

	/**
	 * A camera in the stage plan's frame.
	 */
	struct FLens
	{
		/**
		 * Where the lens is, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * Which way it looks, a unit direction.
		 */
		FVector Forward = FVector(0.0, 0.0, -1.0);

		/**
		 * Half its wider field of view, the horizontal one, degrees.
		 */
		double HalfFieldOfView = 45.0;
	};

	/**
	 * The people of a crowd the lens sees within `Reach`, nearest first, at most as many as `Selected` holds; their
	 * indices are written into `Selected` and their number returned.
	 */
	int32 Select(const FLens& Lens, TConstArrayView<CrowdLayout::FPerson> People, TArrayView<int32> Selected);
}
