#include "Misc/AutomationTest.h"

#include "Backdrop.h"
#include "ScreenLight.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The screens' lights in the haze against the screens they stand for: every face lit, and as much light as its diodes
 * throw.
 */
BEGIN_DEFINE_SPEC(FScreenLightSpec, "Perihelion.ScreenLight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FScreenLightSpec)

void FScreenLightSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lights the haze from every face of the wall, region by region, and from each wing"), [this]() {
		const TConstArrayView<VenueLayout::FPanel> Regions = ScreenLight::Regions();
		const VenueLayout::FPanel Wall = VenueLayout::LedWall();
		const int32 WallRegions = ScreenLight::WallRegionsAcross * ScreenLight::WallRegionsUp;
		double Area = 0.0;

		TestEqual(TEXT("Regions"), Regions.Num(), WallRegions + 2 * Backdrop::WingsPerSide);

		for (int32 Index = 0; Index < WallRegions; ++Index)
		{
			const VenueLayout::FPanel& Region = Regions[Index];
			Area += Region.Width * Region.Height;
			TestTrue(FString::Printf(TEXT("Region %d inside the wall"), Index),
				FMath::Abs(Region.Centre.X - Wall.Centre.X) + Region.Width / 2.0 <= Wall.Width / 2.0 + 1e-6 && FMath::Abs(Region.Centre.Y - Wall.Centre.Y) + Region.Height / 2.0 <= Wall.Height / 2.0 + 1e-6);
			TestEqual(FString::Printf(TEXT("Region %d on the wall's face"), Index), Region.Centre.Z, Wall.Centre.Z, 1e-6);
		}

		TestEqual(TEXT("The wall's regions cover its face"), Area, Wall.Width * Wall.Height, 1e-6);

		for (int32 Index = 0; Index < VenueLayout::Wings().Num(); ++Index)
		{
			TestEqual(FString::Printf(TEXT("Wing %d"), Index), Regions[WallRegions + Index].Centre, VenueLayout::Wings()[Index].Centre, 1e-6);
		}
	});

	It(TEXT("throws a lensed diode's share of a Lambertian face into the hemisphere: its light falls as the square root of the cosine"), [this]() {
		// The cosine-weighted flux of a face whose radiance falls as cos^0.5, over that of a Lambertian face as bright
		// on its axis, by the midpoint rule over the angle from the axis.
		constexpr int32 Steps = 20000;
		double Diode = 0.0;
		double Lambertian = 0.0;

		for (int32 Step = 0; Step < Steps; ++Step)
		{
			const double Theta = (Step + 0.5) * UE_DOUBLE_HALF_PI / Steps;
			const double Cosine = FMath::Cos(Theta);
			Diode += FMath::Sqrt(Cosine) * Cosine * FMath::Sin(Theta);
			Lambertian += Cosine * FMath::Sin(Theta);
		}

		TestEqual(TEXT("Share"), ScreenLight::OffAxisShare, Diode / Lambertian, 1e-3);
	});
}

#endif
