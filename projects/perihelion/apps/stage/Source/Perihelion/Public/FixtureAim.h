#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"

/**
 * The geometry of a moving head's pan and tilt: where a head points for its channels, and the channels that point it
 * along a direction. A head's base frame is the stage plan's turned about the plan's z axis by its carrier's tilt, and
 * by a further half turn when it hangs; pan turns the yoke about the base's axis (its y), tilt turns the head away from
 * that axis.
 */
namespace Perihelion::FixtureAim
{
	/**
	 * The furthest from 0 a cue's home pan lies, degrees: every pan within half a turn of it is within the head's
	 * travel, 270° either way.
	 */
	inline constexpr double FurthestPanHome = 90.0;

	/**
	 * A head's pan and tilt, degrees, as `FFixtureState` holds them.
	 */
	struct FPanTilt
	{
		/**
		 * The pan, -270 to 270.
		 */
		double Pan = 0.0;

		/**
		 * The tilt, 0 to 180.
		 */
		double Tilt = 0.0;
	};

	/**
	 * The base's rotation in the stage plan for a mounting on a carrier tilted by the given degrees.
	 */
	PERIHELION_API FQuat BaseRotation(EMounting Mounting, double CarrierTilt);

	/**
	 * The beam's direction in the stage plan, of unit length, for a head's pan and tilt.
	 */
	PERIHELION_API FVector Direction(EMounting Mounting, double CarrierTilt, const FPanTilt& PanTilt);

	/**
	 * The pan and tilt that point a head along a direction of the stage plan. A direction has two pans a turn apart
	 * within the travel, and the one taken is that within half a turn of `PanHome` (-90 to 90): a cue's aim and its
	 * home alone set the pan, never where the head was, so a show plays, jumps and repeats alike. With the home at 0
	 * the pan is -180 to 180, and an aim that swings across the far side of the base sends the head round a whole turn;
	 * a cue whose aims cross there names a home to the side they cross on. The pan is the home where the direction runs
	 * along the base's axis, which every pan reaches.
	 */
	PERIHELION_API FPanTilt PanTiltFor(EMounting Mounting, double CarrierTilt, const FVector& Direction, double PanHome = 0.0);

	/**
	 * The yoke's rotation in the stage plan: the base's, then the pan about the base's axis.
	 */
	PERIHELION_API FQuat YokeRotation(EMounting Mounting, double CarrierTilt, double Pan);

	/**
	 * The head's rotation in the stage plan: the yoke's, then the tilt, which carries the base's axis (+y) onto the
	 * beam's direction.
	 */
	PERIHELION_API FQuat HeadRotation(EMounting Mounting, double CarrierTilt, const FPanTilt& PanTilt);
}
