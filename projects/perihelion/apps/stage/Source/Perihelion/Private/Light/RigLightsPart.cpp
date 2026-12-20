#include "Light/RigLightsPart.h"

#include "Bench/PartTiming.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "UObject/UObjectIterator.h"

#include "PropsLayout.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionLight, Log, All);

namespace
{
	using namespace Perihelion;

	TAutoConsoleVariable<int32> ShadowedHeads(TEXT("Perihelion.RigLights.ShadowedHeads"), 16,
		TEXT("How many of the lit heads nearest the view cast ray-traced shadows (and shadow the haze); all of them where negative. MegaLights' frame time holds steady with a few shadowed lights and swings with hundreds."));

	/** The head mesh is modelled with its lens along the plan's +z; a quarter turn about x lays that onto the head's axis (+y), which the tilt then turns onto the beam. */
	const FQuat LensOntoAxis(FVector::XAxisVector, FMath::DegreesToRadians(-90.0));

	/** The solo set's spot: the violet of the solo palette, from the solo head straight down onto its deck. */
	const FLinearColor SoloColor = FLinearColor::FromSRGBColor(FColor(0xB0, 0x48, 0xFF));

	/** The solo spot's zoom, degrees: a soft pool round the solo head's deck. */
	constexpr double SoloZoom = 24.0;

	UStaticMesh* LoadMesh(const FStringView Name)
	{
		UStaticMesh* const Mesh = LoadObject<UStaticMesh>(nullptr, *StageAssets::ObjectPath(StageAssets::MeshPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Mesh)
		{
			UE_LOGFMT(LogPerihelionLight, Warning, "The rig leaves out {Mesh}: the Generator has not written it.", FString(Name));
		}

		return Mesh;
	}

	/** Sets a light up as a moving head's: movable, in candela, under MegaLights with ray-traced shadows, reaching across the hall, its lens as its source. */
	void SetUpHeadLight(USpotLightComponent& Light)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(RigLights::Reach * StageSpace::CentimetresPerMetre);
		Light.SetSourceRadius(RigLights::LensRadius * StageSpace::CentimetresPerMetre);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = EMegaLightsShadowMethod::RayTracing;
		Light.bCastVolumetricShadow = true;
		Light.SetVolumetricScatteringIntensity(1.0f);
		Light.bAffectTranslucentLighting = false;
		Light.CastTranslucentShadows = false;
		Light.SetCastShadows(false);
	}

	/** Writes a head's lens glow into its instance's custom data as `RigLights::LensDataFirst` lays it out, where it changed; says whether it did. */
	bool StoreLens(const TArrayView<float> Data, const FLinearColor& Glow)
	{
		static_assert(RigLights::LensDataFirst == 0 && RigLights::LensDataFloats == 3, "The heads' custom data is the lens glow alone, RGB.");

		if (Data[0] == Glow.R && Data[1] == Glow.G && Data[2] == Glow.B)
		{
			return false;
		}

		Data[0] = Glow.R;
		Data[1] = Glow.G;
		Data[2] = Glow.B;
		return true;
	}

	/** Whether a head's channels are the same as before, so nothing of it needs setting. */
	bool IsSame(const FFixtureState& A, const FFixtureState& B)
	{
		return A.Pan == B.Pan && A.Tilt == B.Tilt && A.Dimmer == B.Dimmer && A.Color == B.Color && A.Zoom == B.Zoom && A.Shutter == B.Shutter;
	}

	/** Whether a rail or batten hangs as before. */
	bool IsSame(const FTrussState& A, const FTrussState& B)
	{
		return A.Height == B.Height && A.Tilt == B.Tilt && A.Travel == B.Travel;
	}

	/** Shines a light as a head's light says, hiding it when the head is dark. */
	void Shine(USpotLightComponent& Light, const RigLights::FHeadLight& Head)
	{
		if (Light.IsVisible() != Head.bIsLit)
		{
			Light.SetVisibility(Head.bIsLit);
		}

		if (!Head.bIsLit)
		{
			return;
		}

		if (Light.Intensity != static_cast<float>(Head.Candelas))
		{
			Light.SetIntensity(static_cast<float>(Head.Candelas));
		}

		if (Light.LightColor != Head.Color.ToFColor(true))
		{
			Light.SetLightColor(Head.Color);
		}

		if (Light.OuterConeAngle != static_cast<float>(Head.OuterConeDegrees) || Light.InnerConeAngle != static_cast<float>(Head.InnerConeDegrees))
		{
			Light.SetOuterConeAngle(static_cast<float>(Head.OuterConeDegrees));
			Light.SetInnerConeAngle(static_cast<float>(Head.InnerConeDegrees));
		}
	}
}

template <typename TComponent> TComponent& UPerihelionRigLightsPart::NewPiece(const FName Name)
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

UInstancedStaticMeshComponent* UPerihelionRigLightsPart::NewHeadsPiece(const FName Name, const FStringView Mesh, const int32 CustomDataFloats)
{
	UStaticMesh* const StaticMesh = LoadMesh(Mesh);

	if (!StaticMesh)
	{
		return nullptr;
	}

	UInstancedStaticMeshComponent& Piece = NewPiece<UInstancedStaticMeshComponent>(Name);
	Piece.SetStaticMesh(StaticMesh);
	Piece.SetMobility(EComponentMobility::Movable);
	Piece.SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece.SetNumCustomDataFloats(CustomDataFloats);

	TArray<FTransform> AtOrigin;
	AtOrigin.Init(FTransform::Identity, FixtureCount);
	Piece.AddInstances(AtOrigin, false);

	return &Piece;
}

void UPerihelionRigLightsPart::Build()
{
	for (USceneComponent* const Piece : PartPieces)
	{
		if (Piece)
		{
			Piece->DestroyComponent();
		}
	}

	PartPieces.Reset();
	Lights.Reset();
	LastStates.Reset();
	bWasIsolated.Reset();

	Bases = NewHeadsPiece(TEXT("FixtureBases"), StageAssets::FixtureBaseMesh, 0);
	Yokes = NewHeadsPiece(TEXT("FixtureYokes"), StageAssets::FixtureForkMesh, 0);
	Heads = NewHeadsPiece(TEXT("FixtureHeads"), StageAssets::FixtureBodyMesh, RigLights::LensDataFirst + RigLights::LensDataFloats);

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("FixtureLight%03d"), Index));
		SetUpHeadLight(Light);
		Lights.Add(&Light);
	}

	// The solo head hangs from its bar pointing down; its spot leaves its lens .3 m below its pivot.
	const FTransform SoloHead = PropsLayout::SoloFixture() * FTransform(PropsLayout::SoloSetOrigin);
	const FVector SoloLens = SoloHead.TransformPosition(FVector(0.0, RigLights::LensDistance, 0.0));
	const FVector SoloBeam = SoloHead.TransformVectorNoScale(FVector::YAxisVector);
	SoloLight = &NewPiece<USpotLightComponent>(TEXT("SoloLight"));
	SetUpHeadLight(*SoloLight);
	SoloLight->SetRelativeLocationAndRotation(StageSpace::Position(SoloLens), StageSpace::Direction(SoloBeam).ToOrientationQuat());
	SoloLight->SetCastShadows(true);
	FFixtureState Solo;
	Solo.Dimmer = 1.0;
	Solo.Zoom = SoloZoom;
	Solo.Color = SoloColor;
	Shine(*SoloLight, RigLights::LightFor(Solo));
	SoloLight->SetVisibility(false);

	ShowFrame(FShowFrame());
}

void UPerihelionRigLightsPart::PrepareCaches()
{
	if (LastStates.Num() == FixtureCount)
	{
		return;
	}

	LastStates.Init(FFixtureState(), FixtureCount);
	LastCarriers.Init(FTrussState(), FixtureCount);
	BaseTransforms.Init(FTransform::Identity, FixtureCount);
	YokeTransforms.Init(FTransform::Identity, FixtureCount);
	HeadTransforms.Init(FTransform::Identity, FixtureCount);
	LensData.Init(0.0f, FixtureCount * RigLights::LensDataFloats);
	NearestLit.Reserve(FixtureCount);
	bWereShadowed.Init(false, FixtureCount);
	bShadowedNow.Init(false, FixtureCount);
	bHasShown = false;
}

void UPerihelionRigLightsPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, RigLights);
	PrepareCaches();

	if (bWasIsolated != Frame.Show.bIsSolo)
	{
		bWasIsolated = Frame.Show.bIsSolo;
		bHasShown = false;

		for (UInstancedStaticMeshComponent* const Piece : {Bases.Get(), Yokes.Get(), Heads.Get()})
		{
			if (Piece)
			{
				Piece->SetVisibility(!Frame.Show.bIsSolo);
			}
		}

		SoloLight->SetVisibility(Frame.Show.bIsSolo);

		if (Frame.Show.bIsSolo)
		{
			for (USpotLightComponent* const Light : Lights)
			{
				Light->SetVisibility(false);
			}
		}
	}

	if (Frame.Show.bIsSolo)
	{
		return;
	}

	const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
	bool bPosesChanged = false;
	bool bLensesChanged = false;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = Fixtures[Index];
		const FFixtureState& State = Frame.Fixtures[Index];
		const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixture);
		const FTrussState CarrierNow = Carrier ? *Carrier : FTrussState();
		const bool bCarrierMoved = !IsSame(CarrierNow, LastCarriers[Index]);

		if (bHasShown && !bCarrierMoved && IsSame(State, LastStates[Index]))
		{
			continue;
		}

		const bool bTurned = !bHasShown || bCarrierMoved || State.Pan != LastStates[Index].Pan || State.Tilt != LastStates[Index].Tilt;
		LastStates[Index] = State;
		LastCarriers[Index] = CarrierNow;

		if (bTurned)
		{
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, Carrier);
			BaseTransforms[Index] = StageSpace::Transform(FTransform(Pose.Base, Pose.Pivot));
			YokeTransforms[Index] = StageSpace::Transform(FTransform(Pose.Yoke, Pose.Pivot));
			HeadTransforms[Index] = StageSpace::Transform(FTransform(Pose.Head * LensOntoAxis, Pose.Pivot));
			Lights[Index]->SetRelativeLocationAndRotation(StageSpace::Position(Pose.Lens), StageSpace::Direction(Pose.Beam).ToOrientationQuat());
			bPosesChanged = true;
		}

		const RigLights::FHeadLight Light = RigLights::LightFor(State);
		bLensesChanged |= StoreLens(TArrayView<float>(LensData).Slice(Index * RigLights::LensDataFloats, RigLights::LensDataFloats), Light.LensLight);
		Shine(*Lights[Index], Light);
	}

	bHasShown = true;

	// One batch per mesh, and the heads' render state marked dirty once whether their poses, their lenses or both changed.
	if (bPosesChanged)
	{
		for (UInstancedStaticMeshComponent* const Piece : {Bases.Get(), Yokes.Get(), Heads.Get()})
		{
			if (Piece)
			{
				const TArray<FTransform>& Transforms = Piece == Bases ? BaseTransforms : Piece == Yokes ? YokeTransforms : HeadTransforms;
				Piece->BatchUpdateInstancesTransforms(0, Transforms, false, Piece != Heads || !bLensesChanged, true);
				Piece->UpdateBounds();
			}
		}
	}

	if (bLensesChanged && Heads)
	{
		Heads->SetCustomData(0, FixtureCount - 1, LensData, true);
	}

	CastShadowsNearView();
}

void UPerihelionRigLightsPart::BeginPlay()
{
	Super::BeginPlay();

	for (TObjectIterator<USpotLightComponent> Other; Other; ++Other)
	{
		if (Other->GetOwner() != GetOwner() && Other->GetWorld() == GetWorld() && Other->IsVisible())
		{
			UE_LOGFMT(LogPerihelionLight, Display, "The rig takes the place of {Owner}'s spot light.", GetNameSafe(Other->GetOwner()));
			Other->SetVisibility(false);
		}
	}
}

void UPerihelionRigLightsPart::CastShadowsNearView()
{
	const int32 Wanted = ShadowedHeads.GetValueOnGameThread();
	const UWorld* const World = GetWorld();
	const APlayerController* const Player = World ? World->GetFirstPlayerController() : nullptr;
	const FVector View = Player && Player->PlayerCameraManager ? Player->PlayerCameraManager->GetCameraLocation() : FVector::ZeroVector;

	NearestLit.Reset();

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		if (Lights[Index]->IsVisible())
		{
			NearestLit.Emplace(FVector::DistSquared(View, Lights[Index]->GetComponentLocation()), Index);
		}
	}

	const int32 Shadowed = Wanted < 0 ? NearestLit.Num() : FMath::Min(Wanted, NearestLit.Num());

	if (Shadowed < NearestLit.Num())
	{
		NearestLit.Sort();
	}

	bShadowedNow.SetRange(0, FixtureCount, false);

	for (int32 Rank = 0; Rank < Shadowed; ++Rank)
	{
		bShadowedNow[NearestLit[Rank].Value] = true;
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		if (bWereShadowed[Index] != bShadowedNow[Index])
		{
			Lights[Index]->SetCastShadows(bShadowedNow[Index]);
			bWereShadowed[Index] = bShadowedNow[Index];
		}
	}
}
