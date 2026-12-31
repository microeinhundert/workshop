#include "Light/RigLightsPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/Interval.h"
#include "UObject/UObjectIterator.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "Light/FrameLight.h"
#include "Light/PerceptibleStep.h"
#include "LightReach.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the rig's light says of itself.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionLight, Log, All);

	/**
	 * Whether the volumetric fog draws the heads' shafts in place of their beams, to measure the one against the other.
	 */
	TAutoConsoleVariable<int32> FogShafts(
		TEXT("Perihelion.RigLights.FogShafts"), 0, TEXT("Draw the heads' shafts in the haze with the engine's volumetric fog instead of their beams: the cheaper design the beams were measured against, coarser by the fog's froxels and blind to gobos."));

	/**
	 * How each group's heads shadow, the one place to choose it. Ray-traced shadows cost least, but the crowd stays out
	 * of ray tracing, so a ray-traced head casts no shadow of the crowd; a group whose light rakes the crowd (the
	 * apron's and the flown front truss's, from the front and above) moves to virtual shadow maps where its crowd
	 * shadows are wanted, which was measured at about 1.2 to 3.8 ms a light.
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
			case EFixtureGroup::GapColumns:
			case EFixtureGroup::Count:
				return EMegaLightsShadowMethod::RayTracing;
		}

		return EMegaLightsShadowMethod::RayTracing;
	}

	/**
	 * The head mesh is modelled with its lens along the plan's +z; a quarter turn about
	 * x lays that onto the head's axis (+y), which the tilt then turns onto the beam.
	 */
	const FQuat LensOntoAxis(FVector::XAxisVector, FMath::DegreesToRadians(-90.0));

	/**
	 * Sets a light up as a moving head's: movable, in candela, under MegaLights
	 * with its group's shadows, reaching across the hall, its lens as its source.
	 */
	void SetUpHeadLight(USpotLightComponent& Light, const EMegaLightsShadowMethod::Type ShadowMethod)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(RigLights::Reach * StageSpace::CentimetresPerMetre);
		Light.SetSourceRadius(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = ShadowMethod;
		// The shaft in the haze is the beam's (`RigLights::BeamMaterial`), integrated at the image's resolution; the
		// fog's froxels would add the same light again, smeared over their cells.
		Light.SetVolumetricScatteringIntensity(0.0f);
		Light.bAffectTranslucentLighting = false;
		Light.CastTranslucentShadows = false;
		// No head's light shines through what stands in its way: with every head at
		// it, MegaLights' rays cost half a millisecond a frame more than with a few.
		Light.SetCastShadows(true);
	}

	/**
	 * A hidden instance: shrunk to nothing where it stands.
	 */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * Where the beams' mesh stands to fill a beam: from the apex to the beam's end, as wide there as its field.
	 */
	FTransform ConeOf(const RigLights::FHeadBeam& Beam)
	{
		const double Radius = Beam.End * Beam.TanHalfAngle;

		return StageSpace::Transform(FTransform(FQuat::FindBetweenNormals(FVector::ZAxisVector, Beam.Axis), Beam.Apex, FVector(Radius, Radius, Beam.End)));
	}

	/**
	 * Writes a head's lens into its instance as the lens glass takes it
	 * (`LensLight`), where it changed past what the eye sees; says whether it did.
	 */
	bool StoreGlow(const TArrayView<float> Data, const RigLights::FLensGlow& Glow)
	{
		static_assert(LensLight::CustomDataCount == 5, "A lens is its scattered light, its beam's half angle and its frost.");
		const float Values[LensLight::CustomDataCount] = {Glow.Scattered.R, Glow.Scattered.G, Glow.Scattered.B, static_cast<float>(Glow.FieldSine), static_cast<float>(Glow.Frost)};
		bool bIsOther = false;

		for (int32 Index = 0; Index < LensLight::CustomDataCount; ++Index)
		{
			bIsOther |= IsPerceptiblyOther(Values[Index], Data[Index]);
		}

		if (bIsOther)
		{
			FMemory::Memcpy(Data.GetData(), Values, sizeof(Values));
		}

		return bIsOther;
	}

	/**
	 * Shines a light as a head's light says, with the intensity
	 * it carries to its pool, hiding it when the head is dark.
	 */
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

		if (IsPerceptiblyOther(PoolCandelas, Light.Intensity))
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

	/**
	 * Takes a head into a range, which starts out empty: its first after its last.
	 */
	void Widen(FInt32Interval& Range, const int32 Head)
	{
		Range.Min = FMath::Min(Range.Min, Head);
		Range.Max = FMath::Max(Range.Max, Head);
	}
}

/**
 * The heads a frame changed, for each batch the heads' meshes take.
 */
struct UPerihelionRigLightsPart::FChanges
{
	/**
	 * The heads whose poses changed.
	 */
	FInt32Interval Turned = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose lenses did.
	 */
	FInt32Interval Glowing = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose beams' transforms did.
	 */
	FInt32Interval Moved = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose beams' data did.
	 */
	FInt32Interval Relit = FInt32Interval(FixtureCount, -1);
};

UInstancedStaticMeshComponent* UPerihelionRigLightsPart::NewHeadsPiece(const FName Name, const FStringView Mesh, const int32 CustomDataFloats, const FTransform& Start)
{
	TArray<FTransform> Starts;
	Starts.Init(Start, FixtureCount);
	UInstancedStaticMeshComponent* const Piece = NewInstancedPiece(Name, *this, Mesh, Starts);

	if (Piece)
	{
		Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Piece->SetNumCustomDataFloats(CustomDataFloats);
	}

	return Piece;
}

void UPerihelionRigLightsPart::Build()
{
	Lights.Reset();
	BaseTransforms.Reset();
	// The beams and the lights a build makes draw the shafts as beams: the
	// next tick sets them to the fog's where the console asks for those.
	bDrawsFogShafts = false;
	BeamMaterial = nullptr;

	Bases = NewHeadsPiece(TEXT("FixtureBases"), StageAssets::FixtureBaseMesh, 0, FTransform::Identity);
	Yokes = NewHeadsPiece(TEXT("FixtureYokes"), StageAssets::FixtureForkMesh, 0, FTransform::Identity);
	Heads = NewHeadsPiece(TEXT("FixtureHeads"), StageAssets::FixtureBodyMesh, RigLights::LensDataFloats, FTransform::Identity);
	// Every beam starts hidden, as the rig remembers it (`PrepareCaches`), so a head
	// that is dark from the first frame on, whose beam never changes, has none.
	Beams = NewHeadsPiece(TEXT("FixtureBeams"), RigLights::BeamMesh, RigLights::BeamDataFloats, Hidden);

	if (Beams)
	{
		// Light in the air: it casts nothing and stays out of the
		// distance fields, Lumen's scene and the ray-traced one.
		Beams->SetCastShadow(false);
		Beams->SetAffectDistanceFieldLighting(false);
		Beams->SetAffectDynamicIndirectLighting(false);
		Beams->bVisibleInRayTracing = false;
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("FixtureLight%03d"), Index), *this);
		SetUpHeadLight(Light, ShadowMethodFor(RigLayout::Fixtures()[Index].Group));
		Lights.Add(&Light);
	}

	// The map saves the rig as it stands before a show, by a light of its own:
	// the stage's knows no build and has the heads that changed since its last frame.
	UPerihelionFrameLight* const Dark = NewObject<UPerihelionFrameLight>();
	Dark->WorkOut(FShowFrame(), GetOwner()->GetActorTransform());
	Show(*Dark);
	ShownRevision = 0;
}

void UPerihelionRigLightsPart::PrepareCaches()
{
	if (BaseTransforms.Num() == FixtureCount)
	{
		return;
	}

	BaseTransforms.Init(FTransform::Identity, FixtureCount);
	YokeTransforms.Init(FTransform::Identity, FixtureCount);
	HeadTransforms.Init(FTransform::Identity, FixtureCount);
	BeamTransforms.Init(Hidden, FixtureCount);
	LensData.Init(0.0f, FixtureCount * RigLights::LensDataFloats);
	ShownRevision = 0;
}

void UPerihelionRigLightsPart::ShowLight(const FShowFrame& /*Frame*/, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach)
{
	Show(Light);

	if (!BeamMaterial && Beams && Light.Images())
	{
		BeamMaterial = Beams->CreateDynamicMaterialInstance(0);
		BeamMaterial->SetTextureParameterValue(FixtureOptics::ImagesParameter, Light.Images());
	}

	if (BeamMaterial)
	{
		BeamMaterial->SetTextureParameterValue(RigLights::ReachesParameter, &Reach.Texture());
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		if (Light.Heads()[Index].Light.bIsLit)
		{
			FLightRays Rays = Light.Heads()[Index].Rays;
			Rays.PassedOver = {.Component = Heads, .Instance = Index};
			Reach.Ask(Rays);
		}
	}
}

void UPerihelionRigLightsPart::Show(const UPerihelionFrameLight& Light)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, RigLights);
	PrepareCaches();
	FChanges Changes;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FShownHead& Head = Light.Heads()[Index];

		if (Head.Posed > ShownRevision)
		{
			TurnHead(Index, Head.Pose);
			Widen(Changes.Turned, Index);
		}

		if (Head.Lit > ShownRevision)
		{
			LightHead(Index, Head, Light.ProjectionOf(Index), Changes);
		}

		if (Head.Relit > ShownRevision)
		{
			Widen(Changes.Relit, Index);
		}
	}

	ShownRevision = Light.Revision();
	WriteChanges(Changes, Light.BeamData());
}

void UPerihelionRigLightsPart::TurnHead(const int32 Index, const RigLights::FHeadPose& Pose)
{
	// The light looks down the beam with its z axis on the gate's top, so its light function's image stands as the
	// head's (`FixtureOptics`); its y axis is the image's right.
	const FMatrix Axes = FRotationMatrix::MakeFromXZ(StageSpace::Direction(Pose.Beam), StageSpace::Direction(Pose.Top));
	BaseTransforms[Index] = StageSpace::Transform(FTransform(Pose.Base, Pose.Pivot));
	YokeTransforms[Index] = StageSpace::Transform(FTransform(Pose.Yoke, Pose.Pivot));
	HeadTransforms[Index] = StageSpace::Transform(FTransform(Pose.Head * LensOntoAxis, Pose.Pivot));
	Lights[Index]->SetRelativeLocationAndRotation(StageSpace::Position(Pose.Lens), Axes.ToQuat());
}

void UPerihelionRigLightsPart::LightHead(const int32 Index, const FShownHead& Head, UMaterialInterface* const Projection, FChanges& Changes)
{
	Shine(*Lights[Index], Head.Light, Head.PoolCandelas);
	Lights[Index]->SetLightFunctionMaterial(Projection);

	if (StoreGlow(TArrayView<float>(LensData).Slice(Index * RigLights::LensDataFloats, RigLights::LensDataFloats), RigLights::GlowFor(Head.State, Head.Train, Head.Light)))
	{
		Widen(Changes.Glowing, Index);
	}

	if (const FTransform Cone = Head.Light.bIsLit ? ConeOf(Head.Beam) : Hidden; !Cone.Equals(BeamTransforms[Index], 0.0))
	{
		BeamTransforms[Index] = Cone;
		Widen(Changes.Moved, Index);
	}
}

void UPerihelionRigLightsPart::WriteChanges(const FChanges& Changes, const TConstArrayView<float> BeamData)
{
	const FInt32Interval& Turned = Changes.Turned;
	const FInt32Interval& Glowing = Changes.Glowing;
	const FInt32Interval& Moved = Changes.Moved;
	const FInt32Interval& Relit = Changes.Relit;

	if (Turned.IsValid())
	{
		const TPair<UInstancedStaticMeshComponent*, const TArray<FTransform>*> Pieces[] = {{Bases.Get(), &BaseTransforms}, {Yokes.Get(), &YokeTransforms}, {Heads.Get(), &HeadTransforms}};

		for (const auto& [Piece, Transforms] : Pieces)
		{
			if (Piece)
			{
				Piece->BatchUpdateInstancesTransforms(Turned.Min, MakeArrayView(*Transforms).Slice(Turned.Min, Turned.Size() + 1), false, true, true);
				Piece->UpdateBounds();
			}
		}
	}

	if (Glowing.IsValid() && Heads)
	{
		Heads->SetCustomData(Glowing.Min, Glowing.Max, MakeArrayView(LensData).Slice(Glowing.Min * RigLights::LensDataFloats, (Glowing.Size() + 1) * RigLights::LensDataFloats), true);
	}

	if (Moved.IsValid() && Beams)
	{
		Beams->BatchUpdateInstancesTransforms(Moved.Min, MakeArrayView(BeamTransforms).Slice(Moved.Min, Moved.Size() + 1), false, !Relit.IsValid(), true);
		Beams->UpdateBounds();
	}

	if (Relit.IsValid() && Beams)
	{
		Beams->SetCustomData(Relit.Min, Relit.Max, BeamData.Slice(Relit.Min * RigLights::BeamDataFloats, (Relit.Size() + 1) * RigLights::BeamDataFloats), true);
	}
}

UPerihelionRigLightsPart::UPerihelionRigLightsPart()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UPerihelionRigLightsPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	if (Lights.Num() != FixtureCount)
	{
		return;
	}

	DrawShafts();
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
