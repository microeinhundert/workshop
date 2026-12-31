#pragma once

#include "CoreMinimal.h"

/**
 * The score's fade shapes.
 */
namespace Perihelion::Envelope
{
	/**
	 * A quintic fade from 0 at `Start` to 1 at `End`, flat in its
	 * first and second derivative at both ends: the score's soft fade.
	 */
	inline double SoftFade(const double X, const double Start, const double End)
	{
		const double Unit = FMath::Clamp((X - Start) / (End - Start), 0.0, 1.0);

		return Unit * Unit * Unit * (Unit * (Unit * 6.0 - 15.0) + 10.0);
	}

	/**
	 * A cubic fade from 0 at `Start` to 1 at `End`.
	 */
	inline double Fade(const double X, const double Start, const double End)
	{
		return FMath::SmoothStep(Start, End, X);
	}

	/**
	 * A move from 0 at `Start` to 1 at `End` at an even speed, which it rises to smoothly over `Rise` and falls from
	 * over `Fall`: a counterweighted arm's, which a hand starts sooner than its weight comes to rest.
	 */
	inline double EvenMove(const double X, const double Start, const double End, const double Rise, const double Fall)
	{
		const double Length = End - Start;
		const double At = FMath::Clamp(X - Start, 0.0, Length);
		const double Speed = 1.0 / (Length - (Rise + Fall) / 2.0);
		/**
		 * The way a smooth step of the speed covers by a share of its
		 * ramp, as a share of the ramp at full speed: a half at its end.
		 */
		const auto RampWay = [](const double Unit) {
			return Unit * Unit * Unit * (1.0 - 0.5 * Unit);
		};

		if (At < Rise)
		{
			return Speed * Rise * RampWay(At / Rise);
		}

		if (At > Length - Fall)
		{
			return 1.0 - Speed * Fall * RampWay((Length - At) / Fall);
		}

		return Speed * (At - Rise / 2.0);
	}

	/**
	 * A move from 0 at `Start` to 1 at `End` at an even speed, which it rises to and falls from smoothly over `Ramp` at
	 * either end: a hoist's travel, which goes much further at one top speed than a soft fade of the same length.
	 */
	inline double EvenMove(const double X, const double Start, const double End, const double Ramp)
	{
		return EvenMove(X, Start, End, Ramp, Ramp);
	}

	/**
	 * A raised cosine, 0 to 1, peaking where the angle (radians) is a whole turn.
	 */
	inline double Crest(const double Angle)
	{
		return 0.5 + 0.5 * FMath::Cos(Angle);
	}

	/**
	 * The kick's envelope at a beat (`FShowClock::Pulse`): a short rise to 1 and a fall toward 0 until the next.
	 */
	inline double PulseAt(const double Beat)
	{
		// The rise takes 75 ms at the built-in score's tempo, the swell of a lamp and not a flash.
		constexpr double RiseBeats = 0.16;
		constexpr double Decay = 5.0;
		const double SinceBeat = FMath::Frac(Beat);

		return SinceBeat < RiseBeats ? Fade(SinceBeat, 0.0, RiseBeats) : FMath::Exp(-Decay * (SinceBeat - RiseBeats));
	}

	/**
	 * The angle, radians, of a movement that turns once in a number of beats. A movement
	 * whose period divides the score's 192 beats meets itself where the score loops.
	 */
	inline double TurnAt(const double Beat, const double Period)
	{
		return Beat * UE_DOUBLE_TWO_PI / Period;
	}
}
