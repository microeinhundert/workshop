#include "Hall/WorkingLightPart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "HAL/IConsoleManager.h"

#include "HallLayout.h"
#include "StageSpace.h"

namespace
{
	/**
	 * The working light's switch.
	 */
	TAutoConsoleVariable<float> WorkingLight(TEXT("Perihelion.WorkingLight"), 0.0f, TEXT("The hall's house lights, as a share of their full light: 0 leaves them dark, as a show has them, 1 lights the hall for work."));

	/**
	 * Half the angle light without a reflector spreads over, degrees: up from a house light's vents, and down from a
	 * batten.
	 */
	constexpr double OpenSpread = 64.0;

	/**
	 * Half the angle inside which that light is even, degrees.
	 */
	constexpr double OpenEven = 42.0;

	/**
	 * How far a house light's light is followed, metres: past the floor and the far stands.
	 */
	constexpr double HouseReach = 60.0;

	/**
	 * How high over its glass a house light's spill leaves it, metres.
	 */
	constexpr double SpillHeight = 0.34;

	/**
	 * How far it is followed, metres: up to the deck and along it.
	 */
	constexpr double SpillReach = 16.0;

	/**
	 * How far the light under a balcony is followed, metres: over its rows and out onto the floor's edge.
	 */
	constexpr double BalconyReach = 14.0;

	/**
	 * The colour of the working light's diodes, kelvin.
	 */
	constexpr float Kelvin = 5000.0f;
}

UPerihelionWorkingLightPart::UPerihelionWorkingLightPart()
{
	PrimaryComponentTick.bCanEverTick = true;
}

double UPerihelionWorkingLightPart::Share()
{
	return FMath::Max(WorkingLight.GetValueOnGameThread(), 0.0f);
}

void UPerihelionWorkingLightPart::Build()
{
	Lights.Reset();
	ShareShown = 0.0f;
	BringTo(WorkingLight.GetValueOnGameThread());
}

void UPerihelionWorkingLightPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	BringTo(WorkingLight.GetValueOnGameThread());
}

USpotLightComponent& UPerihelionWorkingLightPart::Hang(const FVector& Place, const FVector& Toward, const double Lumens, const double Reach)
{
	using namespace Perihelion;

	USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("HouseLight%d"), Lights.Num()), *this);
	Light.SetRelativeLocationAndRotation(StageSpace::Position(Place), StageSpace::Direction(Toward).ToOrientationQuat());
	Light.SetIntensityUnits(ELightUnits::Lumens);
	Light.SetOuterConeAngle(static_cast<float>(OpenSpread));
	Light.SetInnerConeAngle(static_cast<float>(OpenEven));
	Light.SetAttenuationRadius(static_cast<float>(Reach * StageSpace::CentimetresPerMetre));
	Light.SetUseTemperature(true);
	Light.SetTemperature(Kelvin);
	Light.SetSourceRadius(12.0f);
	Lights.Add(&Light);
	FullLumens.Add(static_cast<float>(Lumens));

	return Light;
}

void UPerihelionWorkingLightPart::HangAll()
{
	using namespace Perihelion;

	FullLumens.Reset();
	Lenses.Reset();

	for (const FVector& Place : HallLayout::WorkingLights())
	{
		USpotLightComponent& Lamp = Hang(Place, -FVector::YAxisVector, (1.0 - HallLayout::HouseLightSpill) * HallLayout::HouseLightLumens, HouseReach);
		Lamp.SetOuterConeAngle(static_cast<float>(HallLayout::HouseLightSpread));
		Lamp.SetInnerConeAngle(static_cast<float>(HallLayout::HouseLightEven));
		// The crowd is out of the ray-traced scene, so a ray would pass it and leave it without a shadow.
		Lamp.MegaLightsShadowMethod = EMegaLightsShadowMethod::VirtualShadowMap;
		Hang(Place + FVector(0.0, SpillHeight, 0.0), FVector::YAxisVector, HallLayout::HouseLightSpill * HallLayout::HouseLightLumens, SpillReach);
	}

	for (const FTransform& Place : HallLayout::BalconyLights())
	{
		Hang(Place.GetTranslation(), -FVector::YAxisVector, HallLayout::BalconyLightLumens, BalconyReach);
	}

	for (const HallLayout::FPiece& Piece : HallLayout::Pieces())
	{
		UInstancedStaticMeshComponent* const Lens = Piece.bIsWorkingLight ? NewInstancedPiece(FName(Piece.Name), *this, Piece.Mesh, Piece.Places) : nullptr;

		if (Lens)
		{
			// The lamp's light is the spot light's: its glass shows and neither lights the hall again nor stands in the
			// way.
			Lens->SetAffectDynamicIndirectLighting(false);
			Lens->SetVisibleInRayTracing(false);
			Lens->SetCastShadow(false);
			Lenses.Add(Lens);
		}
	}
}

void UPerihelionWorkingLightPart::BringTo(const float Share)
{
	using namespace Perihelion;

	const float Level = FMath::Max(Share, 0.0f);

	if (Level == ShareShown)
	{
		return;
	}

	ShareShown = Level;

	// A game that starts dark has no lamp yet.
	if (Lights.IsEmpty())
	{
		HangAll();
	}

	for (int32 Light = 0; Light < Lights.Num(); ++Light)
	{
		Lights[Light]->SetIntensity(FullLumens[Light] * Level);
		Lights[Light]->SetVisibility(Level > 0.0f);
	}

	for (UInstancedStaticMeshComponent* const Lens : Lenses)
	{
		Lens->SetVisibility(Level > 0.0f);
	}
}
