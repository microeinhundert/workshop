#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How long after one picture the next is done, from the last few that were. It follows a change of
	 * the pace after two pictures, and a single hold-up, as by a shader that is compiled, not at all.
	 */
	class FPicturePace
	{
	public:
		/**
		 * The longest step that is believed, seconds. The light goes ahead by several of them, so a
		 * longer one, which something else held up, would have the show skip what it then waits for.
		 */
		static constexpr double LongestSeconds = 0.25;

		/**
		 * Takes the pictures that were found done at a moment of a clock, seconds, one or more. Several
		 * are one step, of each one's equal share of the time since the last, for one thing held them up.
		 */
		void Take(double At, int32 Pictures);

		/**
		 * The pace, seconds: the middle one of the last three steps. 0 until there are as many.
		 */
		double Seconds() const;

	private:
		/**
		 * How many steps the pace is taken from.
		 */
		static constexpr int32 Steps = 3;

		/**
		 * How long the last ones were, seconds, the oldest first.
		 */
		TArray<double, TInlineAllocator<Steps + 1>> Last;

		/**
		 * When the last picture was done, seconds; none before the first.
		 */
		TOptional<double> LastAt;
	};
}
