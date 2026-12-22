#include "Misc/AutomationTest.h"

#include "Tests/NameLists.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The Specs' comparison of two name lists, which prints both where they differ.
 */
BEGIN_DEFINE_SPEC(FNameListsSpec, "Perihelion.NameLists", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FNameListsSpec)

void FNameListsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("says nothing where two lists hold the same names in the same order"), [this]() {
		TestFalse(TEXT("Same lists"), NameLists::Mismatch({TEXT("M_Led"), TEXT("M_Strip")}, {TEXT("M_Led"), TEXT("M_Strip")}).IsSet());
		TestFalse(TEXT("Two empty lists"), NameLists::Mismatch({}, {}).IsSet());
	});

	It(TEXT("names both lists in order where they differ, in a name, its place or their length"), [this]() {
		TestEqual(TEXT("Another name"), NameLists::Mismatch({TEXT("M_Led"), TEXT("M_Strip")}, {TEXT("M_Led"), TEXT("M_Black")}).Get(TEXT("")), TEXT("the names differ (actual=[M_Led, M_Strip], expected=[M_Led, M_Black])."));
		TestEqual(TEXT("Another order"), NameLists::Mismatch({TEXT("M_Strip"), TEXT("M_Led")}, {TEXT("M_Led"), TEXT("M_Strip")}).Get(TEXT("")), TEXT("the names differ (actual=[M_Strip, M_Led], expected=[M_Led, M_Strip])."));
		TestEqual(TEXT("One missing"), NameLists::Mismatch({}, {TEXT("M_Led")}).Get(TEXT("")), TEXT("the names differ (actual=[], expected=[M_Led])."));
	});
}

#endif
