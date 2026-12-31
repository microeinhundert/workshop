#include "Misc/AutomationTest.h"

#include "ScreenAtlas.h"
#include "Screens/ScreenPlaces.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The places the screens' light is taken from.
 */
BEGIN_DEFINE_SPEC(FScreenPlacesSpec, "Perihelion.ScreenPlaces", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FScreenPlacesSpec)

void FScreenPlacesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("give every LED face as much of the light as it has of the lit area"), [this]() {
		const TConstArrayView<ScreenAtlas::FFace> Faces = ScreenAtlas::Faces();
		TArray<double> Shares;
		Shares.SetNumZeroed(Faces.Num());

		for (const FScreenPlace& Place : ScreenPlaces::All())
		{
			Shares[Place.Face] += Place.Share;
		}

		double Area = 0.0;

		for (const ScreenAtlas::FFace& Face : Faces)
		{
			Area += Face.Panel.Width * Face.Panel.Height;
		}

		for (int32 Face = 0; Face < Faces.Num(); ++Face)
		{
			TestEqual(FString::Printf(TEXT("Face %d's share"), Face), Shares[Face], Faces[Face].Panel.Width * Faces[Face].Panel.Height / Area, 1e-9);
		}
	});

	It(TEXT("lie on their faces, spread evenly to both sides and up and down"), [this]() {
		FVector2D Middle = FVector2D::ZeroVector;

		for (const FScreenPlace& Place : ScreenPlaces::All())
		{
			TestTrue(TEXT("On the face"), Place.Within.GetAbsMax() <= 1.0);
			Middle += Place.Within * Place.Share;
		}

		TestEqual(TEXT("The middle across"), Middle.X, 0.0, 0.03);
		TestEqual(TEXT("The middle up"), Middle.Y, 0.0, 0.03);
	});

	It(TEXT("take faces that show one window onto the canvas at places of their own"), [this]() {
		TSet<FVector2D> OnBattens;
		int32 Places = 0;

		for (const FScreenPlace& Place : ScreenPlaces::All())
		{
			if (ScreenAtlas::Faces()[Place.Face].Carrier.Kind == ECarrierKind::FlownBatten)
			{
				OnBattens.Add(Place.Within);
				++Places;
			}
		}

		TestEqual(TEXT("Places apart"), OnBattens.Num(), Places);
	});
}

#endif
