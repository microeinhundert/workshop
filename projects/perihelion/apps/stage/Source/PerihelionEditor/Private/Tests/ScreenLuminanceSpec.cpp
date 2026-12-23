#include "Misc/AutomationTest.h"

#include "ShowParameters.h"
#include "Surfaces/ScreenLuminance.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The luminance of the stage's light sources, held against what their real product classes put out: the screens shine
 * in real nits, so the camera's exposure is the only scale between them and the lights.
 */
BEGIN_DEFINE_SPEC(FScreenLuminanceSpec, "Perihelion.ScreenLuminance", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FScreenLuminanceSpec)

void FScreenLuminanceSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("rates the LED wall as a coarse-pitch creative LED panel, 3,000 to 6,000 nits at full white"), [this]() {
		TestTrue(TEXT("The wall's full white"), ScreenLuminance::LedWall >= 3000.0f && ScreenLuminance::LedWall <= 6000.0f);
	});

	It(TEXT("runs the wall at the show at 500 to 800 nits for a full white, the low end of an indoor wall's, so it is the bright centre of the stage and a beam show's shafts read in front of it"), [this]() {
		const double Indoors = ScreenLuminance::LedWall * WallLevelIndoors;

		TestTrue(FString::Printf(TEXT("The wall indoors shines %.0f nits"), Indoors), Indoors >= 500.0 && Indoors <= 800.0);
		TestEqual(TEXT("The collection starts at the indoor level"), ShowParameters::ScalarOf(ShowParameters::EShowScalar::WallLevel).Default, static_cast<float>(WallLevelIndoors));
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

	It(TEXT("lights an exit sign's white at 500 nits or more, 5 to 15 times its green"), [this]() {
		TestTrue(TEXT("The white"), ScreenLuminance::ExitSignWhite >= 500.0f);
		TestTrue(TEXT("The white over the green"), ScreenLuminance::ExitSignWhite >= 5.0f * ScreenLuminance::ExitSignGreen && ScreenLuminance::ExitSignWhite <= 15.0f * ScreenLuminance::ExitSignGreen);
	});

	It(TEXT("lights the steps of the stands' aisles at the 0.2 footcandle, 2.2 lux, an aisle keeps in a performance"), [this]() {
		// Onto the middle of the upper tier's step before the strip, 0.4 m out and 0.45 m under its lens of 50 by 1.5
		// cm.
		constexpr double Out = 0.4;
		constexpr double Down = 0.45;
		const double Lux = ScreenLuminance::StepLight * 0.5 * 0.015 * Out * Down / FMath::Square(FMath::Square(Out) + FMath::Square(Down));
		TestTrue(FString::Printf(TEXT("%.2f lx"), Lux), Lux >= 2.15 && Lux < 4.5);
	});

	It(TEXT("shows through a shut door's pane the wall of the corridor behind it, a grey concrete lit at 100 to 150 lux"), [this]() {
		TestTrue(TEXT("The pane"), ScreenLuminance::DoorPane >= 100.0 * 0.2 / UE_DOUBLE_PI && ScreenLuminance::DoorPane <= 150.0 * 0.25 / UE_DOUBLE_PI);
	});

	It(TEXT("gives a dark black-face panel the 2 to 5% albedo of black packages on a black mask"), [this]() {
		TestTrue(TEXT("The black face"), ScreenLuminance::BlackFaceAlbedo >= 0.02f && ScreenLuminance::BlackFaceAlbedo <= 0.05f);
	});
}

#endif
