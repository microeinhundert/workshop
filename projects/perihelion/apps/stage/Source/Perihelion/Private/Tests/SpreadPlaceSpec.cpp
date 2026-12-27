#include "Misc/AutomationTest.h"

#include "Stage/SpreadPlace.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * What a spread of values gives each of so many places, joined.
	 */
	FString Spread(const TArray<double>& Values, const int32 Of, const bool bIsStepped)
	{
		TArray<FString> Given;

		for (int32 Place = 0; Place < Of; ++Place)
		{
			const Perihelion::FBetween Taken = Perihelion::FSpreadPlace{.Place = Place, .Of = Of}.Among(Values.Num(), bIsStepped);
			Given.Add(FString::SanitizeFloat(FMath::Lerp(Values[Taken.From], Values[Taken.To], Taken.Share), 0));
		}

		return FString::Join(Given, TEXT(" "));
	}

	/**
	 * How far each of so many places runs behind the clock, degrees, joined.
	 */
	FString Delays(const TArray<double>& Phases, const int32 Of)
	{
		TArray<FString> Given;

		for (int32 Place = 0; Place < Of; ++Place)
		{
			Given.Add(FString::FromInt(FMath::RoundToInt32(360.0 * Perihelion::FSpreadPlace{.Place = Place, .Of = Of}.DelayOver(Phases))));
		}

		return FString::Join(Given, TEXT(" "));
	}
}

/**
 * What a place takes of a spread of values, and how far it runs behind the clock.
 */
BEGIN_DEFINE_SPEC(FSpreadPlaceSpec, "Perihelion.SpreadPlace", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)
END_DEFINE_SPEC(FSpreadPlaceSpec)

void FSpreadPlaceSpec::Define()
{
	Describe(TEXT("a spread of values"), [this]() {
		It(TEXT("blends from the first place to the last, both ends included"), [this]() {
			TestEqual(TEXT("Two values"), Spread({0.0, 100.0}, 5, false), FString(TEXT("0 25 50 75 100")));
			TestEqual(TEXT("Three values"), Spread({0.0, 100.0, 0.0}, 5, false), FString(TEXT("0 50 100 50 0")));
			TestEqual(TEXT("One value"), Spread({40.0}, 3, false), FString(TEXT("40 40 40")));
		});

		It(TEXT("shares the places out among the values where it is stepped"), [this]() {
			TestEqual(TEXT("Two values"), Spread({1.0, 2.0}, 5, true), FString(TEXT("1 1 1 2 2")));
			TestEqual(TEXT("As many as places"), Spread({1.0, 2.0, 3.0}, 3, true), FString(TEXT("1 2 3")));
			TestEqual(TEXT("More values than places"), Spread({1.0, 2.0, 3.0, 4.0}, 2, true), FString(TEXT("1 3")));
		});

		It(TEXT("gives one place its first value"), [this]() {
			TestEqual(TEXT("Blended"), Spread({7.0, 9.0}, 1, false), FString(TEXT("7")));
			TestEqual(TEXT("Stepped"), Spread({7.0, 9.0}, 1, true), FString(TEXT("7")));
		});

		It(TEXT("keeps both ends where it has more values than places"), [this]() {
			TestEqual(TEXT("Blended"), Spread({1.0, 2.0, 3.0, 4.0, 5.0}, 2, false), FString(TEXT("1 5")));
		});
	});

	Describe(TEXT("a spread of phases"), [this]() {
		It(TEXT("ends one place before a whole pass, where the last would run with the first"), [this]() {
			TestEqual(TEXT("A pass"), Delays({0.0, 360.0}, 10), FString(TEXT("0 36 72 108 144 180 216 252 288 324")));
			TestEqual(TEXT("A pass backwards"), Delays({360.0, 0.0}, 4), FString(TEXT("360 270 180 90")));
		});

		It(TEXT("reaches its end where that is no whole pass"), [this]() {
			TestEqual(TEXT("Half a pass"), Delays({0.0, 180.0}, 5), FString(TEXT("0 45 90 135 180")));
		});

		It(TEXT("is one for all where it has one phase, and none where it has none"), [this]() {
			TestEqual(TEXT("One"), Delays({90.0}, 3), FString(TEXT("90 90 90")));
			TestEqual(TEXT("None"), Delays({}, 3), FString(TEXT("0 0 0")));
			TestEqual(TEXT("One place"), Delays({30.0, 390.0}, 1), FString(TEXT("30")));
		});
	});
}

#endif
