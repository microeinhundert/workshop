#include "Misc/AutomationTest.h"

#include "Image/SensorNoise.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A noise's distance under white, decibels, as a camera's maker gives it.
	 */
	double UnderWhite(const double Deviation)
	{
		return -20.0 * FMath::LogX(10.0, FMath::Max(Deviation, UE_DOUBLE_SMALL_NUMBER));
	}

	/**
	 * The sensitivities the cameras of the show are lined up at, ISO.
	 */
	constexpr double LineUps[] = {3200.0, 6400.0, 8000.0};
}

/**
 * How a camera's noise follows its gain and the light, held to the figure a maker of broadcast cameras gives and to
 * what light itself does. How it looks is held by no test.
 */
BEGIN_DEFINE_SPEC(FSensorNoiseSpec, "Perihelion.SensorNoise", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FSensorNoiseSpec)

void FSensorNoiseSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lies 62 dB under white in the dark at the camera's rated ISO 1,000, and 6 dB nearer for each stop of gain"), [this]() {
		TestEqual(TEXT("At ISO 1,000"), UnderWhite(SensorNoise::Deviation(0.0, 1000.0)), 62.0, 0.1);
		TestEqual(TEXT("At ISO 2,000"), UnderWhite(SensorNoise::Deviation(0.0, 2000.0)), 56.0, 0.1);
		TestEqual(TEXT("At ISO 8,000"), UnderWhite(SensorNoise::Deviation(0.0, 8000.0)), 43.9, 0.1);
	});

	It(TEXT("grows with the root of the gain and of the light where there is light: a stop of gain or of light is 3 dB"), [this]() {
		const double White = SensorNoise::Deviation(1.0, 1000.0);

		TestTrue(TEXT("There is noise in white"), White > SensorNoise::Deviation(0.0, 1000.0));
		TestEqual(TEXT("A stop of gain"), SensorNoise::Deviation(1.0, 2000.0) / White, UE_DOUBLE_SQRT_2, 0.05);
		TestEqual(TEXT("A stop of light"), SensorNoise::Deviation(2.0, 1000.0) / White, UE_DOUBLE_SQRT_2, 0.05);
	});

	It(TEXT("is heaviest in the shadows and lightest in the highlights at every line-up, and subtle: under a quarter of a shadow and a fiftieth of white"), [this]() {
		for (const double Iso : LineUps)
		{
			const FPictureNoise Noise = SensorNoise::At(Iso);

			TestTrue(FString::Printf(TEXT("ISO %.0f: %.3f of a shadow, %.3f of a middle tone, %.4f of white"), Iso, Noise.Shadows, Noise.Midtones, Noise.Highlights),
				Noise.Shadows > 2.0 * Noise.Midtones && Noise.Midtones > Noise.Highlights && Noise.Highlights > 0.0);
			TestTrue(TEXT("Subtle"), Noise.Shadows < 0.25 && Noise.Highlights < 0.02);
		}
	});

	It(TEXT("grows from line-up to line-up in every tone, most in the shadows"), [this]() {
		for (int32 Index = 1; Index < UE_ARRAY_COUNT(LineUps); ++Index)
		{
			const FPictureNoise Less = SensorNoise::At(LineUps[Index - 1]);
			const FPictureNoise More = SensorNoise::At(LineUps[Index]);

			TestTrue(TEXT("Shadows"), More.Shadows > Less.Shadows);
			TestTrue(TEXT("Middle tones"), More.Midtones > Less.Midtones);
			TestTrue(TEXT("Highlights"), More.Highlights > Less.Highlights);
			TestTrue(TEXT("Most in the shadows"), More.Shadows - Less.Shadows > More.Highlights - Less.Highlights);
		}
	});
}

#endif
