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
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "UObject/UObjectIterator.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionAir, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * How strongly the mist in the air shows, so the shafts can be seen and measured with it and without.
	 */
	TAutoConsoleVariable<float> MistAmount(TEXT("Perihelion.Air.Mist"), 1.0f, TEXT("How strongly the mist's folds and hollows stand out in the hall's haze and in every beam, as a share of the design's: 0 leaves an even haze of the same density."));

	/**
	 * The height fog's own density, in its unit (thousandths per centimetre): a trace a millionth of the haze's. The haze is the volume material's alone, but the engine leaves a fog of no
	 * density out of the scene, and the volumetric fog that draws the haze with it.
	 */
	constexpr float TraceFogDensity = 1e-6f;

	/** The haze's anisotropy (`StageHaze::ForwardScattering`), as the components take it. */
	constexpr float HazeForwardScattering = static_cast<float>(StageHaze::ForwardScattering);

	/** How far the volumetric fog reaches from the camera, metres: past the hall's far corner from any View, so the haze never ends in mid-air. */
	constexpr double HazeReach = 120.0;

	/** The engine's cube, a metre on each side about its centre: the box the haze's volume material fills. */
	constexpr const TCHAR* UnitCube = TEXT("/Engine/BasicShapes/Cube.Cube");

	/** The solo view's thin haze round its set: an ellipsoid of the given radii about a centre, metres, and its extinction at the centre, per metre. */
	const FVector SoloCentre = PropsLayout::SoloSetOrigin + FVector(0.0, 6.0, 0.0);
	const FVector SoloRadii(16.0, 9.0, 16.0);
	constexpr double SoloExtinction = 0.02;
}

void UPerihelionAirPart::Build()
{
	Band = nullptr;
	bWasIsolated.Reset();

	// The height fog carries next to no haze of its own (the volume material holds it) and its own (non-volumetric) light stays black: it is there for the volumetric fog, in which the screens and
	// the effects light the haze. The heads' shafts are their beams' (`RigLights`).
	Haze = &NewPiece<UExponentialHeightFogComponent>(TEXT("Haze"), *this);
	Haze->SetRelativeLocation(StageSpace::Position(FVector::ZeroVector));
	Haze->SetFogDensity(TraceFogDensity);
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
		Band = &NewPiece<UStaticMeshComponent>(TEXT("HazeBand"), *this);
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
	SoloHaze = &NewPiece<ULocalFogVolumeComponent>(TEXT("HazeSolo"), *this);
	SoloHaze->SetRelativeLocation(StageSpace::Position(SoloCentre));
	SoloHaze->SetRelativeScale3D(StageSpace::Scale(SoloRadii * StageSpace::CentimetresPerMetre / (ULocalFogVolumeComponent::GetBaseVolumeSize() / 2.0)));
	SoloHaze->SetHeightFogExtinction(0.0f);
	SoloHaze->SetFogPhaseG(HazeForwardScattering);

	Collection = ShowParameters::FindCollection();
	AppliedAmount.Reset();
	AppliedMist.Reset();
	ThickenTo(static_cast<float>(StageHaze::Share()));
	StirTo(MistAmount.GetValueOnGameThread());
}

void UPerihelionAirPart::StirTo(const float Share)
{
	if (AppliedMist == Share)
	{
		return;
	}

	AppliedMist = Share;

	if (UMaterialParameterCollectionInstance* const Written = Collection ? GetWorld()->GetParameterCollectionInstance(Collection) : nullptr)
	{
		ShowParameters::SetMist(*Written, Share);
	}
}

void UPerihelionAirPart::ThickenTo(const float Amount)
{
	if (AppliedAmount == Amount)
	{
		return;
	}

	AppliedAmount = Amount;

	if (Band)
	{
		Band->SetScalarParameterValueOnMaterials(StageHaze::AmountParameter, Amount);
	}

	if (SoloHaze)
	{
		SoloHaze->SetRadialFogExtinction(static_cast<float>(SoloExtinction * Amount));
	}

	if (UMaterialParameterCollectionInstance* const Written = Collection ? GetWorld()->GetParameterCollectionInstance(Collection) : nullptr)
	{
		ShowParameters::SetHaze(*Written, Amount);
	}
}

UPerihelionAirPart::UPerihelionAirPart()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UPerihelionAirPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	ThickenTo(static_cast<float>(StageHaze::Share()));
	StirTo(MistAmount.GetValueOnGameThread());
}

void UPerihelionAirPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Air);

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
