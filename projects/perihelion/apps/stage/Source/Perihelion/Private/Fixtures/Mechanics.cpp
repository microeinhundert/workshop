#include "Mechanics.h"

namespace Perihelion::Mechanics
{
	namespace
	{
		/**
		 * How near the braking curve a part counts as on it, as a share of its braking distance: the rounding of a
		 * phase's end, never a distance a viewer could see.
		 */
		constexpr double OnCurve = 1e-9;

		/**
		 * The most phases one span runs through: braking to the top speed, braking to rest, accelerating, cruising and
		 * braking onto the target, with room to spare.
		 */
		constexpr int32 MostPhases = 16;

		/**
		 * The motion after a span at a constant acceleration.
		 */
		FMotion Accelerated(const FMotion& Motion, const double Acceleration, const double Seconds)
		{
			return {.Position = Motion.Position + Motion.Velocity * Seconds + 0.5 * Acceleration * Seconds * Seconds, .Velocity = Motion.Velocity + Acceleration * Seconds};
		}

		/**
		 * The position summed over a span at a constant acceleration.
		 */
		double AreaUnder(const FMotion& Motion, const double Acceleration, const double Seconds)
		{
			return Seconds * (Motion.Position + Seconds * (Motion.Velocity / 2.0 + Seconds * Acceleration / 6.0));
		}
	}

	FMotion Advance(const FMotion& Motion, const double Target, const FLimits& Limits, const double Seconds)
	{
		return Travel(Motion, Target, Limits, Seconds).End;
	}

	FSpan Travel(const FMotion& Motion, const double Target, const FLimits& Limits, const double Seconds)
	{
		const double Top = Limits.Speed;
		const double Rate = Limits.Acceleration;
		FMotion Now = Motion;
		double Area = 0.0;
		double Left = Seconds;

		// Each pass runs one phase of constant acceleration to its end or to the span's end, so a span ends where the
		// same span cut into any steps ends.
		for (int32 Phase = 0; Phase < MostPhases && Left > 0.0; ++Phase)
		{
			const double Offset = Target - Now.Position;

			if (Offset == 0.0 && Now.Velocity == 0.0)
			{
				break;
			}

			// On the target but moving, the way toward it is against the motion.
			const double Toward = Offset != 0.0 ? FMath::Sign(Offset) : -FMath::Sign(Now.Velocity);
			const double Distance = Toward * Offset;
			const double Closing = Toward * Now.Velocity;
			const double Braking = 2.0 * Rate * Distance;
			double Acceleration = 0.0;
			double Duration = 0.0;

			if (FMath::Abs(Now.Velocity) > Top)
			{
				// Faster than the top speed (a lowered speed limit): brake to it.
				Acceleration = -FMath::Sign(Now.Velocity) * Rate;
				Duration = (FMath::Abs(Now.Velocity) - Top) / Rate;
			}
			else if (Closing < 0.0 || Closing * Closing > Braking * (1.0 + OnCurve))
			{
				// Moving away, or too fast to stop on the target: brake to rest, then head back.
				Acceleration = -FMath::Sign(Now.Velocity) * Rate;
				Duration = FMath::Abs(Now.Velocity) / Rate;
			}
			else if (Closing > 0.0 && Closing * Closing >= Braking * (1.0 - OnCurve))
			{
				// On the braking curve: brake at the rate that stops exactly on the target, which is the acceleration
				// but for rounding.
				Duration = 2.0 * Distance / Closing;
				Acceleration = -Toward * Closing * Closing / (2.0 * Distance);

				if (Duration <= Left)
				{
					Area += AreaUnder(Now, Acceleration, Duration);
					Now = {.Position = Target, .Velocity = 0.0};
					Left -= Duration;
					continue;
				}
			}
			else if (Closing < Top * (1.0 - OnCurve))
			{
				// Below the top speed and short of the curve: accelerate until either is reached.
				Acceleration = Toward * Rate;
				Duration = FMath::Min((Top - Closing) / Rate, (-Closing + FMath::Sqrt(Closing * Closing / 2.0 + Rate * Distance)) / Rate);
			}
			else
			{
				// At the top speed: cruise to the curve.
				Duration = (Distance - Closing * Closing / (2.0 * Rate)) / Closing;
			}

			const double Step = FMath::Min(Duration, Left);
			Area += AreaUnder(Now, Acceleration, Step);
			Now = Accelerated(Now, Acceleration, Step);
			Left -= Step;
		}

		// What is left of the span it stands where it came to rest.
		return {.End = Now, .Area = Area + Left * Now.Position};
	}

	FMotion Spin(const FMotion& Motion, const double Speed, const FLimits& Limits, const double Seconds)
	{
		const double Wanted = FMath::Clamp(Speed, -Limits.Speed, Limits.Speed);
		const double Change = Wanted - Motion.Velocity;
		const double RampSeconds = FMath::Abs(Change) / Limits.Acceleration;

		if (RampSeconds >= Seconds)
		{
			return Accelerated(Motion, FMath::Sign(Change) * Limits.Acceleration, Seconds);
		}

		const FMotion Ramped = Accelerated(Motion, FMath::Sign(Change) * Limits.Acceleration, RampSeconds);
		return {.Position = Ramped.Position + Wanted * (Seconds - RampSeconds), .Velocity = Wanted};
	}

	double NearestTurn(const double Position, const double Period, const double Reference)
	{
		return Position + Period * FMath::RoundToDouble((Reference - Position) / Period);
	}

	double TravelSeconds(const double Distance, const FLimits& Limits)
	{
		const double Span = FMath::Abs(Distance);
		const double RampDistance = Limits.Speed * Limits.Speed / Limits.Acceleration;

		return Span >= RampDistance ? Span / Limits.Speed + Limits.Speed / Limits.Acceleration : 2.0 * FMath::Sqrt(Span / Limits.Acceleration);
	}
}
