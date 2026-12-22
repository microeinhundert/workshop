#pragma once

#include "CoreMinimal.h"

class FAutomationTestBase;

/**
 * Compares two lists of names in a Spec and prints both where they differ: the engine's `TestEqual` reports only that
 * two arrays are not equal, so a wrong slot list could be found only by adding logging.
 */
namespace Perihelion::NameLists
{
	/**
	 * Where two lists differ, the sentence that says how, naming both lists in order; nothing where they are the same,
	 * name for name.
	 */
	TOptional<FString> Mismatch(const TArray<FName>& Actual, const TArray<FName>& Expected);

	/**
	 * Fails the test where the two lists differ, with `Mismatch`'s sentence after `What`.
	 */
	void TestSameNames(FAutomationTestBase& Test, const FString& What, const TArray<FName>& Actual, const TArray<FName>& Expected);
}
