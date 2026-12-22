#include "StagePart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "UObject/Package.h"
#include "UObject/UObjectGlobals.h"

#include "LightReach.h"
#include "PerihelionStage.h"
#include "StageAssets.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionStagePart, Log, All);

void UPerihelionStagePart::Assemble()
{
	for (USceneComponent* const Piece : Pieces)
	{
		if (IsValid(Piece))
		{
			Piece->DestroyComponent();
		}
	}

	Pieces.Reset();
	Build();
}

void UPerihelionStagePart::BeginPlay()
{
	Super::BeginPlay();

	if (HasAnyFlags(RF_WasLoaded))
	{
		const double Started = FPlatformTime::Seconds();
		Assemble();
		UE_LOGFMT(LogPerihelionStagePart, Log, "{Part} built its pieces again from the code in {Milliseconds} ms, in place of those the map saved.", GetName(), FMath::RoundToInt((FPlatformTime::Seconds() - Started) * 1000.0));
	}
}

void UPerihelionStagePart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
}

void UPerihelionStagePart::ShowLight(const Perihelion::FShowFrame& /*Frame*/, UPerihelionLightReach& /*Reach*/)
{
}

UStaticMesh* UPerihelionStagePart::FindMesh(const FStringView Name) const
{
	UStaticMesh* const Mesh = LoadObject<UStaticMesh>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MeshPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Mesh)
	{
		UE_LOGFMT(LogPerihelionStagePart, Warning, "{Part} leaves out {Mesh}: the Generator has not written it (npm run unreal:generate).", GetName(), Name);
	}

	return Mesh;
}

USceneComponent& UPerihelionStagePart::NewRoot(const FName Name, USceneComponent& Parent, const FTransform& PlanTransform)
{
	USceneComponent& Root = NewPiece<USceneComponent>(Name, Parent);
	Root.SetRelativeTransform(Perihelion::StageSpace::Transform(PlanTransform));

	return Root;
}

UStaticMeshComponent* UPerihelionStagePart::NewMeshPiece(const FName Name, USceneComponent& Parent, const FStringView Mesh, const FTransform& PlanTransform)
{
	UStaticMesh* const Found = FindMesh(Mesh);

	if (!Found)
	{
		return nullptr;
	}

	UStaticMeshComponent& Piece = NewPiece<UStaticMeshComponent>(Name, Parent);
	Piece.SetStaticMesh(Found);
	Piece.bEmissiveLightSource = Perihelion::StageAssets::IsEmissiveLightSource(Mesh);
	Piece.SetRelativeTransform(Perihelion::StageSpace::Transform(PlanTransform));

	return &Piece;
}

UInstancedStaticMeshComponent* UPerihelionStagePart::NewInstancedPiece(const FName Name, USceneComponent& Parent, const FStringView Mesh, const TConstArrayView<FTransform> PlanTransforms)
{
	UStaticMesh* const Found = FindMesh(Mesh);

	if (!Found)
	{
		return nullptr;
	}

	TArray<FTransform> Instances;
	Instances.Reserve(PlanTransforms.Num());

	for (const FTransform& PlanTransform : PlanTransforms)
	{
		Instances.Add(Perihelion::StageSpace::Transform(PlanTransform));
	}

	UInstancedStaticMeshComponent& Piece = NewPiece<UInstancedStaticMeshComponent>(Name, Parent);
	Piece.SetStaticMesh(Found);
	Piece.bEmissiveLightSource = Perihelion::StageAssets::IsEmissiveLightSource(Mesh);
	Piece.AddInstances(Instances, false);

	return &Piece;
}

USceneComponent& UPerihelionStagePart::Carrier(const Perihelion::ECarrier Carrier, const int32 Index) const
{
	return CastChecked<APerihelionStage>(GetOwner())->Carrier(Carrier, Index);
}

USceneComponent& UPerihelionStagePart::NewPieceOf(UClass* const Class, const FName Name, USceneComponent& Parent)
{
	AActor& Owner = *GetOwner();

	// A rebuild keeps the names Remote Control reaches the pieces by, so the earlier piece of a name moves out of the way first.
	if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
	{
		if (UActorComponent* const Component = Cast<UActorComponent>(Earlier))
		{
			Component->DestroyComponent();
		}

		Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional | REN_DoNotDirty);
	}

	USceneComponent* const Piece = NewObject<USceneComponent>(&Owner, Class, Name);
	// Made by the stage's construction, so the editor removes it itself before it runs the construction again.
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
