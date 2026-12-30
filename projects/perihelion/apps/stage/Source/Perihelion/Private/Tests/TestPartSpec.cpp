#include "Misc/AutomationTest.h"

#include "TestPart.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The names of some tests: two of a Spec that is dealt test by test, and three of two others.
	 */
	const TArray<FString> Names = {TEXT("Perihelion.Desk.one"), TEXT("Perihelion.Score.one"), TEXT("Perihelion.Desk.two"), TEXT("Perihelion.Score.The loop.two"), TEXT("Perihelion.Views.one")};
}

/**
 * How several processes share out the Automation tests.
 */
BEGIN_DEFINE_SPEC(FTestPartSpec, "Perihelion.TestPart", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

END_DEFINE_SPEC(FTestPartSpec)

void FTestPartSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("gives every test to one part alone"), [this]() {
		TArray<FString> Given;

		for (int32 Part = 0; Part < 3; ++Part)
		{
			Given.Append(TestPart::Of(Names, Part, 3));
		}

		Given.Sort();
		TArray<FString> Sorted = Names;
		Sorted.Sort();
		TestEqual(TEXT("The tests of all parts"), FString::Join(Given, TEXT(", ")), FString::Join(Sorted, TEXT(", ")));
	});

	It(TEXT("keeps a Spec in one part, but for a long one that writes no file"), [this]() {
		TestEqual(TEXT("The first"), FString::Join(TestPart::Of(Names, 0, 2), TEXT(", ")), FString(TEXT("Perihelion.Score.one, Perihelion.Score.The loop.two, Perihelion.Views.one")));
		TestEqual(TEXT("The second"), FString::Join(TestPart::Of(Names, 1, 2), TEXT(", ")), FString(TEXT("Perihelion.Desk.one, Perihelion.Desk.two")));
	});

	It(TEXT("gives the longest test a part of its own"), [this]() {
		const FString Longest = TEXT("Perihelion.Desk.release.keeps what is held");
		TArray<FString> All = Names;
		All.Add(Longest);
		TestEqual(TEXT("The first"), FString::Join(TestPart::Of(All, 0, 2), TEXT(", ")), Longest);
	});

	It(TEXT("gives a part too many a test that another has"), [this]() {
		TestFalse(TEXT("The fifth of four has none"), TestPart::Of(Names, 4, 5).IsEmpty());
		TestEqual(TEXT("Of none"), TestPart::Of({}, 0, 2).Num(), 0);
	});
}

#endif
