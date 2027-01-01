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
	 * than it lifts (`Personalities::Hoist`). The built-in Score asks for nothing a hoist cannot follow, so its
	 * trusses hang where it has them; what a Clip of a loaded one or the programmer sends elsewhere, or lets go of,
	 * travels there. It runs in whole steps of the desk, so what it gives does not depend on the frame rate.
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
		 * How long the longest way a command can send a hoist on takes it, seconds.
		 */
		static double LongestWaySeconds();

		/**
		 * Everything as low as it can hang, and everything as high. Where both of them come to hang
		 * alike, run through the same heights, so does whatever hung between them.
		 */
		static TStaticArray<FHoistMechanics, 2> Extremes();

		/**
		 * Hangs every end where it is asked for, as fast as it was asked to move there since the step before: where a
		 * jump lands that none is on its way at. A show that stands asks for the same heights twice.
		 */
		void Settle(const FHeights& Before, const FHeights& Asked, double StepSeconds);

		/**
		 * Hangs the ends that others, run up to the same step, are still on their way with where those hang.
		 */
		void TakeTravelling(const FHoistMechanics& RunUp);

		/**
		 * Whether everything hangs and moves as others have it, to a thousandth of a millimetre.
		 */
		bool HangsLike(const FHoistMechanics& Others) const;

		/**
		 * Runs every hoist to the end of a step of the desk and sets it off after
		 * the heights asked for there; whether any still moves or is on its way.
		 */
		bool Run(const FHeights& Asked, double StepSeconds);

		/**
		 * Runs every hoist through many steps of the desk, whose heights come last step first. No
		 * hoist hangs on another, so they run side by side, and end as `Run` after `Run` leaves them.
		 */
		void RunThrough(TConstArrayView<FHeights> AskedFromLast, double StepSeconds);

		/**
		 * Where everything hangs a part of a step after the last one, metres.
		 */
		FHeights HeightsAt(double Seconds) const;

		/**
		 * Writes where everything hangs into a frame, a part of a step after the last one.
		 */
		void Show(FShowFrame& Frame, double Seconds) const;

		/**
		 * Writes into a frame where the ends hang that are still on their way to what it
		 * asks of them. Those that follow what they are asked stay as the frame has them.
		 */
		static void ShowTravelling(const FHeights& Hung, FShowFrame& Frame);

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
