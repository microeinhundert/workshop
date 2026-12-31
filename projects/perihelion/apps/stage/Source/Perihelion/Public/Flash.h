#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * What a light that flashes shows over a span of its clock: how much of its light the camera catches, and since
	 * when the flash it belongs to runs. A light that burns steadily belongs to none.
	 */
	struct FFlash
	{
		/**
		 * The most of the light's full level a camera's exposure catches within the span, 0 to 1.
		 */
		double Light = 1.0;

		/**
		 * The moment the flash began at, seconds on the light's own clock: a head's is the devices'
		 * clock, a strobe's runs since its look started. None for a steady light.
		 */
		TOptional<double> BeganAt;
	};

	/**
	 * How flashes may follow each other where they fill a large part of the picture (`FFlickerLimit`):
	 * the most in a second and the least time apart are ITU-R BT.1702-3's (November 2023), the most in
	 * five seconds is the stage's own. The Remote Control answers with them.
	 */
	namespace FlashLimits
	{
		/**
		 * The most flashes in any second.
		 */
		inline constexpr int32 MostASecond = 3;

		/**
		 * The most flashes in any five seconds: one on every beat of the score's 128 a minute, for as long as
		 * a show asks for it. The recommendation warns of flashing that goes on for longer than five
		 * seconds even where each second of it holds, and this number does not answer that warning.
		 */
		inline constexpr int32 MostInFiveSeconds = 11;

		/**
		 * The least time from the start of one flash to the start of the next, seconds.
		 */
		inline constexpr double LeastSeconds = 0.334;

		/**
		 * How long a light that flashes at a rate takes from one flash to the next, seconds: three a second stand 334
		 * ms apart and no less, so a light asked for the most the limit allows plays every one of its flashes.
		 */
		inline double PeriodOf(const double Rate)
		{
			return Rate <= MostASecond ? FMath::Max(1.0 / Rate, LeastSeconds) : 1.0 / Rate;
		}
	}
}
