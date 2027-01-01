#pragma once

#include "CoreMinimal.h"

#include "Score.h"

/**
 * How much a score may hold, whichever one plays: what a command sets of the show's clock and its effects
 * reaches as far. The one that plays may be shorter; a clock held past its end counts as its last, and
 * an effect held to start there waits for a score that gets so far.
 */
namespace Perihelion::ScoreLimits
{
	/**
	 * The longest a score plays, seconds.
	 */
	inline constexpr double LongestScoreSeconds = 900.0;

	/**
	 * The fastest tempo, beats a minute.
	 */
	inline constexpr double FastestTempo = 300.0;

	/**
	 * The most beats: those of the longest score at the fastest tempo.
	 */
	inline constexpr double MostBeats = LongestScoreSeconds * FastestTempo / 60.0;

	/**
	 * The most acts.
	 */
	inline constexpr int32 MostActs = 64;

	/**
	 * The last act there may be, counted from 0.
	 */
	inline constexpr double LastAct = MostActs - 1;

	/**
	 * The last bar there may be, counted from 0.
	 */
	inline constexpr double LastBar = MostBeats / Score::BeatsPerBar - 1.0;

	/**
	 * The last phrase there may be, counted from 0: one has a beat at least.
	 */
	inline constexpr double LastPhrase = MostBeats - 1.0;
}
