#include "Hall/HallPart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/RectLightComponent.h"
#include "Math/RotationMatrix.h"

#include "HallLayout.h"
#include "StageSpace.h"

namespace
{
	/**
	 * How far the light in a vomitory is followed, metres: through its mouth and over the rows before it.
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

		if (Placed && !Piece.bBouncesLight)
		{
			Placed->SetAffectDynamicIndirectLighting(false);
		}
	}

	int32 Way = 0;

	for (const FTransform& Place : HallLayout::VomitoryLights())
	{
		// A rectangular light shines along its x, is as wide as its y and as high as its z.
		const FVector Along = StageSpace::Direction(Place.TransformVectorNoScale(FVector::ZAxisVector));
		URectLightComponent& Light = NewPiece<URectLightComponent>(*FString::Printf(TEXT("VomitoryLight%d"), Way++), *this);
		Light.SetRelativeLocationAndRotation(StageSpace::Position(Place.GetTranslation()), FRotationMatrix::MakeFromXY(-FVector::UpVector, Along).ToQuat());
		Light.SetIntensityUnits(ELightUnits::Lumens);
		Light.SetIntensity(static_cast<float>(HallLayout::VomitoryLightLumens));
		Light.SetSourceWidth(120.0f);
		Light.SetSourceHeight(8.0f);
		Light.SetAttenuationRadius(static_cast<float>(WayReach * StageSpace::CentimetresPerMetre));
		Light.SetUseTemperature(true);
		Light.SetTemperature(WayKelvin);
		Light.SetVolumetricScatteringIntensity(0.0f);
	}
}
