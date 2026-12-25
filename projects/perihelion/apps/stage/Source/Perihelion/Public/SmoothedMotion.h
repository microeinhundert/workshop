#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Mechanics.h"

namespace Perihelion::Mechanics
{
	/**
	 * How a motor with mass on it moves (a yoke, a head, a lens carriage): the least-time move to its target
	 * (`Mechanics::Advance`), with every change of its acceleration eased in, as a head's motor control ramps its
	 * current. It runs in whole steps of the desk's frames, a target each, and what it reports is that move averaged
	 * over the last few of them. The average is what gives the three properties a real move has:
	 * - its acceleration ramps up over the window instead of stepping: the change of the acceleration is at most twice
	 *   the limit over the window (from full acceleration into full braking);
	 * - it never passes a standing target, nor exceeds the move's own top speed and acceleration, since an average of
	 *   positions, speeds and accelerations lies within them;
	 * - a target that steps at the desk's rate along a slow sweep is followed at an even speed: the move brakes and
	 *   starts once a step, and the average over whole steps takes that out.
	 * It costs the window's length in time: a move ends that much after the least-time move does.
	 */
	class FSmoothedMotion
	{
	public:
		/**
		 * How many of the desk's steps the motion runs in a second: DMX frames at 44 Hz.
		 */
		static constexpr double StepsASecond = 44.0;

		/**
		 * How long one step is, seconds.
		 */
		static constexpr double StepSeconds = 1.0 / StepsASecond;

		/**
		 * The steps the move is averaged over.
		 */
		static constexpr int32 WindowSteps = 4;

		/**
		 * The time the move is averaged over, seconds: 91 ms, about what a stepper drive of a large head ramps its
		 * acceleration over. An estimate: no maker publishes a jerk.
		 */
		static constexpr double WindowSeconds = WindowSteps * StepSeconds;

		/**
		 * At rest on a position, as long as it can remember.
		 */
		PERIHELION_API explicit FSmoothedMotion(double Position = 0.0);

		/**
		 * Runs one whole step toward a target.
		 */
		PERIHELION_API void Step(double Target, const FLimits& Limits);

		/**
		 * Where it is and how fast it goes a part of a step, 0 to `StepSeconds`, after the last whole one, heading for
		 * a target.
		 */
		PERIHELION_API FMotion After(double Target, const FLimits& Limits, double Seconds) const;

		/**
		 * Whether it stands on a target, with no part of the move left to average out.
		 */
		PERIHELION_API bool IsRestingOn(double Target) const;

		/**
		 * The least time from rest to rest over a distance, seconds.
		 */
		PERIHELION_API static double TravelSeconds(double Distance, const FLimits& Limits);

	private:
		/**
		 * One step of the least-time move, kept so that a part of it can be taken again as the window moves over it.
		 */
		struct FLeg
		{
			/**
			 * The motion it began with.
			 */
			FMotion Start;

			/**
			 * What it headed for.
			 */
			double Target = 0.0;

			/**
			 * How fast it was allowed to go.
			 */
			FLimits Limits;

			/**
			 * Its position summed over the whole step (`FSpan::Area`).
			 */
			double Area = 0.0;
		};

		/**
		 * The least-time move after the last whole step.
		 */
		FMotion Leading;

		/**
		 * The last `WindowSteps` steps, in a ring: the next one takes the oldest one's place.
		 */
		TStaticArray<FLeg, WindowSteps> Legs;

		/**
		 * Where in the ring the oldest step stands.
		 */
		int32 Oldest = 0;
	};
}
