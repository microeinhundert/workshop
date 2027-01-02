#pragma once

#include "CoreMinimal.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The part of the project's Automation tests this process runs, where several processes of the engine share them out:
 * a test runs on the game thread, so one process leaves nearly every core of the machine idle.
 *
 * Each process deals the same list of tests in the same way and keeps its
 * own hand, so together they run every test, whatever Specs there are.
 */
namespace Perihelion::TestPart
{
	/**
	 * Which part this process runs, from 0 on: `-TestPart=` of the command line, 0 without it.
	 */
	int32 Number();

	/**
	 * Of the tests' full names, those of a part. A Spec stays in one part, since its tests
	 * may write the same files, but for the long ones that write none, which are dealt test
	 * by test. Dealt by the seconds each took the last time, the parts take about as long as each
	 * other; where there are fewer to deal than parts, the parts left over get none.
	 */
	TArray<FString> Of(TArray<FString> Names, int32 Part, int32 Parts, const TMap<FString, double>& Seconds);
}

#endif
