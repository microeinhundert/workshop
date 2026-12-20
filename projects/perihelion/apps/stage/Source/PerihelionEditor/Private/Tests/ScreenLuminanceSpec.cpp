#include "Misc/AutomationTest.h"

#include "ShowParameters.h"
#include "Surfaces/ScreenLuminance.h"

#if WITH_DEV_AUTOMATION_TESTS

// The luminance of the stage's light sources, held against what their real product classes put out: the screens shine in real nits, so the camera's exposure is the only scale between them
// and the lights.
BEGIN_DEFINE_SPEC(FScreenLuminanceSpec, "Perihelion.ScreenLuminance", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FScreenLuminanceSpec)

void FScreenLuminanceSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("rates the LED wall as a touring panel, 1,000 to 2,000 nits at full white"), [this]() {
		TestTrue(TEXT("The wall's full white"), ScreenLuminance::LedWall >= 1000.0f && ScreenLuminance::LedWall <= 2000.0f);
	});

	It(TEXT("runs the wall indoors at 150 to 600 nits, as an arena show does"), [this]() {
		const double Indoors = ScreenLuminance::LedWall * ShowParameters::WallLevelIndoors;

		TestTrue(FString::Printf(TEXT("The wall indoors shines %.0f nits"), Indoors), Indoors >= 150.0 && Indoors <= 600.0);
		TestEqual(TEXT("The collection starts at the indoor level"), ShowParameters::DefaultScalar(ShowParameters::WallLevel), static_cast<float>(ShowParameters::WallLevelIndoors));
	});

	It(TEXT("rates the ribbons as daylight LED mesh, 3,000 to 6,000 nits"), [this]() {
		TestTrue(TEXT("The ribbons"), ScreenLuminance::Ribbon >= 3000.0f && ScreenLuminance::Ribbon <= 6000.0f);
	});

	It(TEXT("rates diffused pixel tape and dots in the thousands of nits"), [this]() {
		for (const float Nits : {ScreenLuminance::EdgeLight, ScreenLuminance::Strip, ScreenLuminance::Canopy, ScreenLuminance::SpineLed})
		{
			TestTrue(FString::Printf(TEXT("%.0f nits"), Nits), Nits >= 1000.0f && Nits <= 50000.0f);
		}
	});

	It(TEXT("rates backlit keys, displays and markers as the hundreds of nits they shine"), [this]() {
		for (const float Nits : {ScreenLuminance::LitControl, ScreenLuminance::SmallScreen, ScreenLuminance::Marker})
		{
			TestTrue(FString::Printf(TEXT("%.0f nits"), Nits), Nits >= 100.0f && Nits <= 1000.0f);
		}
	});

	It(TEXT("gives a dark black-face panel the 2 to 5% albedo of black packages on a black mask"), [this]() {
		TestTrue(TEXT("The black face"), ScreenLuminance::BlackFaceAlbedo >= 0.02f && ScreenLuminance::BlackFaceAlbedo <= 0.05f);
	});
}

#endif
