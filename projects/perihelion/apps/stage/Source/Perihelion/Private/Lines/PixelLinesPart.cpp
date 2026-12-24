#include "Lines/PixelLinesPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInstanceDynamic.h"

#include "Light/LampFaces.h"
#include "PixelLines.h"
#include "Stage/ShowAgain.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How many of the lines' lights shine, to measure what they cost.
	 */
	TAutoConsoleVariable<int32> LightsShown(TEXT("Perihelion.Lines.Lights"), PixelLines::LightCount, TEXT("How many of the 28 lights that stand for the pixel lines shine; 0 leaves only their faces lit."), ShowsAgain());

	/**
	 * How far the lines' light reaches, metres: from the roof to the floor and a good way over it.
	 */
	constexpr double Reach = 45.0;

	/**
	 * How far under the middle of the tubes' diffusers their lights lie, metres: clear of the tubes, whose profiles
	 * stop their light upward.
	 */
	constexpr double UnderFace = 0.045;

	/**
	 * The light under which a stretch counts as dark, candela.
	 */
	constexpr float DarkCandelas = 0.5f;

	/**
	 * Sets a light up as a stretch of a line: movable, in candela, under MegaLights with ray-traced shadows on what
	 * stands in its way and in the haze.
	 */
	void SetUp(UPointLightComponent& Light)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(static_cast<float>(Reach * StageSpace::CentimetresPerMetre));
		Light.SetSourceRadius(static_cast<float>(PixelLines::DiffuserWidth / 2.0 * StageSpace::CentimetresPerMetre));
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = EMegaLightsShadowMethod::RayTracing;
		Light.SetCastShadows(true);
		Light.SetCastVolumetricShadow(true);
		Light.bAffectTranslucentLighting = false;
		Light.SetIndirectLightingIntensity(0.0f);
		Light.SetVisibility(false);
	}
}

void UPerihelionPixelLinesPart::Build()
{
	Lights.Reset();
	Written.Reset();
	FaceMaterial = nullptr;

	TArray<FTransform> Places;

	for (int32 Line = 0; Line < PixelLineCount; ++Line)
	{
		for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
		{
			if (PixelLines::HasTube(Line, Tube))
			{
				Places.Add(FTransform(PixelLines::MiddleOf(Line, Tube)));
			}
		}
	}

	Bodies = NewInstancedPiece(TEXT("PixelTubes"), *this, StageAssets::PixelTubeMesh, Places);
	Faces = NewInstancedPiece(TEXT("PixelTubeFaces"), *this, StageAssets::PixelTubeFaceMesh, Places);

	if (Faces)
	{
		// The lights under a diffuser carry its light, so it gives none to the hall itself. It stands proud of the body
		// and stops others' light as the body does.
		Faces->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Faces->SetAffectDistanceFieldLighting(false);
		Faces->SetAffectDynamicIndirectLighting(false);
		LampFaces::Place(*Faces);
	}

	// The engine lays a source's length along a light's own z: along the hall.
	const FRotator Lies = FRotationMatrix::MakeFromXZ(StageSpace::Direction(-FVector::YAxisVector), StageSpace::Direction(FVector::ZAxisVector)).Rotator();

	for (const PixelLines::FStretch& Stretch : PixelLines::Stretches())
	{
		UPointLightComponent& Light = NewPiece<UPointLightComponent>(*FString::Printf(TEXT("PixelLineLight%02d"), Lights.Num()), *this);
		SetUp(Light);
		Light.SetSourceLength(static_cast<float>(Stretch.Length * StageSpace::CentimetresPerMetre));
		Light.SetRelativeLocationAndRotation(StageSpace::Position(Stretch.Middle - UnderFace * FVector::YAxisVector), Lies);
		Lights.Add(&Light);
	}
}

void UPerihelionPixelLinesPart::ShowFrame(const FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Lines);

	WritePixels(Frame);

	const TConstArrayView<PixelLines::FStretch> Stretches = PixelLines::Stretches();
	const int32 Shown = LightsShown.GetValueOnGameThread();

	for (int32 Index = 0; Index < Lights.Num(); ++Index)
	{
		UPointLightComponent& Light = *Lights[Index];
		const FLinearColor Candelas = Index < Shown ? PixelLines::CandelasOf(Stretches[Index], Frame) : FLinearColor::Black;
		const float Brightest = FMath::Max3(Candelas.R, Candelas.G, Candelas.B);
		const bool bIsLit = Brightest >= DarkCandelas;

		if (Light.IsVisible() != bIsLit)
		{
			Light.SetVisibility(bIsLit);
		}

		if (bIsLit)
		{
			// A light's colour holds shares: the brightest channel's rides on the intensity.
			Light.SetLightColor(Candelas * (1.0f / Brightest));
			Light.SetIntensity(Brightest);
		}
	}
}

void UPerihelionPixelLinesPart::WritePixels(const FShowFrame& Frame)
{
	using namespace PixelLineLayout;

	if (!Faces || !GetWorld() || !GetWorld()->IsGameWorld())
	{
		return;
	}

	if (!FaceMaterial)
	{
		Pixels = UTexture2D::CreateTransient(PixelLinePixels, PixelLineRows * 2, PF_FloatRGBA);
		Pixels->SRGB = false;
		Pixels->Filter = TF_Nearest;
		Pixels->UpdateResource();
		FaceMaterial = Faces->CreateDynamicMaterialInstance(0);
		FaceMaterial->SetTextureParameterValue(StageAssets::PixelsParameter, Pixels);
	}

	TArray<FFloat16Color> Texels = PixelLines::TexelsOf(Frame.PixelTubes);

	if (Texels == Written)
	{
		return;
	}

	Written = MoveTemp(Texels);
	// The render thread reads the rows after this frame has gone on, so it holds a copy of its own until it has.
	static const FUpdateTextureRegion2D Whole(0, 0, 0, 0, PixelLinePixels, PixelLineRows * 2);
	const TSharedRef<TArray<FFloat16Color>> Held = MakeShared<TArray<FFloat16Color>>(Written);
	Pixels->UpdateTextureRegions(0, 1, &Whole, PixelLinePixels * sizeof(FFloat16Color), sizeof(FFloat16Color), reinterpret_cast<uint8*>(Held->GetData()), [Held](uint8*, const FUpdateTextureRegion2D*) {});
}
