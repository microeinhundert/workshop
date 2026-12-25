#pragma once

#include "CoreMinimal.h"

class FAutomationTestBase;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * How the Specs check that the Generator writes the same bytes in two runs (ADR 0034): each run in a context of its
 * own, saved, and its files read back.
 */
namespace Perihelion::TwoRuns
{
	/**
	 * The file a package of an asset is saved to.
	 */
	FString FileOf(const FString& PackageName);

	/**
	 * Saves what one run writes, in a run of its own, and gives back the bytes of the files it saved, in the order
	 * given; a failed save is the test's error.
	 */
	TArray<TArray<uint8>> SavedBytes(FAutomationTestBase& Test, TConstArrayView<FString> Files, const TFunctionRef<void(FGeneratorContext&)>& Write);

	/**
	 * Checks that two runs saved a file with the same bytes, naming the first that differs.
	 */
	void TestSameBytes(FAutomationTestBase& Test, const FString& What, const TArray<uint8>& First, const TArray<uint8>& Second);
}
