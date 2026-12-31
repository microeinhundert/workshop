#pragma once

#include "Stage/ColorPresets.h"
#include "Stage/PhaserClock.h"

namespace Perihelion
{
	/**
	 * What programmed values are read at: the colours their names stand for, and where their phasers stand.
	 */
	struct FDeskMoment
	{
		/**
		 * The colour presets.
		 */
		const FColorPresets& Presets;

		/**
		 * The palette, whose two colours are presets of their own.
		 */
		const FShowPalette& Palette;

		/**
		 * What the phasers stand by.
		 */
		FPhaserClock Clock;
	};
}
