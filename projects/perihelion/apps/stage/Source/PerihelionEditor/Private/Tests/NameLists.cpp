#include "Tests/NameLists.h"

#include "Misc/AutomationTest.h"

namespace Perihelion::NameLists
{
	namespace
	{
		/**
		 * A list as a reader writes it: `[A, B]`, `[]` for none.
		 */
		FString Written(const TArray<FName>& Names)
		{
			return FString::Printf(TEXT("[%s]"), *FString::JoinBy(Names, TEXT(", "), [](const FName Name) {
				return Name.ToString();
			}));
		}
	}

	TOptional<FString> Mismatch(const TArray<FName>& Actual, const TArray<FName>& Expected)
	{
		if (Actual == Expected)
		{
			return {};
		}

		return FString::Printf(TEXT("the names differ (actual=%s, expected=%s)."), *Written(Actual), *Written(Expected));
	}

	void TestSameNames(FAutomationTestBase& Test, const FString& What, const TArray<FName>& Actual, const TArray<FName>& Expected)
	{
		if (const TOptional<FString> Difference = Mismatch(Actual, Expected))
		{
			Test.AddError(FString::Printf(TEXT("%s: %s"), *What, **Difference));
		}
	}
}
