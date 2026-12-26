#pragma once

#include "Stage/ColorPresets.h"

namespace Perihelion
{
	/**
	 * What the programmer's values are read at: the colours their names stand for, and the show's beat.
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
		 * The show's beat.
		 */
		double Beat = 0.0;
	};
}
