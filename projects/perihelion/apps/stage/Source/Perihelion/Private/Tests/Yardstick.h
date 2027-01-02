#pragma once

#if WITH_DEV_AUTOMATION_TESTS

#include "Async/ParallelFor.h"
#include "HAL/PlatformTime.h"

namespace Perihelion::Yardstick
{
	/**
	 * What some work takes, as a busy machine reads it and apart from it.
	 */
	struct FCost
	{
		/**
		 * How many yardsticks it takes: about the same however busy the machine is.
		 */
		double Yardsticks = 0.0;

		/**
		 * How long it took, milliseconds: a figure for the reader, which doubles on a busy machine.
		 */
		double Milliseconds = 0.0;
	};

	/**
	 * The most a step of the desk may take, in yardsticks: the 3 ms of ADR 0042 on the quiet M2 Max of the stage's Mac,
	 * where a step of 1.75 ms reads 1.25. An x86 processor is quicker at the yardstick's sines, by the fifth that
	 * `ScreenGeneratorCostSpec.cpp` found, so the same step counts for more of them there.
	 */
	constexpr double MostOfDeskStep = PLATFORM_CPU_ARM_FAMILY ? 2.1 : 2.5;

	/**
	 * What one round of some work costs that the worker threads share, as they do a step of the desk.
	 *
	 * Another program takes processors from such work, and no number of tries gives them back. So each round is timed
	 * after one of the yardstick, plain arithmetic in as many tasks as a step has for its places on the panels, which
	 * waits for the same processors. Half of the rounds have a lower ratio than the one given: neither a round
	 * that was interrupted nor a yardstick that was decides it.
	 *
	 * What of the work one thread does alone loses less to other programs than the yardstick, so a busy machine
	 * makes it look cheaper: there, dearer work may pass, and a quiet machine tells. No busy machine makes it fail.
	 */
	inline FCost Of(const TFunctionRef<void()> Work)
	{
		constexpr int32 Rounds = 200;
		constexpr int32 Places = 840;
		constexpr int32 PlacesATask = 32;
		constexpr int32 StepsAPlace = 500;
		TArray<double> Ratios;
		TArray<double> Times;
		TArray<double> Sums;
		Sums.SetNumZeroed(Places);

		for (int32 Round = 0; Round < Rounds; ++Round)
		{
			const double Start = FPlatformTime::Seconds();
			ParallelFor(TEXT("Yardstick"), Places, PlacesATask, [&Sums](const int32 Place) {
				// Each goes on from its last, or the compiler would leave the work out.
				for (int32 Step = 0; Step < StepsAPlace; ++Step)
				{
					Sums[Place] = FMath::Sin(Sums[Place] + Step) + FMath::Exp(-FMath::Abs(Sums[Place]));
				}
			});
			const double Between = FPlatformTime::Seconds();
			Work();
			const double End = FPlatformTime::Seconds();
			Ratios.Add((End - Between) / (Between - Start));
			Times.Add((End - Between) * 1000.0);
		}

		Ratios.Sort();
		Times.Sort();

		return {.Yardsticks = Ratios[Rounds / 2], .Milliseconds = Times[Rounds / 2]};
	}
}

#endif
