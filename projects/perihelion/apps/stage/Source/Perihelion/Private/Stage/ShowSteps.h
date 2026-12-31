#pragma once

#include "CoreMinimal.h"

#include "SmoothedMotion.h"

/**
 * The steps the desk cuts the show into, the mechanics' own, counted from
 * the show's start: every way to a moment samples the show at the same ones.
 */
namespace Perihelion::ShowSteps
{
	/**
	 * How far beside a moment a sum or a difference of others may come out and still mean it, seconds.
	 */
	inline constexpr double RoundingSeconds = 1e-9;

	/**
	 * How many a second of the show holds; a score's length holds a whole number.
	 */
	inline constexpr double ASecond = Mechanics::FSmoothedMotion::StepsASecond;

	/**
	 * The moment of a step, seconds, past the score's end for one that lies there.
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

	/**
	 * The first step from a moment on, seconds: the one before it where the moment is past that by a rounding alone.
	 */
	inline int32 From(const double Seconds)
	{
		constexpr double Rounding = 1e-6;

		return FMath::CeilToInt32(Seconds * ASecond - Rounding);
	}

	/**
	 * A time taken into a length of whole steps, seconds: past its end it begins again, and before its start
	 * it ends. A time on a step comes out on one, so that a cue there starts in every round.
	 */
	inline double Wrapped(const double Seconds, const double Length)
	{
		if (Seconds >= 0.0 && Seconds < Length)
		{
			return Seconds;
		}

		// Taking whole rounds off leaves a moment on a step a rounding beside it, so it goes back onto that.
		const double Rest = FMath::Fmod(Seconds, Length);
		const double Within = Rest < 0.0 ? Rest + Length : Rest;
		const double OnStep = MomentOf(Nearest(Within));
		const double Moment = FMath::Abs(Within - OnStep) <= RoundingSeconds ? OnStep : Within;

		return Moment < Length ? Moment : 0.0;
	}
}
