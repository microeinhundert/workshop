#pragma once

#include "CoreMinimal.h"

/**
 * How one moving part of a fixture moves (a pan or tilt motor, a lens carriage, a flag, a wheel): it heads for its
 * target as fast as its top speed and acceleration allow, and comes to rest on it, or it spins at a speed it ramps to.
 * Each function gives the motion an exact span of time later, whatever its length: one call over a second and a hundred
 * calls over a hundredth each end alike, so what the stage draws does not depend on its frame rate.
 */
namespace Perihelion::Mechanics
{
	/**
	 * How fast a part goes: its top speed and its acceleration, in its own unit (degrees, slots, a share of its travel)
	 * a second and a second squared.
	 */
	struct FLimits
	{
		/**
		 * The top speed, above 0.
		 */
		double Speed = 1.0;

		/**
		 * The acceleration and deceleration, above 0.
		 */
		double Acceleration = 1.0;
	};

	/**
	 * Where a part is and how fast it goes, in its own unit.
	 */
	struct FMotion
	{
		/**
		 * Where it is, such as degrees of a pan, slots of a wheel or the share of its way an arm has swung in.
		 */
		double Position = 0.0;

		/**
		 * Its velocity, positive toward a higher position.
		 */
		double Velocity = 0.0;
	};

	/**
	 * A part's move over a span of time.
	 */
	struct FSpan
	{
		/**
		 * The motion at the span's end.
		 */
		FMotion End;

		/**
		 * The position summed over the span, in the part's unit times seconds: averages of the move are made from it.
		 */
		double Area = 0.0;
	};

	/**
	 * The move over a span of seconds of a part heading for a target in the least time: it brakes to its top speed
	 * where it goes faster, accelerates toward the target, cruises, and brakes to stop on it, turning back where it
	 * would overshoot. A part at rest on its target stays there.
	 */
	PERIHELION_API FSpan Travel(const FMotion& Motion, double Target, const FLimits& Limits, double Seconds);

	/**
	 * The motion at the end of that move (`Travel`).
	 */
	PERIHELION_API FMotion Advance(const FMotion& Motion, double Target, const FLimits& Limits, double Seconds);

	/**
	 * The motion a span of seconds later of a part spinning up or down to a speed at its acceleration, its position the
	 * integral of its velocity; the limits' top speed caps the speed asked.
	 */
	PERIHELION_API FMotion Spin(const FMotion& Motion, double Speed, const FLimits& Limits, double Seconds);

	/**
	 * The position of a turn of the given period nearest a reference: the target a spinning part stops on by the
	 * shorter way.
	 */
	PERIHELION_API double NearestTurn(double Position, double Period, double Reference);

	/**
	 * The least time a part at rest takes to travel a distance and stop.
	 */
	PERIHELION_API double TravelSeconds(double Distance, const FLimits& Limits);
}
