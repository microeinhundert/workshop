#include "Hall/HallPart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/RectLightComponent.h"
#include "Math/RotationMatrix.h"

#include "HallLayout.h"
#include "StageSpace.h"

namespace
{
	/**
	 * How far the light in a vomitory or a concourse is followed, metres: through its mouth and over the rows before
	 * it.
	 */
	constexpr double WayReach = 14.0;

	/**
	 * The colour of the light in the ways in, kelvin.
	 */
	constexpr float WayKelvin = 4000.0f;
}

void UPerihelionHallPart::Build()
{
	using namespace Perihelion;

	for (const HallLayout::FPiece& Piece : HallLayout::Pieces())
	{
		if (Piece.bIsWorkingLight)
		{
			continue;
		}

		UInstancedStaticMeshComponent* const Placed = NewInstancedPiece(FName(Piece.Name), *this, Piece.Mesh, Piece.Places);

		if (!Placed)
		{
			continue;
		}

		Placed->SetAffectDynamicIndirectLighting(Piece.bBouncesLight);
		Placed->SetCastShadow(!Piece.bIsGlass);
		Placed->SetNumCustomDataFloats(1);

		for (int32 Instance = 0; Instance < Piece.Places.Num(); ++Instance)
		{
			Placed->SetCustomDataValue(Instance, 0, static_cast<float>(HallLayout::Variety(Piece.Mesh, Instance)));
		}
	}

	int32 Desk = 0;

	for (const FVector& Lamp : HallLayout::ControlRoomLights())
	{
		LightWay(FString::Printf(TEXT("ControlRoomLight%d"), Desk++), FTransform(Lamp), FVector2D(0.15), HallLayout::ControlRoomLightLumens);
	}

	int32 Way = 0;

	for (const FTransform& Place : HallLayout::VomitoryLights())
	{
		LightWay(FString::Printf(TEXT("VomitoryLight%d"), Way++), Place, FVector2D(1.2, 0.08), HallLayout::VomitoryLightLumens);
	}

	int32 Passage = 0;

	for (const FTransform& Door : HallLayout::OpenDoors())
	{
		LightWay(FString::Printf(TEXT("ConcourseLight%d"), Passage++), FTransform(HallLayout::ConcourseLightPlace) * Door, FVector2D(HallLayout::ConcoursePanel), HallLayout::ConcourseLightLumens);
	}
}

void UPerihelionHallPart::LightWay(const FString& Name, const FTransform& Place, const FVector2D& Size, const double Lumens)
{
	using namespace Perihelion;

	// A rectangular light shines along its x, is as wide as its y and as high as its z.
	const FVector Along = StageSpace::Direction(Place.TransformVectorNoScale(FVector::ZAxisVector));
	URectLightComponent& Light = NewPiece<URectLightComponent>(*Name, *this);
	Light.SetRelativeLocationAndRotation(StageSpace::Position(Place.GetTranslation()), FRotationMatrix::MakeFromXY(-FVector::UpVector, Along).ToQuat());
	Light.SetIntensityUnits(ELightUnits::Lumens);
	Light.SetIntensity(static_cast<float>(Lumens));
	Light.SetSourceWidth(static_cast<float>(Size.X * StageSpace::CentimetresPerMetre));
	Light.SetSourceHeight(static_cast<float>(Size.Y * StageSpace::CentimetresPerMetre));
	Light.SetAttenuationRadius(static_cast<float>(WayReach * StageSpace::CentimetresPerMetre));
	Light.SetUseTemperature(true);
	Light.SetTemperature(WayKelvin);
	Light.SetVolumetricScatteringIntensity(0.0f);
}
