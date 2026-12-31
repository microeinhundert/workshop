#include "Light/LasersPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/RotationMatrix.h"

#include "LaserBeams.h"
#include "Light/FrameLight.h"
#include "LightReach.h"
#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * A hidden instance: shrunk to nothing where it stands.
	 */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * Sets an instance's custom data where it changed; says whether it did.
	 */
	bool Store(const TArrayView<float> Data, const TConstArrayView<float> Values)
	{
		if (FMemory::Memcmp(Data.GetData(), Values.GetData(), Data.NumBytes()) == 0)
		{
			return false;
		}

		FMemory::Memcpy(Data.GetData(), Values.GetData(), Data.NumBytes());
		return true;
	}

	/**
	 * Sets an instance's transform where it changed; says whether it did.
	 */
	bool Store(FTransform& Stored, const FTransform& Transform)
	{
		if (Transform.Equals(Stored, 0.0))
		{
			return false;
		}

		Stored = Transform;
		return true;
	}

	/**
	 * The box that holds a stretch of light with room to spare, in the stage plan: its +z runs down the
	 * stretch's middle from behind the aperture to past its farther end, and its x spans the wedge.
	 */
	FTransform BoxAround(const LaserBeams::FBeamLine& Line)
	{
		const FVector From = Line.FromEnd - Line.Start;
		const FVector To = Line.ToEnd - Line.Start;
		const FVector Middle = (From.GetSafeNormal() + To.GetSafeNormal()).GetSafeNormal();
		const FVector Across = (To - From).GetSafeNormal();
		const FVector Side = (Across - Across.Dot(Middle) * Middle).GetSafeNormal();
		const FQuat Turn = Side.IsNearlyZero() ? FQuat::FindBetweenNormals(FVector::ZAxisVector, Middle) : FRotationMatrix::MakeFromZX(Middle, Side).ToQuat();

		const double HalfWidth = FMath::Max(FMath::Abs(From.Dot(Side)), FMath::Abs(To.Dot(Side))) + LaserBeams::BoxMargin;
		const double Length = FMath::Max(From.Dot(Middle), To.Dot(Middle)) + 2.0 * LaserBeams::BoxMargin;

		return FTransform(Turn, Line.Start - LaserBeams::BoxMargin * Middle, FVector(HalfWidth, LaserBeams::BoxMargin, Length));
	}
}

void UPerihelionLasersPart::Build()
{
	constexpr int32 Count = UPerihelionFrameLight::MostLaserLines;
	InstanceTransforms.Reset();
	InstanceData.Reset();
	Material = nullptr;

	TArray<FTransform> AllHidden;
	AllHidden.Init(Hidden, Count);
	Beams = NewInstancedPiece(TEXT("LaserBeams"), *this, LaserBeams::BeamMesh, AllHidden);

	if (!Beams)
	{
		return;
	}

	// Light in the air: it casts nothing and stays out of the distance fields, Lumen's scene and the ray-traced one.
	Beams->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Beams->SetCastShadow(false);
	Beams->SetAffectDistanceFieldLighting(false);
	Beams->SetAffectDynamicIndirectLighting(false);
	Beams->bVisibleInRayTracing = false;
	Beams->SetNumCustomDataFloats(LaserBeams::InstanceDataFloats);
}

void UPerihelionLasersPart::ShowLight(const FShowFrame& /*Frame*/, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach)
{
	if (!Beams)
	{
		return;
	}

	Show(Light);

	if (!Material)
	{
		Material = Beams->CreateDynamicMaterialInstance(0);
		Material->SetTextureParameterValue(LaserBeams::ReachesParameter, &Reach.Texture());
	}

	const UInstancedStaticMeshComponent* const Housings = FindObjectFast<UInstancedStaticMeshComponent>(GetOwner(), PropsLayout::LaserProjectorsPiece);

	for (int32 Index = 0; Index < Light.LaserLines().Num(); ++Index)
	{
		FLightRays Rays = Light.LaserRays()[Index];
		Rays.PassedOver = {.Component = Housings, .Instance = Light.LaserLines()[Index].Projector};
		Reach.Ask(Rays);
	}
}

void UPerihelionLasersPart::Show(const UPerihelionFrameLight& Light)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Lasers);
	constexpr int32 Count = UPerihelionFrameLight::MostLaserLines;

	// The caches are not saved with the map: sized once after an assembly or a load, never again.
	if (InstanceTransforms.Num() != Count)
	{
		InstanceTransforms.Init(Hidden, Count);
		InstanceData.Init(0.0f, Count * LaserBeams::InstanceDataFloats);
		ShownCount = 0;
	}

	const TConstArrayView<LaserBeams::FBeamLine> Lines = Light.LaserLines();
	const int32 Shown = Lines.Num();
	const int32 Touched = FMath::Max(Shown, ShownCount);
	bool bMoved = false;
	bool bRelit = false;

	for (int32 Index = 0; Index < Shown; ++Index)
	{
		const int32 First = Index * LaserBeams::InstanceDataFloats;
		bMoved |= Store(InstanceTransforms[Index], StageSpace::Transform(BoxAround(Lines[Index])));
		bRelit |= Store(MakeArrayView(InstanceData).Slice(First, LaserBeams::InstanceDataFloats), Light.LaserData().Slice(First, LaserBeams::InstanceDataFloats));
	}

	for (int32 Index = Shown; Index < Touched; ++Index)
	{
		bMoved |= Store(InstanceTransforms[Index], Hidden);
	}

	ShownCount = Shown;

	// One batch each over the instances in use, the render state
	// marked dirty once, and the bounds following the beams' reach.
	if (bMoved)
	{
		Beams->BatchUpdateInstancesTransforms(0, TConstArrayView<FTransform>(InstanceTransforms).Left(Touched), false, !bRelit, true);
		Beams->UpdateBounds();
	}

	if (bRelit)
	{
		Beams->SetCustomData(0, Shown - 1, TConstArrayView<float>(InstanceData).Left(Shown * LaserBeams::InstanceDataFloats), true);
	}
}
