#pragma once

#include "Misc/TVariant.h"

#include "PerihelionCounts.h"
#include "Stage/PhaserClock.h"
#include "Stage/RunningPhaser.h"
#include "Stage/SelectedPlace.h"

namespace Perihelion
{
	/**
	 * What the programmer holds of a channel of whole numbers on one head: nothing, a value or a phaser.
	 */
	class FHeldCount
	{
	public:
		/**
		 * Holds what a command sets at a place of its spread; the phaser is the command's, for its heads to share.
		 */
		void Hold(const FPerihelionCounts& Command, const TSharedPtr<const FPerihelionCountPhaser>& Phaser, const FSpreadPlace& Place);

		/**
		 * Whether anything is held.
		 */
		bool IsHeld() const;

		/**
		 * Whether it changes with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * What the channel shows at a moment of its phaser, over what it shows without this.
		 */
		int32 Over(int32 Shown, const FPhaserClock& Clock) const;

	private:
		/**
		 * A phaser of whole numbers on this head.
		 */
		using FRunning = TRunningPhaser<FPerihelionCountPhaser>;

		/**
		 * The value or the phaser; empty where the channel shows what it would without the programmer.
		 */
		TVariant<FEmptyVariantState, int32, FRunning> Base;
	};
}
