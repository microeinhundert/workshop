#include "Misc/AutomationTest.h"

#include "FixtureColor.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A moving head's colour as its filters make it, what each filter costs of the light, and the flags for a wanted
 * colour.
 */
BEGIN_DEFINE_SPEC(FFixtureColorSpec, "Perihelion.FixtureColor", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rig's moving head.
 */
const Perihelion::FFixturePersonality& Profile = Perihelion::Personalities::Profile;

/**
 * Tests that a colour is another, each channel to a tolerance.
 */
void TestColor(const FString& What, const FLinearColor& Actual, const FLinearColor& Expected, const float Tolerance)
{
	TestTrue(FString::Printf(TEXT("%s: %s is %s"), *What, *Actual.ToString(), *Expected.ToString()), Actual.Equals(Expected, Tolerance));
}

END_DEFINE_SPEC(FFixtureColorSpec)

void FFixtureColorSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::FixtureColor;

	It(TEXT("passes the whole source with every filter out"), [this]() {
		TestEqual(TEXT("Open beam"), TransmissionOf({}, Profile), FLinearColor::White);
		TestEqual(TEXT("Open output"), OutputOf({}, Profile), 1.0, 1e-6);
	});

	It(TEXT("takes a flag's band out of the beam, but for its leak"), [this]() {
		const FLinearColor Cyan = TransmissionOf({.Cyan = 1.0}, Profile);
		const FLinearColor Magenta = TransmissionOf({.Magenta = 1.0}, Profile);
		const FLinearColor Yellow = TransmissionOf({.Yellow = 1.0}, Profile);

		const float Leak = static_cast<float>(Profile.FlagLeak);

		TestColor(TEXT("Cyan passes"), Cyan, FLinearColor(Leak, 1.0f, 1.0f), 1e-6f);
		TestColor(TEXT("Magenta passes"), Magenta, FLinearColor(1.0f, Leak, 1.0f), 1e-6f);
		TestColor(TEXT("Yellow passes"), Yellow, FLinearColor(1.0f, 1.0f, Leak), 1e-6f);
		TestEqual(TEXT("Half cyan passes"), TransmissionOf({.Cyan = 0.5}, Profile).R, 1.0f - 0.5f * (1.0f - Leak), 1e-6f);
	});

	It(TEXT("costs output with saturation: a deep blue keeps a few percent, a light tint most of it"), [this]() {
		const double Blue = OutputOf({.Cyan = 1.0, .Magenta = 1.0}, Profile);
		const double Tint = OutputOf({.Magenta = 0.2}, Profile);

		TestTrue(FString::Printf(TEXT("Deep blue keeps %.3f"), Blue), Blue > 0.05 && Blue < 0.12);
		TestTrue(FString::Printf(TEXT("A light pink keeps %.3f"), Tint), Tint > 0.8 && Tint < 0.95);
	});

	It(TEXT("warms the beam to 3,000 K at full correction, as a blackbody would be, at the cost of about two fifths of the output"), [this]() {
		const FLinearColor Warm = TransmissionOf({.Cto = 1.0}, Profile);
		const double Output = OutputOf({.Cto = 1.0}, Profile);

		TestColor(TEXT("Warmest"), Warm, Profile.WarmestTransmission, 1e-6f);
		TestTrue(FString::Printf(TEXT("Output %.3f"), Output), Output > 0.5 && Output < 0.7);
		TestTrue(TEXT("Half correction lies between"), TransmissionOf({.Cto = 0.5}, Profile).B < 1.0f && TransmissionOf({.Cto = 0.5}, Profile).B > Warm.B);
	});

	It(TEXT("puts a wheel's filter in the beam at its slot, and splits two neighbours between slots"), [this]() {
		const FLinearColor Red = Profile.ColorWheel[0].Transmission;
		const FLinearColor Blue = Profile.ColorWheel[1].Transmission;

		TestColor(TEXT("Slot 1"), TransmissionOf({.ColorWheel = 1.0}, Profile), Red, 1e-6f);
		TestColor(TEXT("Slot 2"), TransmissionOf({.ColorWheel = 2.0}, Profile), Blue, 1e-6f);
		TestColor(TEXT("Half between slots 1 and 2"), TransmissionOf({.ColorWheel = 1.5}, Profile), (Red + Blue) * 0.5f, 1e-6f);
		TestColor(TEXT("A quarter into slot 1"), TransmissionOf({.ColorWheel = 0.25}, Profile), FLinearColor::White * 0.75f + Red * 0.25f, 1e-6f);
	});

	It(TEXT("gives flags that make the wanted colour's hue and saturation, its brightest band at full"), [this]() {
		for (const FLinearColor Wanted : {FLinearColor(1.0f, 0.2f, 0.05f), FLinearColor(0.1f, 0.4f, 0.8f), FLinearColor(0.5f, 0.5f, 0.5f), FLinearColor(0.02f, 0.9f, 0.3f)})
		{
			const FLinearColor Made = TransmissionOf(FiltersFor(Wanted, Profile), Profile);
			const float Brightest = FMath::Max3(Wanted.R, Wanted.G, Wanted.B);
			const FLinearColor Expected(Wanted.R / Brightest, Wanted.G / Brightest, Wanted.B / Brightest);

			TestColor(FString::Printf(TEXT("Made for %s"), *Wanted.ToString()), Made, Expected, 1e-5f);
		}

		const FFilters Black = FiltersFor(FLinearColor::Black, Profile);
		TestTrue(TEXT("Black leaves the flags out"), Black.Cyan == 0.0 && Black.Magenta == 0.0 && Black.Yellow == 0.0);

		const FFilters Red = FiltersFor(FLinearColor(1.0f, 0.0f, 0.0f), Profile);
		TestTrue(TEXT("A pure red puts magenta and yellow fully in and leaves cyan out"), Red.Cyan == 0.0 && Red.Magenta == 1.0 && Red.Yellow == 1.0);
	});
}

#endif
