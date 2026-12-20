#include "StageSpace.h"

namespace Perihelion::StageSpace
{
	FVector Direction(const FVector& Original)
	{
		return FVector(-Original.Z, Original.X, Original.Y);
	}

	FVector Position(const FVector& OriginalMetres)
	{
		return Direction(OriginalMetres) * CentimetresPerMetre;
	}
}
