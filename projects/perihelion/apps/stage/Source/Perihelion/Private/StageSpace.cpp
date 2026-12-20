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

	FQuat Rotation(const FQuat& Original)
	{
		// The turn of axes is a reflection (its determinant is -1), so a rotation's axis, a pseudovector, turns with it and flips: (-z, x, y) becomes (z, -x, -y).
		return FQuat(Original.Z, -Original.X, -Original.Y, Original.W);
	}

	FVector Scale(const FVector& Original)
	{
		return FVector(Original.Z, Original.X, Original.Y);
	}

	FTransform Transform(const FTransform& Original)
	{
		return FTransform(Rotation(Original.GetRotation()), Position(Original.GetTranslation()), Scale(Original.GetScale3D()));
	}
}
