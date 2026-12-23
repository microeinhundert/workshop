#include "StageSpace.h"

namespace Perihelion::StageSpace
{
	FQuat PlanTurn(const FVector& PlanAxis, const double Degrees)
	{
		return FQuat(PlanAxis, FMath::DegreesToRadians(Degrees));
	}

	FVector Direction(const FVector& PlanDirection)
	{
		return FVector(-PlanDirection.Z, PlanDirection.X, PlanDirection.Y);
	}

	FVector Position(const FVector& PlanMetres)
	{
		return Direction(PlanMetres) * CentimetresPerMetre;
	}

	FVector PlanDirection(const FVector& Direction)
	{
		return FVector(Direction.Y, Direction.Z, -Direction.X);
	}

	FVector PlanPosition(const FVector& Centimetres)
	{
		return PlanDirection(Centimetres) / CentimetresPerMetre;
	}

	FQuat Rotation(const FQuat& PlanRotation)
	{
		// The turn of axes is a reflection (its determinant is -1), so a rotation's axis, a pseudovector, turns with it
		// and flips: (-z, x, y) becomes (z, -x, -y).
		return FQuat(PlanRotation.Z, -PlanRotation.X, -PlanRotation.Y, PlanRotation.W);
	}

	FVector Scale(const FVector& PlanScale)
	{
		return FVector(PlanScale.Z, PlanScale.X, PlanScale.Y);
	}

	FVector Size(const FVector& PlanMetres)
	{
		return Scale(PlanMetres) * CentimetresPerMetre;
	}

	FTransform Transform(const FTransform& PlanTransform)
	{
		return FTransform(Rotation(PlanTransform.GetRotation()), Position(PlanTransform.GetTranslation()), Scale(PlanTransform.GetScale3D()));
	}
}
