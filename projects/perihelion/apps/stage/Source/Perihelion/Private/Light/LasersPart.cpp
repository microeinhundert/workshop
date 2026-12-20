#include "Light/LasersPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Logging/StructuredLog.h"

#include "LaserBeams.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionLasers, Log, All);

namespace
{
	using namespace Perihelion;

	/** A hidden instance: shrunk to nothing where it stands. */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/** Sets an instance's custom data where it changed; says whether it did. */
	bool Store(float* const Data, const FLinearColor& Flux, const FVector& Along, const float Kind)
	{
		const float Values[LaserBeams::InstanceDataFloats] = {Flux.R, Flux.G, Flux.B, static_cast<float>(Along.X), static_cast<float>(Along.Y), static_cast<float>(Along.Z), Kind};

		if (FMemory::Memcmp(Data, Values, sizeof(Values)) == 0)
		{
			return false;
		}

		FMemory::Memcpy(Data, Values, sizeof(Values));
		return true;
	}

	/** Sets an instance's transform where it changed; says whether it did. */
	bool Store(FTransform& Stored, const FTransform& Transform)
	{
		if (Transform.Equals(Stored, 0.0))
		{
			return false;
		}

		Stored = Transform;
		return true;
	}
}

void UPerihelionLasersPart::Assemble()
{
	if (Beams)
	{
		Beams->DestroyComponent();
		Beams = nullptr;
	}

	InstanceTransforms.Reset();
	InstanceData.Reset();

	UStaticMesh* const Mesh = LoadObject<UStaticMesh>(nullptr, *StageAssets::ObjectPath(StageAssets::MeshPath(LaserBeams::BeamMesh)), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Mesh)
	{
		UE_LOGFMT(LogPerihelionLasers, Warning, "The lasers leave out their beams: the Generator has not written {Mesh}.", LaserBeams::BeamMesh);
		return;
	}

	AActor& Owner = *GetOwner();
	const FName Name(TEXT("LaserBeams"));

	if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
	{
		Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
	}

	Beams = NewObject<UInstancedStaticMeshComponent>(&Owner, Name);
	Beams->CreationMethod = EComponentCreationMethod::Instance;
	Beams->SetupAttachment(this);
	Owner.AddInstanceComponent(Beams);
	Beams->SetStaticMesh(Mesh);
	Beams->SetMobility(EComponentMobility::Movable);
	Beams->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Beams->SetCastShadow(false);
	Beams->SetNumCustomDataFloats(LaserBeams::InstanceDataFloats);

	TArray<FTransform> AllHidden;
	AllHidden.Init(Hidden, InstanceCount);
	Beams->AddInstances(AllHidden, false);

	if (Owner.GetWorld())
	{
		Beams->RegisterComponent();
	}

	ApplyFrame(FShowFrame());
}

void UPerihelionLasersPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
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
	}

	bool bMoved = false;
	bool bRelit = false;

	for (int32 Index = 0; Index < LaserBeamCount; ++Index)
	{
		const LaserBeams::FBeamLine Line = LaserBeams::LineOf(Frame, Index);
		const bool bShows = Line.bIsLit && !Frame.Show.bIsSolo;
		const FVector Span = Line.End - Line.Start;
		const FVector PlanAlong = Span.GetSafeNormal();
		const FQuat Rotation = bShows ? FQuat::FindBetweenNormals(FVector::ZAxisVector, PlanAlong) : FQuat::Identity;
		const FVector Along = StageSpace::Direction(PlanAlong);

		// The beam runs from the aperture to the hall; its spot is a short drum where it lands, centred on the surface.
		const FVector BeamSize = bShows ? FVector(LaserBeams::BeamRadius, LaserBeams::BeamRadius, Span.Length()) : FVector::ZeroVector;
		const FVector SpotSize = bShows ? FVector(LaserBeams::SpotRadius, LaserBeams::SpotRadius, 2.0 * LaserBeams::SpotRadius) : FVector::ZeroVector;
		const FVector SpotStart = Line.End - LaserBeams::SpotRadius * PlanAlong;

		bMoved |= Store(InstanceTransforms[Index], StageSpace::Transform(FTransform(Rotation, Line.Start, BeamSize)));
		bMoved |= Store(InstanceTransforms[LaserBeamCount + Index], StageSpace::Transform(FTransform(Rotation, SpotStart, SpotSize)));
		bRelit |= Store(&InstanceData[Index * LaserBeams::InstanceDataFloats], Line.Flux, Along, 0.0f);
		bRelit |= Store(&InstanceData[(LaserBeamCount + Index) * LaserBeams::InstanceDataFloats], Line.Flux, Along, 1.0f);
	}

	// One batch each, the render state marked dirty once, and the bounds following the beams' reach.
	if (bMoved)
	{
		Beams->BatchUpdateInstancesTransforms(0, InstanceTransforms, false, !bRelit, true);
		Beams->UpdateBounds();
	}

	if (bRelit)
	{
		Beams->SetCustomData(0, InstanceCount - 1, InstanceData, true);
	}
}
