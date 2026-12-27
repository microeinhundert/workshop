#pragma once

#include "Score.h"
#include "SmoothedMotion.h"

/**
 * The steps the desk cuts the show into, the mechanics' own, counted from the show's start: every way to a moment
 * samples the show at the same ones.
 */
namespace Perihelion::ShowSteps
{
	/**
	 * How many a second of the show holds; its loop holds a whole number.
	 */
	inline constexpr double ASecond = Mechanics::FSmoothedMotion::StepsASecond;

	/**
	 * A moment wrapped into the score's loop, seconds.
	 */
	inline double Wrapped(const double Seconds)
	{
		const double Wrapped = FMath::Fmod(Seconds, Score::LoopSeconds);

		return Wrapped < 0.0 ? Wrapped + Score::LoopSeconds : Wrapped;
	}

	/**
	 * The moment of a step, seconds, past the loop's end for one that lies there.
	 */
	inline double MomentOf(const int32 Step)
	{
		return Step / ASecond;
	}

	/**
	 * The step nearest a moment, seconds.
	 */
	inline int32 Nearest(const double Seconds)
	{
		return FMath::RoundToInt32(Seconds * ASecond);
	}
}
