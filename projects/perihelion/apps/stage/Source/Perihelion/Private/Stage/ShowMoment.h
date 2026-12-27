#pragma once

#include "Score/Opening.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	/**
	 * A moment of what the desk plays: of the show, or of the opening before it. The opening has a clock of its own and
	 * the show stands at its start until it is over, so no moment of the show is negative and the show's loop never
	 * leads into the opening.
	 */
	struct FShowMoment
	{
		/**
		 * The show's moment, seconds, from 0 up to the score's 90; 0 all through the opening.
		 */
		double Seconds = 0.0;

		/**
		 * How long ago the opening began, seconds, while it plays and for as long as it rings on in the show it led
		 * into (`Opening::RingSeconds`); none in a show that did not come out of it.
		 */
		TOptional<double> OpeningSeconds = {};

		/**
		 * Whether the opening plays.
		 */
		bool IsOpening() const
		{
			return OpeningSeconds.IsSet() && *OpeningSeconds < Opening::LengthSeconds;
		}

		/**
		 * The moment on the clock it is counted by, seconds: the opening's where that is set, and the show's otherwise.
		 */
		double Position() const
		{
			return OpeningSeconds.Get(Seconds);
		}

		/**
		 * Another moment of the same run, by its place on that clock, seconds. Nothing comes before the opening's
		 * start, and out of it the show plays on; without one, the show's loop goes round.
		 */
		FShowMoment At(const double Position) const
		{
			if (!OpeningSeconds.IsSet())
			{
				return {.Seconds = ShowSteps::Wrapped(Position)};
			}

			const double Run = FMath::Max(Position, 0.0);
			const double InShow = FMath::Max(Run - Opening::LengthSeconds, 0.0);

			if (InShow >= Opening::RingSeconds)
			{
				return {.Seconds = ShowSteps::Wrapped(InShow)};
			}

			return {.Seconds = InShow, .OpeningSeconds = Run};
		}
	};
}
