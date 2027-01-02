#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The flashes of one light over time, and whether another may begin (`FlashLimits`).
	 * A flash is a rise of the light by a swing within the shortest time two flashes may
	 * stand apart, and it is over once the light has fallen by as much.
	 */
	class FFlashCount
	{
	public:
		/**
		 * The light over a step.
		 */
		struct FMoment
		{
			/**
			 * The end of the step, seconds.
			 */
			double Seconds = 0.0;

			/**
			 * The light at it, as a share of what a system of lights gives at full.
			 */
			double Light = 0.0;

			/**
			 * When a flash that begins in the step begins, seconds: with the first of the
			 * flashes that brighten the light, and with the step's end where none does.
			 */
			double Beginning = 0.0;

			/**
			 * Whether two are the same.
			 */
			bool operator==(const FMoment& Other) const = default;
		};

		/**
		 * How far the light rises and falls in a flash, as a share of a system's full light.
		 */
		static constexpr double Swing = 0.1;

		/**
		 * Whether a flash would begin with a moment that comes too soon after those before it.
		 */
		bool Refuses(const FMoment& Moment) const;

		/**
		 * Goes on to a moment, which it does not refuse.
		 */
		void Take(const FMoment& Moment);

		/**
		 * When the last flash began, seconds; none before the first.
		 */
		TOptional<double> LastBegun() const;

		/**
		 * The flashes it remembers that leave no room for another one at a moment, by when they began, seconds.
		 */
		TArray<double> TooSoonFor(const FMoment& Moment) const;

		/**
		 * Whether two go on alike from a moment that both have come to, seconds, whatever
		 * follows: only flashes that no longer count by then tell them apart.
		 */
		bool GoesOnLike(const FFlashCount& Other, double Now) const;

	private:
		/**
		 * Whether a flash begins with a moment, too soon or not. The light as it is
		 * first seen is what every rise is measured from, so none begins with it.
		 */
		bool Begins(const FMoment& Moment) const;

		/**
		 * Whether a flash that begins with a moment stands far enough from the last one.
		 */
		bool IsApart(const FMoment& Moment) const;

		/**
		 * Whether there are few enough in the five seconds up to it.
		 */
		bool IsFew(const FMoment& Moment) const;

		/**
		 * When the last rise by a swing that leads up to a moment was complete, seconds;
		 * none where the light has not risen by as much within the time that a rise counts.
		 */
		TOptional<double> LastRose(const FMoment& Moment) const;

		/**
		 * When the last flashes began, the latest last: as many as may fall into five seconds.
		 */
		TArray<double> Begun;

		/**
		 * The last steps since the last flash was over, as far back as a rise counts.
		 */
		TArray<FMoment> Recent;

		/**
		 * The most light of the flash it is in; none between two.
		 */
		TOptional<double> Peak;

		/**
		 * The light as it last stood or fell, which it has risen from since.
		 */
		double Foot = 0.0;

		/**
		 * The step in which it had risen by a swing from there; none until it has. All of a rise
		 * without a halt is one flash from that step on, where it takes no longer than a rise counts.
		 */
		TOptional<FMoment> Risen;
	};
}
