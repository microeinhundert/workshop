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

	TAutoConsoleVariable<int32> FogShafts(
		TEXT("Perihelion.RigLights.FogShafts"), 0, TEXT("Draw the heads' shafts in the haze with the engine's volumetric fog instead of their beams: the cheaper design the beams were measured against, coarser by the fog's froxels and blind to gobos."));

	TAutoConsoleVariable<int32> ShadowedHeads(TEXT("Perihelion.RigLights.ShadowedHeads"), 16,
		TEXT("How many of the lit heads nearest the view cast ray-traced shadows (and shadow the haze); all of them where negative. MegaLights' frame time holds steady with a few shadowed lights and swings with hundreds."));

	/**
	 * How each group's heads shadow, the one place to choose it. Ray-traced shadows cost least, but the crowd stays out of ray tracing, so a ray-traced head casts no shadow of the crowd; a group
	 * whose light rakes the crowd (the apron's and the flown front truss's, from the front and above) moves to virtual shadow maps where its crowd shadows are wanted, at about 1.2 to 3.8 ms a
	 * light in the spike's measure.
	 */
	EMegaLightsShadowMethod::Type ShadowMethodFor(const EFixtureGroup Group)
	{
		switch (Group)
		{
			case EFixtureGroup::Apron:
			case EFixtureGroup::RearTruss:
			case EFixtureGroup::Rails:
			case EFixtureGroup::Ladders:
			case EFixtureGroup::BackRow:
			case EFixtureGroup::FlownFront:
			case EFixtureGroup::FlownSecond:
			case EFixtureGroup::FlownThird:
			case EFixtureGroup::FlownRear:
				return EMegaLightsShadowMethod::RayTracing;
		}

		return EMegaLightsShadowMethod::RayTracing;
	}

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

	/** Sets a light up as a moving head's: movable, in candela, under MegaLights with its group's shadows, reaching across the hall, its lens as its source. */
	void SetUpHeadLight(USpotLightComponent& Light, const EMegaLightsShadowMethod::Type ShadowMethod)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(RigLights::Reach * StageSpace::CentimetresPerMetre);
		Light.SetSourceRadius(RigLights::Photometrics::LensRadius * StageSpace::CentimetresPerMetre);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = ShadowMethod;
		// The shaft in the haze is the beam's (`RigLights::BeamMaterial`), integrated at the image's resolution; the fog's froxels would add the same light again, smeared over their cells.
		Light.SetVolumetricScatteringIntensity(0.0f);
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

	/** A hidden instance: shrunk to nothing where it stands. */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * Writes a head's beam into its instance as the beams' mesh and material take it (`RigLights::BeamDataFloats`), where it changed; says whether the transform and the data did. The cone runs
	 * from the apex to the beam's end, as wide there as the beam; the data is in the world the component stands in.
	 */
	TPair<bool, bool> StoreBeam(FTransform& Transform, const TArrayView<float> Data, const FTransform& Component, const RigLights::FHeadLight& Light, const RigLights::FHeadBeam* const Beam)
	{
		static_assert(RigLights::BeamDataFloats == 12, "A beam is its apex, axis, half angle's tangent, lens and end distances and intensity.");

		FTransform Wanted = Hidden;
		float Values[RigLights::BeamDataFloats] = {};

		if (Beam)
		{
			const double Radius = Beam->End * Beam->TanHalfAngle;
			Wanted = StageSpace::Transform(FTransform(FQuat::FindBetweenNormals(FVector::ZAxisVector, Beam->Axis), Beam->Apex, FVector(Radius, Radius, Beam->End)));

			const FVector Apex = Component.TransformPosition(StageSpace::Position(Beam->Apex));
			const FVector Axis = Component.TransformVectorNoScale(StageSpace::Direction(Beam->Axis));
			const FLinearColor Intensity = Light.Color * static_cast<float>(Light.Candelas);
			const float Written[RigLights::BeamDataFloats] = {static_cast<float>(Apex.X), static_cast<float>(Apex.Y), static_cast<float>(Apex.Z), static_cast<float>(Axis.X), static_cast<float>(Axis.Y), static_cast<float>(Axis.Z),
				static_cast<float>(Beam->TanHalfAngle), static_cast<float>(Beam->Start * StageSpace::CentimetresPerMetre), static_cast<float>(Beam->End * StageSpace::CentimetresPerMetre), Intensity.R, Intensity.G, Intensity.B};
			FMemory::Memcpy(Values, Written, sizeof(Values));
		}

		const bool bMoved = !Wanted.Equals(Transform, 0.0);
		const bool bRelit = FMemory::Memcmp(Data.GetData(), Values, sizeof(Values)) != 0;

		if (bMoved)
		{
			Transform = Wanted;
		}

		if (bRelit)
		{
			FMemory::Memcpy(Data.GetData(), Values, sizeof(Values));
		}

		return {bMoved, bRelit};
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

	/** Shines a light as a head's light says, with the intensity it carries to its pool, hiding it when the head is dark. */
	void Shine(USpotLightComponent& Light, const RigLights::FHeadLight& Head, const double PoolCandelas)
	{
		if (Light.IsVisible() != Head.bIsLit)
		{
			Light.SetVisibility(Head.bIsLit);
		}

		if (!Head.bIsLit)
		{
			return;
		}

		if (Light.Intensity != static_cast<float>(PoolCandelas))
		{
			Light.SetIntensity(static_cast<float>(PoolCandelas));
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

	Pieces.Add(Component);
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

void UPerihelionRigLightsPart::Assemble()
{
	for (USceneComponent* const Piece : Pieces)
	{
		if (Piece)
		{
			Piece->DestroyComponent();
		}
	}

	Pieces.Reset();
	Lights.Reset();
	LastStates.Reset();
	bWasIsolated.Reset();

	Bases = NewHeadsPiece(TEXT("FixtureBases"), StageAssets::FixtureBaseMesh, 0);
	Yokes = NewHeadsPiece(TEXT("FixtureYokes"), StageAssets::FixtureForkMesh, 0);
	Heads = NewHeadsPiece(TEXT("FixtureHeads"), StageAssets::FixtureBodyMesh, RigLights::LensDataFirst + RigLights::LensDataFloats);
	Beams = NewHeadsPiece(TEXT("FixtureBeams"), RigLights::BeamMesh, RigLights::BeamDataFloats);

	if (Beams)
	{
		// Light in the air: it casts nothing and stays out of the distance fields, Lumen's scene and the ray-traced one.
		Beams->SetCastShadow(false);
		Beams->SetAffectDistanceFieldLighting(false);
		Beams->SetAffectDynamicIndirectLighting(false);
		Beams->bVisibleInRayTracing = false;
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("FixtureLight%03d"), Index));
		SetUpHeadLight(Light, ShadowMethodFor(RigLayout::Fixtures()[Index].Group));
		Lights.Add(&Light);
	}

	// The solo head hangs from its bar pointing down; its spot leaves its lens .3 m below its pivot.
	const FTransform SoloHead = PropsLayout::SoloFixture() * FTransform(PropsLayout::SoloSetOrigin);
	const FVector SoloLens = SoloHead.TransformPosition(FVector(0.0, RigLights::LensDistance, 0.0));
	const FVector SoloBeam = SoloHead.TransformVectorNoScale(FVector::YAxisVector);
	SoloLight = &NewPiece<USpotLightComponent>(TEXT("SoloLight"));
	SetUpHeadLight(*SoloLight, EMegaLightsShadowMethod::RayTracing);
	SoloLight->SetRelativeLocationAndRotation(StageSpace::Position(SoloLens), StageSpace::Direction(SoloBeam).ToOrientationQuat());
	SoloLight->SetCastShadows(true);
	FFixtureState Solo;
	Solo.Dimmer = 1.0;
	Solo.Zoom = SoloZoom;
	Solo.Color = SoloColor;
	// The solo spot throws a few metres onto its own deck, so the haze takes next to nothing from it.
	const RigLights::FHeadLight SoloSpot = RigLights::LightFor(Solo);
	Shine(*SoloLight, SoloSpot, SoloSpot.Candelas);
	SoloLight->SetVisibility(false);

	ApplyFrame(FShowFrame());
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
	BeamTransforms.Init(Hidden, FixtureCount);
	BeamData.Init(0.0f, FixtureCount * RigLights::BeamDataFloats);
	NearestLit.Reserve(FixtureCount);
	bWereShadowed.Init(false, FixtureCount);
	bShadowedNow.Init(false, FixtureCount);
	bHasShown = false;
}

void UPerihelionRigLightsPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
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

		if (Beams)
		{
			Beams->SetVisibility(!Frame.Show.bIsSolo && !bDrawsFogShafts);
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

	DrawShafts();

	const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
	bool bPosesChanged = false;
	bool bLensesChanged = false;
	bool bBeamsMoved = false;
	bool bBeamsRelit = false;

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

		const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, Carrier);

		if (bTurned)
		{
			BaseTransforms[Index] = StageSpace::Transform(FTransform(Pose.Base, Pose.Pivot));
			YokeTransforms[Index] = StageSpace::Transform(FTransform(Pose.Yoke, Pose.Pivot));
			HeadTransforms[Index] = StageSpace::Transform(FTransform(Pose.Head * LensOntoAxis, Pose.Pivot));
			Lights[Index]->SetRelativeLocationAndRotation(StageSpace::Position(Pose.Lens), StageSpace::Direction(Pose.Beam).ToOrientationQuat());
			bPosesChanged = true;
		}

		const RigLights::FHeadLight Light = RigLights::LightFor(State);
		bLensesChanged |= StoreLens(TArrayView<float>(LensData).Slice(Index * RigLights::LensDataFloats, RigLights::LensDataFloats), Light.LensLight);
		const RigLights::FHeadBeam Beam = Light.bIsLit ? RigLights::BeamFor(Pose, Light) : RigLights::FHeadBeam();
		Shine(*Lights[Index], Light, Light.bIsLit ? RigLights::PoolCandelas(Light, Beam) : 0.0);

		if (Beams)
		{
			const TPair<bool, bool> Stored = StoreBeam(BeamTransforms[Index], TArrayView<float>(BeamData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats), Beams->GetComponentTransform(), Light, Light.bIsLit ? &Beam : nullptr);
			bBeamsMoved |= Stored.Key;
			bBeamsRelit |= Stored.Value;
		}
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

	if (bBeamsMoved && Beams)
	{
		Beams->BatchUpdateInstancesTransforms(0, BeamTransforms, false, !bBeamsRelit, true);
		Beams->UpdateBounds();
	}

	if (bBeamsRelit && Beams)
	{
		Beams->SetCustomData(0, FixtureCount - 1, BeamData, true);
	}

	CastShadowsNearView();
}

void UPerihelionRigLightsPart::DrawShafts()
{
	const bool bFogShafts = FogShafts.GetValueOnGameThread() != 0;

	if (bFogShafts == bDrawsFogShafts)
	{
		return;
	}

	bDrawsFogShafts = bFogShafts;

	if (Beams)
	{
		Beams->SetVisibility(!bFogShafts);
	}

	for (USpotLightComponent* const Light : Lights)
	{
		Light->SetVolumetricScatteringIntensity(bFogShafts ? 1.0f : 0.0f);
		Light->bCastVolumetricShadow = bFogShafts;
		Light->MarkRenderStateDirty();
	}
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
