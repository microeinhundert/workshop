#include "StageHaze.h"

#include "HAL/IConsoleManager.h"

namespace Perihelion::StageHaze
{
	namespace
	{
		/**
		 * How much haze hangs in the hall: one switch for all that reads the air, so a thinner air is seen and measured
		 * whole.
		 */
		TAutoConsoleVariable<float> Amount(
			TEXT("Perihelion.Air.Haze"), 1.0f, TEXT("How much haze hangs in the hall, in the fog, the heads' shafts and the lasers alike, as a share of the design's: 0 clears the air and keeps the volumetric fog pass, 2 doubles every density."));
	}

	double Share()
	{
		return FMath::Max(static_cast<double>(Amount.GetValueOnGameThread()), 0.0);
	}
}
