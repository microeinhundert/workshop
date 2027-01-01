#pragma once

#include "ScreenUse.h"

namespace Perihelion
{
	/**
	 * A use that a source of playback shows by itself, with all that its picture follows from.
	 */
	struct FPlayedUse
	{
		/**
		 * The use, in the colours of its moment.
		 */
		FScreenUse Use;

		/**
		 * The beat its cycles count to, on a clock of its own.
		 */
		double Beat = 0.0;

		/**
		 * The share of its light it shows, over black.
		 */
		double Level = 1.0;

		/**
		 * Whether two are the same, field for field, and so look the same.
		 */
		bool operator==(const FPlayedUse& Other) const = default;
	};
}
