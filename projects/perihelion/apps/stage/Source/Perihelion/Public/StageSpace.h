#pragma once

#include "CoreMinimal.h"

/**
 * The space of the original three.js scene (metres, Y up, right-handed, the audience toward +Z) carried into Unreal's (centimetres, Z up, left-handed): the audience looks along +X at the stage,
 * stage right of the audience is +Y and up is +Z. Code keeps every position and direction in the original's values and passes it through here, so each one can be compared with the source.
 */
namespace Perihelion::StageSpace
{
	/** Unreal's unit is the centimetre, the original's the metre. */
	inline constexpr double CentimetresPerMetre = 100.0;

	/** Carries a direction of the original into Unreal's axes as `(-z, x, y)`, keeping its length; the swap flips the handedness. */
	PERIHELION_API FVector Direction(const FVector& Original);

	/** Carries a position of the original, in metres, into Unreal's world, in centimetres. */
	PERIHELION_API FVector Position(const FVector& OriginalMetres);
}
