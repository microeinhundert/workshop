#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Where the crane's operators have its camera at one moment, in the stage plan.
	 */
	struct FCranePose
	{
		/**
		 * Where the camera stands, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * How far its head is turned off the stage's centre, degrees, positive to the left: behind the arm while it
		 * travels, and by the hand's wander.
		 */
		double Pan = 0.0;

		/**
		 * How far it is tilted off its framing, degrees, positive up: the hand's wander.
		 */
		double Tilt = 0.0;
	};

	/**
	 * How the Crane is flown: an operator's seven moves over the show, set to its phrases, that begin gently, travel,
	 * land a touch past their mark and on one axis, ease back onto it and hold, with the small wander of the hands on a
	 * counterweighted arm (`projects/perihelion/docs/research/key-light-and-camera.md#how-a-crane-is-flown`). A
	 * function of the show's moment alone, which meets itself where the show starts over.
	 */
	namespace CraneMoves
	{
		/**
		 * Where the camera stands and looks at a moment of the show, seconds; any time is taken into its 90 s.
		 */
		FCranePose At(double Seconds);
	}
}
