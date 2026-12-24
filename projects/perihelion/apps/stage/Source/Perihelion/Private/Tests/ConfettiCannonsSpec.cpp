#include "Misc/AutomationTest.h"

#include "ConfettiCannons.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where the confetti cannons hang, and which way they shoot.
 */
BEGIN_DEFINE_SPEC(FConfettiCannonsSpec, "Perihelion.ConfettiCannons", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FConfettiCannonsSpec)

void FConfettiCannonsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("hang under the roof's trusses over the stage's lip and the front of the audience, twelve in three rows"), [this]() {
		TestEqual(TEXT("Cannons"), ConfettiCannons::Cannons().Num(), 12);

		for (const FVector& Hang : ConfettiCannons::Cannons())
		{
			bool bIsUnderTruss = false;

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				const double Under = Truss.Centre.Y - Hang.Y;
				bIsUnderTruss |= FMath::Abs(Truss.Centre.Z - Hang.Z) < 1e-6 && FMath::IsNearlyEqual(Under, 0.26, 0.01) && FMath::Abs(Truss.Centre.X - Hang.X) < Truss.Type.Length / 2.0 - 0.5;
			}

			TestTrue(FString::Printf(TEXT("The cannon at (%.1f, %.1f, %.1f) hangs under a truss"), Hang.X, Hang.Y, Hang.Z), bIsUnderTruss);
			TestTrue(TEXT("over the lip or the audience's front half"), Hang.Z >= 2.0 && Hang.Z <= 24.0 && FMath::Abs(Hang.X) <= 24.0);

			for (const VenueLayout::FHoist& Hoist : VenueLayout::Hoists())
			{
				TestTrue(TEXT("clear of every hoist"), FVector2D(Hoist.Anchor.X - Hang.X, Hoist.Anchor.Z - Hang.Z).Size() > 0.6);
			}
		}
	});

	It(TEXT("aim down the hall over the audience's heads, two barrels each, splayed twenty degrees"), [this]() {
		const TConstArrayView<ConfettiCannons::FBarrel> Barrels = ConfettiCannons::Barrels();
		TestEqual(TEXT("Barrels"), Barrels.Num(), 24);

		for (int32 Barrel = 0; Barrel < Barrels.Num(); ++Barrel)
		{
			const FVector& Aim = Barrels[Barrel].Aim;
			TestEqual(TEXT("An aim's length"), Aim.Size(), 1.0, 1e-6);
			TestTrue(TEXT("Toward the audience, ten to thirty degrees below level"), Aim.Z > 0.8 && Aim.Y < -0.17 && Aim.Y > -0.5);
			TestTrue(TEXT("Its muzzle under the cannon"), FVector::Dist(Barrels[Barrel].Muzzle, ConfettiCannons::Cannons()[Barrel / 2]) < 0.9);
		}

		const double Splay = FMath::RadiansToDegrees(FMath::Acos(FVector2D(Barrels[0].Aim.X, Barrels[0].Aim.Z).GetSafeNormal() | FVector2D(Barrels[1].Aim.X, Barrels[1].Aim.Z).GetSafeNormal()));
		TestEqual(TEXT("Between a cannon's barrels, degrees"), Splay, 20.0, 0.1);
	});
}

#endif
