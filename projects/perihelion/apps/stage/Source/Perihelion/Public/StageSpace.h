#pragma once

#include "CoreMinimal.h"

/**
 * The space of the original three.js scene (metres, Y up, right-handed, the audience toward +Z) carried into Unreal's (centimetres, Z up, left-handed): the audience looks along +X at the stage,
 * stage right of the audience is +Y and up is +Z. Code keeps every position, direction, rotation and size in the original's values and passes it through here, so each one can be compared with
 * the source.
 */
namespace Perihelion::StageSpace
{
	/** Unreal's unit is the centimetre, the original's the metre. */
	inline constexpr double CentimetresPerMetre = 100.0;

	/** Carries a direction of the original into Unreal's axes as `(-z, x, y)`, keeping its length; the swap flips the handedness. */
	PERIHELION_API FVector Direction(const FVector& Original);

	/** Carries a position of the original, in metres, into Unreal's world, in centimetres. */
	PERIHELION_API FVector Position(const FVector& OriginalMetres);

	/**
	 * Carries a rotation of the original (a three.js quaternion, read as `FQuat(x, y, z, w)`) into Unreal's axes as `FQuat(z, -x, -y, w)`: the axis is carried as a direction, and since the
	 * axes change handedness, the same turn runs the other way about it. A turn of the original then turns the carried direction as it turned the original one.
	 */
	PERIHELION_API FQuat Rotation(const FQuat& Original);

	/** Carries a scale along the original's axes onto Unreal's as `(z, x, y)`: a size has no direction, so no axis changes sign. */
	PERIHELION_API FVector Scale(const FVector& Original);

	/**
	 * Carries a transform of the original (its translation in metres, its rotation and its scale, applied in three.js's order: scale, then rotation, then translation) into Unreal's, so that the
	 * carried transform places a carried position where the original's places the original position.
	 */
	PERIHELION_API FTransform Transform(const FTransform& Original);
}
