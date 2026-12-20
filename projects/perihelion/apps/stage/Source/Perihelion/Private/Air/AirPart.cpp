#include "Air/AirPart.h"

#include "Bench/PartTiming.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/LocalFogVolumeComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInterface.h"
#include "UObject/UObjectIterator.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionAir, Log, All);

namespace
{
	using namespace Perihelion;

	TAutoConsoleVariable<float> HazeAmount(TEXT("Perihelion.Air.Haze"), 1.0f, TEXT("How much haze hangs in the hall, as a share of the design's: 0 clears the air, 2 doubles every density."));

	/** The thin haze that fills the whole hall, extinction per metre: the back wall keeps two thirds of its light across the hall's 90 m. */
	constexpr double HallExtinction = 0.005;

	/** How fast the hall's haze thins with height, per thousand centimetres (the component's unit): it thins by a third up to the roof. */
	constexpr float HazeFalloff = 0.025f;

	/** The haze's anisotropy (`StageHaze::ForwardScattering`), as the components take it. */
	constexpr float HazeForwardScattering = static_cast<float>(StageHaze::ForwardScattering);

	/** How far the volumetric fog reaches from the camera, metres: the hall's length, so the far beams show too. */
	constexpr double HazeReach = 100.0;

	/** The engine's cube, a metre on each side about its centre: the box the haze's volume material fills. */
	constexpr const TCHAR* UnitCube = TEXT("/Engine/BasicShapes/Cube.Cube");

	/** The solo view's thin haze round its set: an ellipsoid of the given radii about a centre, metres, and its extinction at the centre, per metre. */
	const FVector SoloCentre = PropsLayout::SoloSetOrigin + FVector(0.0, 6.0, 0.0);
	const FVector SoloRadii(16.0, 9.0, 16.0);
	constexpr double SoloExtinction = 0.02;
}

template <typename TComponent> TComponent& UPerihelionAirPart::NewPiece(const FName Name)
{
	AActor& Owner = *GetOwner();

	if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
	{
		Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
	}

	TComponent* const Component = NewObject<TComponent>(&Owner, Name);
	Component->CreationMethod = EComponentCreationMethod::Instance;
	Component->SetupAttachment(this);
	Owner.AddInstanceComponent(Component);

	if (Owner.GetWorld())
	{
		Component->RegisterComponent();
	}

	PartPieces.Add(Component);
	return *Component;
}

void UPerihelionAirPart::Build()
{
	for (USceneComponent* const Piece : PartPieces)
	{
		if (Piece)
		{
			Piece->DestroyComponent();
		}
	}

	PartPieces.Reset();
	Band = nullptr;
	bWasIsolated.Reset();

	// The height fog's own (non-volumetric) light stays black: every bit of light in the haze comes from the rig, the screens and the effects through the volumetric fog.
	Haze = &NewPiece<UExponentialHeightFogComponent>(TEXT("Haze"));
	Haze->SetRelativeLocation(StageSpace::Position(FVector::ZeroVector));
	Haze->SetFogHeightFalloff(HazeFalloff);
	Haze->SetFogInscatteringColor(FLinearColor::Black);
	Haze->SetDirectionalInscatteringColor(FLinearColor::Black);
	Haze->SetVolumetricFog(true);
	Haze->SetVolumetricFogAlbedo(FColor::White);
	Haze->SetVolumetricFogScatteringDistribution(HazeForwardScattering);
	Haze->SetVolumetricFogExtinctionScale(1.0f);
	Haze->SetVolumetricFogDistance(HazeReach * StageSpace::CentimetresPerMetre);
	Haze->SetVolumetricFogStartDistance(0.0f);

	UStaticMesh* const Cube = LoadObject<UStaticMesh>(nullptr, UnitCube);
	UMaterialInterface* const Material = LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(StageHaze::HazeMaterial)), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (Cube && Material)
	{
		Band = &NewPiece<UStaticMeshComponent>(TEXT("HazeBand"));
		Band->SetStaticMesh(Cube);
		Band->SetMaterial(0, Material);
		Band->SetRelativeTransform(StageSpace::Transform(FTransform(FQuat::Identity, StageHaze::BoxCentre, StageHaze::BoxSize)));
		Band->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Band->SetCastShadow(false);
		Band->SetAffectDistanceFieldLighting(false);
		Band->bVisibleInRayTracing = false;
	}
	else
	{
		UE_LOGFMT(LogPerihelionAir, Warning, "The hall's haze leaves out its band: the Generator has not written {Material}.", StageHaze::HazeMaterial);
	}

	// The engine's fog volume is a sphere filling a box of `GetBaseVolumeSize()` centimetres at scale 1.
	SoloHaze = &NewPiece<ULocalFogVolumeComponent>(TEXT("HazeSolo"));
	SoloHaze->SetRelativeLocation(StageSpace::Position(SoloCentre));
	SoloHaze->SetRelativeScale3D(StageSpace::Scale(SoloRadii * StageSpace::CentimetresPerMetre / (ULocalFogVolumeComponent::GetBaseVolumeSize() / 2.0)));
	SoloHaze->SetHeightFogExtinction(0.0f);
	SoloHaze->SetFogPhaseG(HazeForwardScattering);

	AppliedAmount.Reset();
	ThickenTo(HazeAmount.GetValueOnGameThread());
}

void UPerihelionAirPart::ThickenTo(const float Amount)
{
	if (AppliedAmount == Amount)
	{
		return;
	}

	AppliedAmount = Amount;

	// The component takes the height fog's density in thousandths per centimetre: tenfold its extinction per metre.
	if (Haze)
	{
		Haze->SetFogDensity(static_cast<float>(HallExtinction * 10.0 * Amount));
	}

	if (Band)
	{
		Band->SetScalarParameterValueOnMaterials(StageHaze::PeakParameter, static_cast<float>(StageHaze::PeakExtinction * Amount));
	}

	if (SoloHaze)
	{
		SoloHaze->SetRadialFogExtinction(static_cast<float>(SoloExtinction * Amount));
	}
}

void UPerihelionAirPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Air);
	ThickenTo(HazeAmount.GetValueOnGameThread());

	if (bWasIsolated == Frame.Show.bIsSolo)
	{
		return;
	}

	bWasIsolated = Frame.Show.bIsSolo;

	if (Band)
	{
		Band->SetVisibility(!Frame.Show.bIsSolo);
	}
}

void UPerihelionAirPart::BeginPlay()
{
	Super::BeginPlay();

	for (TObjectIterator<UExponentialHeightFogComponent> Other; Other; ++Other)
	{
		if (*Other != Haze && Other->GetWorld() == GetWorld() && Other->IsVisible())
		{
			UE_LOGFMT(LogPerihelionAir, Display, "The stage's haze takes the place of {Owner}'s height fog.", GetNameSafe(Other->GetOwner()));
			Other->SetVisibility(false);
		}
	}
}
