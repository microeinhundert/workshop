#pragma once

#include "Misc/TVariant.h"

#include "PerihelionNumberPhaser.h"
#include "Stage/CommandRanges.h"
#include "Stage/NumberCommand.h"
#include "Stage/PhaserClock.h"
#include "Stage/RunningPhaser.h"

namespace Perihelion
{
	/**
	 * What the programmer holds of a channel of numbers on one head: nothing, a value or a phaser, and a swing on top.
	 */
	class FHeldNumber
	{
	public:
		/**
		 * Which way a mirrored place takes what it is given.
		 */
		struct FTurns
		{
			/**
			 * What the values and a phaser's steps are multiplied by.
			 */
			double Values = 1.0;

			/**
			 * What a swing's steps are multiplied by.
			 */
			double Swing = 1.0;
		};

		/**
		 * Holds what a command sets at a place of its spread. A value or a phaser takes
		 * the place of a swing held before it; a swing alone rides on what is held.
		 */
		void Hold(const FNumberCommand& Command, const FSpreadPlace& Place, const FTurns& Turns);

		/**
		 * Whether anything is held.
		 */
		bool IsHeld() const;

		/**
		 * Whether it moves with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * Whether it stands at one value, which nothing moves.
		 */
		bool StandsAt(double Value) const;

		/**
		 * What the channel shows at a moment of its phasers, over what it shows without
		 * this. A swing's sum is kept within a range; none leaves it as it is.
		 */
		double Over(double Shown, const FPhaserClock& Clock, const TOptional<CommandRanges::FRange>& Range) const;

	private:
		/**
		 * A phaser of numbers on this head.
		 */
		using FRunning = TRunningPhaser<FPerihelionNumberPhaser>;

		/**
		 * What a phaser gives at a moment.
		 */
		static double At(const FRunning& Running, const FPhaserClock& Clock);

		/**
		 * The value or the phaser; empty where the channel shows what it would without the programmer.
		 */
		TVariant<FEmptyVariantState, double, FRunning> Base;

		/**
		 * The swing, without a phaser where there is none.
		 */
		FRunning Swing;
	};
}
