#pragma once

#if WITH_DEV_AUTOMATION_TESTS

#include "Containers/ArrayView.h"

namespace Perihelion
{
	/**
	 * The most of some moments, in the order of time, that lie within a time, seconds. Two that are
	 * so far apart to a tenth of a millisecond, as the limit on flicker reads them, are not both within it.
	 */
	inline int32 MostWithin(const TConstArrayView<double> Moments, const double Seconds)
	{
		constexpr double SameMoment = 1e-4;
		int32 Most = 0;

		for (int32 Last = 0, First = 0; Last < Moments.Num(); ++Last)
		{
			while (Moments[Last] - Moments[First] >= Seconds - SameMoment)
			{
				++First;
			}

			Most = FMath::Max(Most, Last - First + 1);
		}

		return Most;
	}
}

#endif
