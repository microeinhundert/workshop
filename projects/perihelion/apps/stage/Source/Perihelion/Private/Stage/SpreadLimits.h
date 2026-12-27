#pragma once

#include "CoreMinimal.h"

/**
 * How many entries the lists of a channel take.
 */
namespace Perihelion::SpreadLimits
{
	/**
	 * The most values of a spread.
	 */
	inline constexpr int32 MostValues = 32;

	/**
	 * The fewest steps of a phaser: with one it would stand still.
	 */
	inline constexpr int32 FewestSteps = 2;

	/**
	 * The most steps of a phaser.
	 */
	inline constexpr int32 MostSteps = 16;

	/**
	 * The most phases of a phaser: the first place's and the last's.
	 */
	inline constexpr int32 MostPhases = 2;
}
