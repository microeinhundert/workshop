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
	 * The most a step of the desk may take, in yardsticks: the 3 ms of ADR 0042, which
	 * read 1.9 on the quiet M2 Max of the stage's Mac. An x86 processor is quicker at the
	 * yardstick's sines, by the fifth that `ScreenGeneratorCostSpec.cpp` found, so the
	 * same step counts for more of them there. That bound is worked out and not measured.
	 */
	constexpr double MostOfDeskStep = PLATFORM_CPU_ARM_FAMILY ? 1.9 : 2.3;

	/**
	 * What one round of some work costs, work like a step of the desk: a
	 * part of it on one thread, and a part that the worker threads share.
	 *
	 * Another program takes processors from such work, and no number of tries gives them back. So each round is timed
	 * after one of the yardstick, plain arithmetic with the same two parts, which waits for the same processors. The
	 * rounds of a stretch count together, so a round that is dear now and then counts as it does in a show. Half of the
	 * stretches have a lower ratio than the one given, so a few that were interrupted do not decide it.
	 */
	inline FCost Of(const TFunctionRef<void()>& Work)
	{
		constexpr int32 Stretches = 11;
		constexpr int32 Rounds = 20;
		constexpr int32 Places = 840;
		constexpr int32 PlacesATask = 32;
		constexpr int32 SharedSteps = 250;
		constexpr int32 StepsAlone = 30000;
		TArray<double> Ratios;
		TArray<double> Times;
		TArray<double> Sums;
		Sums.SetNumZeroed(Places);

		/**
		 * A sum goes on from its last, or the compiler would leave the work out.
		 */
		const auto Reckon = [&Sums](const int32 Place, const int32 Steps) {
			for (int32 Step = 0; Step < Steps; ++Step)
			{
				Sums[Place] = FMath::Sin(Sums[Place] + Step) + FMath::Exp(-FMath::Abs(Sums[Place]));
			}
		};

		for (int32 Stretch = 0; Stretch < Stretches; ++Stretch)
		{
			double OfYardstick = 0.0;
			double OfWork = 0.0;

			for (int32 Round = 0; Round < Rounds; ++Round)
			{
				const double Start = FPlatformTime::Seconds();
				Reckon(0, StepsAlone);
				ParallelFor(TEXT("Yardstick"), Places, PlacesATask, [&Reckon](const int32 Place) {
					Reckon(Place, SharedSteps);
				});
				const double Between = FPlatformTime::Seconds();
				Work();
				OfYardstick += Between - Start;
				OfWork += FPlatformTime::Seconds() - Between;
			}

			Ratios.Add(OfWork / OfYardstick);
			Times.Add(OfWork * 1000.0 / Rounds);
		}

		Ratios.Sort();
		Times.Sort();

		return {.Yardsticks = Ratios[Stretches / 2], .Milliseconds = Times[Stretches / 2]};
	}
}

#endif
