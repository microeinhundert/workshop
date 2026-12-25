#pragma once

#include "CoreMinimal.h"

/**
 * The conversion from the stage plan's frame to Unreal's world. The stage plan writes every measurement in metres along
 * its three axes: x across the stage, to the audience's right; y up; z toward the audience (a right-handed frame).
 * Unreal's world is in centimetres, left-handed: the audience looks along +X at the stage, the audience's right is +Y
 * and up is +Z. A design measurement is written in the plan's frame and converted once, here.
 */
namespace Perihelion::StageSpace
{
	/**
	 * Unreal's unit is the centimetre, the stage plan's the metre.
	 */
	inline constexpr double CentimetresPerMetre = 100.0;

	/**
	 * A turn of some degrees about an axis of the stage plan, still in the plan's frame (`Rotation` converts it):
	 * right-handed, so a positive turn about +y takes +z toward +x.
	 */
	PERIHELION_API FQuat PlanTurn(const FVector& PlanAxis, double Degrees);

	/**
	 * A direction in the stage plan's frame, in Unreal's axes as `(-z, x, y)`, keeping its length; the swap flips the
	 * handedness.
	 */
	PERIHELION_API FVector Direction(const FVector& PlanDirection);

	/**
	 * A position in the stage plan's frame, metres, in Unreal's world, centimetres.
	 */
	PERIHELION_API FVector Position(const FVector& PlanMetres);

	/**
	 * A direction in Unreal's axes back in the stage plan's: what `Direction` turned into it.
	 */
	PERIHELION_API FVector PlanDirection(const FVector& Direction);

	/**
	 * A position in Unreal's world, centimetres, back in the stage plan's frame, metres: what `Position` placed there.
	 */
	PERIHELION_API FVector PlanPosition(const FVector& Centimetres);

	/**
	 * A rotation in the stage plan's frame (a quaternion `FQuat(x, y, z, w)` about the plan's axes) in Unreal's axes as
	 * `FQuat(z, -x, -y, w)`: the axis is converted as a direction, and since the axes change handedness, the same turn
	 * runs the other way about it. The converted rotation then turns a converted direction as the plan's turned the
	 * plan's direction.
	 */
	PERIHELION_API FQuat Rotation(const FQuat& PlanRotation);

	/**
	 * A scale along the stage plan's axes, onto Unreal's as `(z, x, y)`: a scale has no direction, so no axis changes
	 * sign.
	 */
	PERIHELION_API FVector Scale(const FVector& PlanScale);

	/**
	 * A size in the stage plan's frame (across, up, toward the audience), metres, as extents along Unreal's axes (X, Y,
	 * Z), centimetres: what a mesh is modelled to in Unreal.
	 */
	PERIHELION_API FVector Size(const FVector& PlanMetres);

	/**
	 * A transform in the stage plan's frame (its translation in metres, its rotation and its scale, applied scale
	 * first, then rotation, then translation) in Unreal's, so that the converted transform places a converted position
	 * where the plan's places the plan's position.
	 */
	PERIHELION_API FTransform Transform(const FTransform& PlanTransform);
}
