#include "Stage/SpreadPlace.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * One pass of a phaser, degrees.
		 */
		constexpr double Pass = 360.0;
	}

	FBetween FSpreadPlace::Among(const int32 Values, const bool bIsStepped) const
	{
		if (bIsStepped)
		{
			const int32 Taken = Place * Values / Of;

			return {.From = Taken, .To = Taken};
		}

		const double Along = Of > 1 ? static_cast<double>(Place) * (Values - 1) / (Of - 1) : 0.0;
		const int32 From = FMath::Min(FMath::FloorToInt32(Along), Values - 1);

		return {.From = From, .To = FMath::Min(From + 1, Values - 1), .Share = Along - From};
	}

	double FSpreadPlace::DelayOver(const TConstArrayView<double> Phases) const
	{
		if (Phases.IsEmpty())
		{
			return 0.0;
		}

		const double First = Phases[0] / Pass;
		const double Across = Phases.Last() / Pass - First;
		const bool bIsWhole = Across != 0.0 && FMath::Frac(Across) == 0.0;
		const int32 Gaps = bIsWhole ? Of : Of - 1;

		return Gaps > 0 ? First + Across * Place / Gaps : First;
	}
}
