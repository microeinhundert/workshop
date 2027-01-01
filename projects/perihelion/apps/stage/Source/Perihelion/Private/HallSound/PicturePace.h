#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How long after one picture the next is done, from the last few that were. It follows a change of the
	 * pace after two pictures, and a single one that was held up, as by a shader that is compiled, not at all.
	 */
	class FPicturePace
	{
	public:
		/**
		 * The longest step that is believed, seconds: one that took longer was held up by something else.
		 */
		static constexpr double LongestSeconds = 0.5;

		/**
		 * Takes the pictures that were found done at a moment of a clock, seconds, one or more. Where
		 * they are several, each counts as having taken an equal share of the time since the last.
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
