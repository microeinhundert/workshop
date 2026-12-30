#include "Light/LasersPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/RotationMatrix.h"
#include "UObject/UObjectIterator.h"

#include "LaserBeams.h"
#include "Light/CustomData.h"
#include "LightReach.h"
#include "Motes.h"
#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Applies the lasers' switch to every stage in play.
	 */
	void ApplySwitch(IConsoleVariable* /*Variable*/)
	{
		for (TObjectIterator<UPerihelionLasersPart> Part; Part; ++Part)
		{
			if (Part->GetWorld() && Part->GetWorld()->IsGameWorld())
			{
				Part->ApplySwitch();
			}
		}
	}

	/**
	 * Whether the lasers are drawn: a switch to measure what they cost against the stage without them.
	 */
	int32 bAreLasersShown = 1;
	FAutoConsoleVariableRef LasersShownVariable(TEXT("Perihelion.Lasers.Show"), bAreLasersShown, TEXT("1 draws the lasers, 0 hides them."), FConsoleVariableDelegate::CreateStatic(&ApplySwitch));

	/**
	 * Whether the lasers keep out of the cameras: a switch to measure and
	 * to see what their zones take, against the same light with none.
	 */
	int32 bAreCamerasSpared = 1;

	/**
	 * The console's name for the cameras' switch, which the next frame the lasers show reads.
	 */
	FAutoConsoleVariableRef CameraZonesVariable(TEXT("Perihelion.Lasers.CameraZones"), bAreCamerasSpared, TEXT("1 keeps the lasers out of the views' cameras, 0 lets them through, from the next frame of the show on."));

	/**
	 * A hidden instance: shrunk to nothing where it stands.
	 */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * Sets an instance's custom data where it changed; says whether it did.
	 */
	bool Store(const TArrayView<float> Data, const TStaticArray<float, LaserBeams::InstanceDataFloats>& Values)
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

	/**
	 * A stretch of light, by its place among the frame's, as its instance's custom
	 * data in the world the component stands in (`LaserBeams::InstanceDataFloats`).
	 */
	TStaticArray<float, LaserBeams::InstanceDataFloats> DataOf(const LaserBeams::FBeamLine& Line, const int32 Place, const FTransform& Component)
	{
		const FIntPoint Run = LaserBeams::RaysOf(Line, Place).Texel;
		const FVector From = Component.TransformVectorNoScale(StageSpace::Direction(Line.FromEnd - Line.Start)) * StageSpace::CentimetresPerMetre;
		const FVector To = Component.TransformVectorNoScale(StageSpace::Direction(Line.ToEnd - Line.Start)) * StageSpace::CentimetresPerMetre;

		TStaticArray<float, LaserBeams::InstanceDataFloats> Data(InPlace, 0.0f);
		CustomData::Write(Data, LaserBeams::ApertureData, FVector3f(Component.TransformPosition(StageSpace::Position(Line.Start))));
		CustomData::Write(Data, LaserBeams::FromData, FVector3f(From.GetSafeNormal()));
		CustomData::Write(Data, LaserBeams::ToData, FVector3f(To.GetSafeNormal()));
		Data[LaserBeams::FromReachData] = static_cast<float>(From.Size());
		Data[LaserBeams::ToReachData] = static_cast<float>(To.Size());
		CustomData::Write(Data, LaserBeams::FluxData, FVector3f(Line.Flux));
		Data[LaserBeams::FirstPointData] = static_cast<float>(Line.FirstPoint);
		Data[LaserBeams::LastPointData] = static_cast<float>(Line.LastPoint);
		Data[LaserBeams::RunData] = static_cast<float>(Run.X);
		Data[LaserBeams::RunData + 1] = static_cast<float>(Run.Y);
		return Data;
	}
}

void UPerihelionLasersPart::Build()
{
	InstanceTransforms.Reset();
	InstanceData.Reset();
	Material = nullptr;

	TArray<FTransform> AllHidden;
	AllHidden.Init(Hidden, InstanceCount);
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

	ApplySwitch();
	ShowFrame(FShowFrame());
}

void UPerihelionLasersPart::ApplySwitch()
{
	if (Beams)
	{
		Beams->SetVisibility(bAreLasersShown != 0);
	}
}

TConstArrayView<LaserBeams::FBeamLine> UPerihelionLasersPart::LitLines() const
{
	return Beams && Beams->IsVisible() ? TConstArrayView<LaserBeams::FBeamLine>(Lines).Left(ShownCount) : TConstArrayView<LaserBeams::FBeamLine>();
}

void UPerihelionLasersPart::LightMotes(Motes::FMoteLights& Crossing) const
{
	const TConstArrayView<LaserBeams::FBeamLine> Lit = LitLines();

	for (int32 Index = 0; Index < Lit.Num(); ++Index)
	{
		Crossing.Take(Lit[Index], TConstArrayView<float>(InstanceData).Slice(Index * LaserBeams::InstanceDataFloats, LaserBeams::InstanceDataFloats));
	}
}

void UPerihelionLasersPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Lasers);

	if (!Beams)
	{
		return;
	}

	// The caches are not saved with the map: sized once after an assembly or a load, never again.
	if (InstanceTransforms.Num() != InstanceCount)
	{
		InstanceTransforms.Init(Hidden, InstanceCount);
		InstanceData.Init(0.0f, InstanceCount * LaserBeams::InstanceDataFloats);
		Lines.Reserve(InstanceCount);
		ShownCount = 0;
	}

	LaserBeams::LinesOf(Frame, bAreCamerasSpared != 0 ? TConstArrayView<FVector>(Frame.Cameras) : TConstArrayView<FVector>(), Lines);

	const FTransform& Component = Beams->GetComponentTransform();
	const int32 Shown = FMath::Min(Lines.Num(), InstanceCount);
	const int32 Touched = FMath::Max(Shown, ShownCount);
	bool bMoved = false;
	bool bRelit = false;

	for (int32 Index = 0; Index < Shown; ++Index)
	{
		bMoved |= Store(InstanceTransforms[Index], StageSpace::Transform(BoxAround(Lines[Index])));
		bRelit |= Store(TArrayView<float>(InstanceData).Slice(Index * LaserBeams::InstanceDataFloats, LaserBeams::InstanceDataFloats), DataOf(Lines[Index], Index, Component));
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

void UPerihelionLasersPart::ShowLight(const Perihelion::FShowFrame& /*Frame*/, UPerihelionLightReach& Reach)
{
	if (!Beams)
	{
		return;
	}

	if (!Material)
	{
		Material = Beams->CreateDynamicMaterialInstance(0);
		Material->SetTextureParameterValue(LaserBeams::ReachesParameter, &Reach.Texture());
	}

	const UInstancedStaticMeshComponent* const Housings = FindObjectFast<UInstancedStaticMeshComponent>(GetOwner(), PropsLayout::LaserProjectorsPiece);

	for (int32 Index = 0; Index < ShownCount; ++Index)
	{
		FLightRays Rays = LaserBeams::RaysOf(Lines[Index], Index);
		Rays.PassedOver = {.Component = Housings, .Instance = Lines[Index].Projector};
		Reach.Ask(Rays);
	}
}
