#include "Venue/VenuePart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "UObject/Package.h"
#include "UObject/UObjectGlobals.h"

#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "VenueLayout.h"

namespace
{
	using namespace Perihelion;
	using namespace Perihelion::VenueLayout;

	/** A Generator mesh by its name, or null where the Generator has not written it yet. */
	UStaticMesh* FindMesh(const FStringView Name)
	{
		return LoadObject<UStaticMesh>(nullptr, *StageAssets::ObjectPath(StageAssets::MeshPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	/** A rail's or flown batten's state in a frame. */
	const FTrussState& StateIn(const FShowFrame& Frame, const ECarrier Carrier, const int32 Index)
	{
		return Carrier == ECarrier::Rail ? Frame.Rails[Index] : Frame.Flown[Index];
	}

	/** A truss's transform in its carrier's frame. */
	FTransform TrussTransform(const FTruss& Truss)
	{
		return FTransform(FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(Truss.RollDegrees)), Truss.Centre);
	}
}

template <typename TComponent> TComponent& UPerihelionVenuePart::NewPiece(const FName Name, USceneComponent& Parent)
{
	AActor& Owner = *GetOwner();

	if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
	{
		if (UActorComponent* const Component = Cast<UActorComponent>(Earlier))
		{
			Component->DestroyComponent();
		}

		Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional | REN_DoNotDirty);
	}

	TComponent* const Piece = NewObject<TComponent>(&Owner, Name);
	Piece->CreationMethod = EComponentCreationMethod::UserConstructionScript;
	Piece->SetMobility(EComponentMobility::Movable);
	Piece->SetupAttachment(&Parent);
	Owner.BlueprintCreatedComponents.Add(Piece);
	Pieces.Add(Piece);

	if (Owner.GetWorld())
	{
		Piece->RegisterComponent();
	}

	return *Piece;
}

UStaticMeshComponent* UPerihelionVenuePart::NewMeshPiece(const FName Name, USceneComponent& Parent, const FStringView Mesh, const FTransform& PlanTransform)
{
	UStaticMesh* const Found = FindMesh(Mesh);

	if (!Found)
	{
		return nullptr;
	}

	UStaticMeshComponent& Piece = NewPiece<UStaticMeshComponent>(Name, Parent);
	Piece.SetStaticMesh(Found);
	Piece.bEmissiveLightSource = StageAssets::IsEmissiveLightSource(Mesh);
	Piece.SetRelativeTransform(StageSpace::Transform(PlanTransform));

	return &Piece;
}

UInstancedStaticMeshComponent* UPerihelionVenuePart::NewInstancedPiece(const FName Name, const FStringView Mesh, const TConstArrayView<FTransform> PlanTransforms)
{
	UStaticMesh* const Found = FindMesh(Mesh);

	if (!Found)
	{
		return nullptr;
	}

	TArray<FTransform> Instances;

	for (const FTransform& PlanTransform : PlanTransforms)
	{
		Instances.Add(StageSpace::Transform(PlanTransform));
	}

	UInstancedStaticMeshComponent& Piece = NewPiece<UInstancedStaticMeshComponent>(Name, *this);
	Piece.SetStaticMesh(Found);
	Piece.AddInstances(Instances, false);

	return &Piece;
}

void UPerihelionVenuePart::Assemble()
{
	for (USceneComponent* const Piece : Pieces)
	{
		if (IsValid(Piece))
		{
			Piece->DestroyComponent();
		}
	}

	Pieces.Reset();
	Roots.Reset();
	Cables = nullptr;
	Baffles = nullptr;
	CableTransforms.Reset();
	bWereWingsVisible.Reset();
	bWasIsolated.Reset();

	for (const TCHAR* const Mesh : {StageAssets::HallMesh, StageAssets::PlatformMesh, StageAssets::SteelMesh, StageAssets::FramesMesh, StageAssets::ScreensMesh})
	{
		NewMeshPiece(FName(Mesh), *this, Mesh);
	}

	Baffles = NewMeshPiece(StageAssets::BafflesMesh, *this, StageAssets::BafflesMesh);

	// The trusses that hang in the hall, one instanced piece per kind.
	TMap<FString, TArray<FTransform>> HallTrusses;

	for (const FTruss& Truss : Trusses())
	{
		if (Truss.Carrier == ECarrier::Fixed)
		{
			HallTrusses.FindOrAdd(StageAssets::TrussMesh(Truss.Type)).Add(TrussTransform(Truss));
		}
	}

	for (const TPair<FString, TArray<FTransform>>& Kind : HallTrusses)
	{
		NewInstancedPiece(FName(Kind.Key), Kind.Key, Kind.Value);
	}

	TArray<FTransform> Placements;

	for (const FPaCabinet& Cabinet : PaCabinets())
	{
		Placements.Add(FTransform(FQuat(FVector::XAxisVector, FMath::DegreesToRadians(Cabinet.TiltDegrees)), Cabinet.Centre));
	}

	NewInstancedPiece(StageAssets::PaCabinetMesh, StageAssets::PaCabinetMesh, Placements);

	Placements.Reset();

	for (const double X : PaArrays())
	{
		Placements.Add(FTransform(FVector(X, 0.0, 0.0)));
	}

	NewInstancedPiece(StageAssets::PaRiggingMesh, StageAssets::PaRiggingMesh, Placements);

	Placements.Reset();

	for (const double X : RoofGirders())
	{
		Placements.Add(FTransform(FVector(X, RoofHeight, HallMiddle)));
	}

	NewInstancedPiece(StageAssets::RoofGirderMesh, StageAssets::RoofGirderMesh, Placements);

	Placements.Reset();

	for (const FVector& Centre : RoofBraces())
	{
		Placements.Add(FTransform(Centre));
	}

	NewInstancedPiece(StageAssets::RoofBraceMesh, StageAssets::RoofBraceMesh, Placements);

	// The columns are modelled on the stage-right wall; stage left's are the same turned about the vertical.
	Placements.Reset();

	for (const double Z : WallColumns())
	{
		Placements.Add(FTransform(FVector(0.0, 0.0, Z)));
		Placements.Add(FTransform(FQuat(FVector::YAxisVector, UE_DOUBLE_PI), FVector(0.0, 0.0, Z)));
	}

	NewInstancedPiece(StageAssets::WallColumnMesh, StageAssets::WallColumnMesh, Placements);

	// The moving roots, each at its rest until the show poses it.
	const auto NewRoot = [this](const FString& Name, const FTruss& Truss, const TCHAR* Frame, const TCHAR* Screen) {
		USceneComponent& Root = NewPiece<USceneComponent>(FName(Name), *this);
		Root.SetRelativeTransform(StageSpace::Transform(RigLayout::CarrierTransform(Truss.Carrier, Truss.CarrierIndex, RigLayout::RestState(Truss.Carrier, Truss.CarrierIndex))));
		Roots.Add(&Root);

		NewMeshPiece(FName(Name + TEXT("Truss")), Root, StageAssets::TrussMesh(Truss.Type), TrussTransform(Truss));
		NewMeshPiece(FName(Name + TEXT("Frame")), Root, Frame);
		NewMeshPiece(FName(Name + TEXT("Screen")), Root, Screen);
	};

	for (const FTruss& Truss : Trusses())
	{
		if (Truss.Carrier == ECarrier::Rail)
		{
			NewRoot(FString::Printf(TEXT("Rail%d"), Truss.CarrierIndex), Truss, StageAssets::RailStripMesh, StageAssets::RailScreenMesh);
		}
	}

	for (const FTruss& Truss : Trusses())
	{
		if (Truss.Carrier == ECarrier::FlownBatten)
		{
			NewRoot(FString::Printf(TEXT("Flown%d"), Truss.CarrierIndex), Truss, StageAssets::BattenMesh, StageAssets::BattenScreenMesh);
		}
	}

	Placements.Reset();

	for (const FHoist& Hoist : Hoists())
	{
		Placements.Add(CableTransform(Hoist, RigLayout::RestState(Hoist.Carrier, Hoist.CarrierIndex)));
	}

	Cables = NewInstancedPiece(StageAssets::CableMesh, StageAssets::CableMesh, Placements);
	CableTransforms.SetNum(Placements.Num());

	if (Baffles)
	{
		Baffles->SetVisibility(false);
	}
}

void UPerihelionVenuePart::ApplyFrame(const FShowFrame& Frame)
{
	if (Roots.Num() != RailCount + FlownBattenCount)
	{
		return;
	}

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		Roots[Rail]->SetRelativeTransform(StageSpace::Transform(RigLayout::CarrierTransform(ECarrier::Rail, Rail, Frame.Rails[Rail])));
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		Roots[RailCount + Batten]->SetRelativeTransform(StageSpace::Transform(RigLayout::CarrierTransform(ECarrier::FlownBatten, Batten, Frame.Flown[Batten])));
	}

	if (Cables)
	{
		const TConstArrayView<FHoist> AllHoists = Hoists();

		for (int32 Hoist = 0; Hoist < AllHoists.Num(); ++Hoist)
		{
			CableTransforms[Hoist] = StageSpace::Transform(CableTransform(AllHoists[Hoist], StateIn(Frame, AllHoists[Hoist].Carrier, AllHoists[Hoist].CarrierIndex)));
		}

		Cables->BatchUpdateInstancesTransforms(0, CableTransforms, false, true, true);
	}

	if (!bWasIsolated.IsSet() || *bWasIsolated != Frame.Show.bIsSolo)
	{
		bWasIsolated = Frame.Show.bIsSolo;
		bWereWingsVisible.Reset();
		SetVisibility(!Frame.Show.bIsSolo, true);
	}

	if (Baffles && (!bWereWingsVisible.IsSet() || *bWereWingsVisible != Frame.Show.bAreBafflesFlownIn))
	{
		bWereWingsVisible = Frame.Show.bAreBafflesFlownIn;
		Baffles->SetVisibility(Frame.Show.bAreBafflesFlownIn && !Frame.Show.bIsSolo);
	}
}
