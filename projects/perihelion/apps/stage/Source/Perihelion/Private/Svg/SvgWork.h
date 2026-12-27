#pragma once

#include <atomic>

#include "Svg/SvgLimits.h"

namespace Perihelion
{
	/**
	 * What one drawing takes to be made, counted while it is made, so that no text keeps the stage busy for longer than
	 * the limit however it was thought up. Each step of a loop that a text can make long is a round, about as long as
	 * it takes to hold one edge against another: a few nanoseconds.
	 */
	class FSvgWork
	{
	public:
		/**
		 * The work of a drawing that may take so many rounds, and that somebody else may give up while it is made.
		 */
		explicit FSvgWork(const std::atomic<bool>* const bInIsGivenUp = nullptr, const int64 InMost = SvgLimits::Work) : bIsGivenUp(bInIsGivenUp), Most(InMost)
		{
		}

		/**
		 * Counts some rounds. False where the drawing is not to be made any further.
		 */
		bool Take(const int64 More)
		{
			Rounds += More;

			return !IsSpent();
		}

		/**
		 * Whether the drawing has taken more than it may, or nobody waits for it any more.
		 */
		bool IsSpent() const
		{
			return Rounds > Most || (bIsGivenUp != nullptr && bIsGivenUp->load(std::memory_order_relaxed));
		}

		/**
		 * How many rounds it has taken.
		 */
		int64 Count() const
		{
			return Rounds;
		}

	private:
		/**
		 * Whether it is given up, null where nobody can.
		 */
		const std::atomic<bool>* bIsGivenUp;

		/**
		 * The most rounds it may take.
		 */
		int64 Most;

		/**
		 * Those it has taken.
		 */
		int64 Rounds = 0;
	};
}
