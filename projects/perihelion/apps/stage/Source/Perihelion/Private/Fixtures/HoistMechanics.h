#pragma once

#include "CoreMinimal.h"

#include "Mechanics.h"
#include "RigLayout.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * Where everything on hoists really hangs: the rails and the flown battens, each on two hoists at its ends, and the
	 * wing baffles, which one line lowers together. Each hoist takes its end to the height the desk asks for no faster
	 * than it lifts (`Personalities::Hoist`). The score asks for nothing a hoist cannot follow, so its trusses hang
	 * where it has them; what the programmer sends elsewhere, or lets go of, travels there. It runs in whole steps of
	 * the desk, so what it gives does not depend on the frame rate.
	 */
	class FHoistMechanics
	{
	public:
		/**
		 * The hoists: two for each rail, then two for each flown batten, house left first, and the baffles' one.
		 */
		static constexpr int32 LineCount = 2 * MovingCarrierCount + 1;

		/**
		 * The height each hoist's end is asked for, metres; the baffles' is how much of them is lowered.
		 */
		using FHeights = TStaticArray<double, LineCount>;

		/**
		 * The heights a frame of the show asks for.
		 */
		static FHeights HeightsOf(const FShowFrame& Frame);

		/**
		 * Hangs every end where it is asked for, as fast as it was asked to move there since the step before: where a
		 * jump lands. A show that stands asks for the same heights twice.
		 */
		void Settle(const FHeights& Before, const FHeights& Asked, double StepSeconds);

		/**
		 * Runs every hoist to the end of a step of the desk and sets it off after
		 * the heights asked for there; whether any still moves or is on its way.
		 */
		bool Run(const FHeights& Asked, double StepSeconds);

		/**
		 * Writes where everything hangs into a frame, a part of a step after the last one.
		 */
		void Show(FShowFrame& Frame, double Seconds) const;

	private:
		/**
		 * One hoist's end.
		 */
		struct FLine
		{
			/**
			 * The height it hung at at the last step, metres, and the speed it moves at until the next.
			 */
			Mechanics::FMotion Motion;

			/**
			 * The height it was asked for at the last step.
			 */
			double Asked = 0.0;
		};

		/**
		 * The hoists, in the order of `FHeights`.
		 */
		TStaticArray<FLine, LineCount> Lines;
	};
}
