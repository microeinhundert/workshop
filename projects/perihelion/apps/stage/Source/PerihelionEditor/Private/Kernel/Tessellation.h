#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How much finer than the original the Generator builds a curved part, which the original had to keep coarse for a browser: a segment count of the original's becomes `Radial`, a bevel's
	 * steps `BevelSteps`. `Literal()` keeps the original's counts, which the Specs compare against three.js.
	 */
	struct FTessellation
	{
		/** The factor on the original's segments around a round part. */
		double RadialScale = 4.0;

		/** The fewest segments around a round part, whatever the original had. */
		int32 MinimumRadial = 12;

		/** The factor on the original's steps of a bevel. */
		double BevelStepScale = 2.0;

		/** The original's own counts, unchanged. */
		static FTessellation Literal();

		/** The segments around a round part the original builds with the given segments. */
		int32 Radial(int32 OriginalSegments) const;

		/** The steps of a bevel the original builds with the given steps. */
		int32 BevelSteps(int32 OriginalSteps) const;
	};
}
