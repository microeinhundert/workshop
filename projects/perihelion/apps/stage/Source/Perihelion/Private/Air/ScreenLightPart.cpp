#include "Air/ScreenLightPart.h"

#include "Components/RectLightComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInterface.h"

#include "Bench/PartTiming.h"
#include "ScreenLight.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

/**
 * What the screens' light in the haze says of itself.
 */
DEFINE_LOG_CATEGORY_STATIC(LogPerihelionScreenLight, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * How far in front of its face a region's light stands, metres, clear of the face's own geometry.
	 */
	constexpr double StandOff = 0.02;

	/**
	 * Whether the screens light the haze: a switch to measure what that costs and what it does to a picture.
	 */
	TAutoConsoleVariable<int32> IsLitVariable(TEXT("Perihelion.Air.ScreenLight"), 1, TEXT("1 lights the haze with the screens' picture, 0 leaves it to the heads and the lasers."), ECVF_Default);

	/**
	 * A generated asset by its package path; null, quietly, where the Generator has not written it.
	 */
	template <typename TAsset> TAsset* FindGenerated(const FString& PackagePath)
	{
		return LoadObject<TAsset>(nullptr, *StageAssets::ObjectPath(PackagePath), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}
}

UPerihelionScreenLightPart::UPerihelionScreenLightPart()
{
	PrimaryComponentTick.bCanEverTick = true;
	// After every actor has shown its frame, so the row is drawn from this frame's show parameters, as the wall is.
	PrimaryComponentTick.TickGroup = TG_PostUpdateWork;
}

void UPerihelionScreenLightPart::Build()
{
	Lights.Reset();
	ShownWallLevel.Reset();
	bWasSolo.Reset();
	Sampler = FindGenerated<UMaterialInterface>(StageAssets::MaterialPath(ScreenLight::SamplerMaterial));
	Row = FindGenerated<UTextureRenderTarget2D>(StageAssets::TexturePath(ScreenLight::RowTexture));

	if (!Sampler || !Row)
	{
		UE_LOGFMT(LogPerihelionScreenLight, Warning, "The screens leave the haze dark: the Generator has not written {Material} and {Row}.", ScreenLight::SamplerMaterial, ScreenLight::RowTexture);
	}

	// A rect light shines along its +x, which faces the audience as the screens do; its width runs along its y, across
	// the stage.
	const FQuat FacingAudience = StageSpace::Direction(FVector::ZAxisVector).ToOrientationQuat();
	const TConstArrayView<VenueLayout::FPanel> Regions = ScreenLight::Regions();

	for (int32 Index = 0; Index < Regions.Num(); ++Index)
	{
		const VenueLayout::FPanel& Region = Regions[Index];
		URectLightComponent& Light = NewPiece<URectLightComponent>(*FString::Printf(TEXT("ScreenLight%02d"), Index), *this);
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetRelativeLocationAndRotation(StageSpace::Position(Region.Centre + FVector(0.0, 0.0, StandOff)), FacingAudience);
		Light.SetIntensityUnits(ELightUnits::Nits);
		Light.SetIntensity(0.0f);
		Light.SetSourceWidth(static_cast<float>(Region.Width * StageSpace::CentimetresPerMetre));
		Light.SetSourceHeight(static_cast<float>(Region.Height * StageSpace::CentimetresPerMetre));
		Light.SetBarnDoorLength(0.0f);
		Light.SetAttenuationRadius(static_cast<float>(ScreenLight::Reach * StageSpace::CentimetresPerMetre));
		// The fog's alone: the surfaces take the screens' light from their faces through Lumen.
		Light.SetDiffuseScale(0.0f);
		Light.SetSpecularScale(0.0f);
		Light.SetIndirectLightingIntensity(0.0f);
		Light.SetVolumetricScatteringIntensity(1.0f);
		Light.bAffectTranslucentLighting = false;
		Light.CastTranslucentShadows = false;
		Light.SetCastShadows(false);
		Light.bAllowMegaLights = false;
		Light.SetLightFunctionMaterial(FindGenerated<UMaterialInterface>(StageAssets::MaterialPath(ScreenLight::LightFunctionInstance(Index))));
		Lights.Add(&Light);
	}
}

void UPerihelionScreenLightPart::BeginPlay()
{
	Super::BeginPlay();

	// A material still compiling draws as the engine's fallback: the sampler's would leave the row black, and a light
	// function's would light the haze at the panels' full white until it compiled.
	if (Sampler)
	{
		Sampler->EnsureIsComplete();
	}

	if (!Lights.IsEmpty() && Lights[0] && Lights[0]->LightFunctionMaterial)
	{
		Lights[0]->LightFunctionMaterial->GetMaterial()->EnsureIsComplete();
	}
}

void UPerihelionScreenLightPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	CSV_SCOPED_TIMING_STAT(PerihelionParts, ScreenLight);

	const bool bIsLit = !bWasSolo.Get(false) && IsLitVariable.GetValueOnGameThread() != 0;

	for (URectLightComponent* const Light : Lights)
	{
		if (Light)
		{
			Light->SetVisibility(bIsLit);
		}
	}

	if (bIsLit && Sampler && Row)
	{
		UKismetRenderingLibrary::DrawMaterialToRenderTarget(this, Row, Sampler);
	}
}

void UPerihelionScreenLightPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, ScreenLight);
	const bool bIsSolo = Frame.Show.bIsSolo;
	const double WallLevel = Frame.Show.Screens.WallLevel;

	if (bWasSolo == bIsSolo && ShownWallLevel == WallLevel)
	{
		return;
	}

	const bool bHasSoloChanged = bWasSolo != bIsSolo;
	bWasSolo = bIsSolo;
	ShownWallLevel = WallLevel;
	const float Nits = static_cast<float>(ScreenLight::PanelWhite * WallLevel * ScreenLight::OffAxisShare);

	for (URectLightComponent* const Light : Lights)
	{
		if (!Light)
		{
			continue;
		}

		Light->SetIntensity(Nits);

		if (bHasSoloChanged)
		{
			Light->SetVisibility(!bIsSolo);
		}
	}
}
