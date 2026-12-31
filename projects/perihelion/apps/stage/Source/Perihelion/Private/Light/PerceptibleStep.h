#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The share by which an intensity must change before the rig
	 * sets it again: a hundredth, below the step the eye sees.
	 */
	inline constexpr double PerceptibleStep = 0.01;

	/**
	 * Whether an intensity differs from another past the step the eye sees, or one of them is dark and the other not.
	 */
	inline bool IsPerceptiblyOther(const double Now, const double Before)
	{
		return FMath::Abs(Now - Before) > PerceptibleStep * FMath::Max(Now, Before) || (Now == 0.0) != (Before == 0.0);
	}
}
