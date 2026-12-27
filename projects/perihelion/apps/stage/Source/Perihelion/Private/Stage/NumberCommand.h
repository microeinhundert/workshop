#pragma once

#include "PerihelionNumbers.h"
#include "Stage/SpreadPlace.h"

namespace Perihelion
{
	/**
	 * What an entry sets a channel of numbers to, ready to be held by each head it picked.
	 */
	struct FNumberCommand
	{
		/**
		 * Reads what a command sets, whose phasers the heads then share.
		 */
		explicit FNumberCommand(const FPerihelionNumbers& Asked);

		/**
		 * Whether it sets anything.
		 */
		bool IsSet() const;

		/**
		 * The values, none where it gives none.
		 */
		TArray<double> Values;

		/**
		 * Whether each place takes one of them as it is.
		 */
		bool bIsStepped = false;

		/**
		 * The phaser, none where it gives none.
		 */
		TSharedPtr<const FPerihelionNumberPhaser> Phaser;

		/**
		 * The swing, none where it gives none.
		 */
		TSharedPtr<const FPerihelionNumberPhaser> Swing;
	};
}
