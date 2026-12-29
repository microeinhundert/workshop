#pragma once

#include "CoreMinimal.h"

/**
 * What the opening's sound is built by: the moments of the opening its bed follows, for the Generator that computes it.
 */
namespace Perihelion::OpeningSound
{
	/**
	 * The moments of the opening its bed of sound follows, seconds since the opening began.
	 */
	struct FMarks
	{
		/**
		 * How long a beat lasts.
		 */
		double Beat = 0.0;

		/**
		 * The fall toward the star begins: until then the heart beats, and the bed is barely there.
		 */
		double Fall = 0.0;

		/**
		 * The star stands large: the bed has risen, and holds from here.
		 */
		double Disc = 0.0;

		/**
		 * The announcement's greeting starts: the bed leaves the voice its room from here.
		 */
		double Greeting = 0.0;

		/**
		 * The longest announcement has ended: the bed rises to its end from here.
		 */
		double Spoken = 0.0;

		/**
		 * Everything goes dark, and silent.
		 */
		double Black = 0.0;

		/**
		 * The hit, which is the show's first beat and the opening's end.
		 */
		double Hit = 0.0;

		/**
		 * How long the hit rings on in the show.
		 */
		double Ring = 0.0;
	};

	/**
	 * How long a welcome of an announcement may last, seconds: the room the bed leaves it, and with
	 * `WelcomeToleranceSeconds` the length the stage speaks a welcome up to. The Launcher measures each welcome it made
	 * and serves none longer than this (its `LONGEST_WELCOME`, which a test of the Launcher holds to this figure), so the
	 * stage's own bound is for whatever else serves an announcement.
	 */
	inline constexpr double LongestWelcomeSeconds = 5.0;

	/**
	 * How much longer than that a welcome may be and still be spoken, seconds: the bed takes a beat, nearly half a
	 * second, to come back after the longest welcome's end, so a welcome this much over is still spoken into the room
	 * the bed leaves.
	 */
	inline constexpr double WelcomeToleranceSeconds = 0.25;

	/**
	 * The opening's moments.
	 */
	PERIHELION_API FMarks Marks();
}
