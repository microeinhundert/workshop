#pragma once

#include "CoreMinimal.h"

/**
 * How much a show to several tracks may hold. What each of them and the score over it may is `ScoreLimits`.
 */
namespace Perihelion::ShowLimits
{
	/**
	 * The longest a show plays, seconds, the pauses between its tracks included.
	 */
	inline constexpr double LongestShowSeconds = 5400.0;

	/**
	 * The most tracks.
	 */
	inline constexpr int32 MostTracks = 100;
}
