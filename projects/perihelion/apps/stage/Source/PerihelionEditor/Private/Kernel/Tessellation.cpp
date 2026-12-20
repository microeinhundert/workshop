#include "Kernel/Tessellation.h"

namespace Perihelion
{
	FTessellation FTessellation::Literal()
	{
		return {.RadialScale = 1.0, .MinimumRadial = 0, .BevelStepScale = 1.0};
	}

	int32 FTessellation::Radial(const int32 OriginalSegments) const
	{
		return FMath::Max(MinimumRadial, FMath::RoundToInt32(OriginalSegments * RadialScale));
	}

	int32 FTessellation::BevelSteps(const int32 OriginalSteps) const
	{
		return FMath::Max(1, FMath::RoundToInt32(OriginalSteps * BevelStepScale));
	}
}
