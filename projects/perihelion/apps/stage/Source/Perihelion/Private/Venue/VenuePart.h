#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "VenuePart.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMesh;
class UStaticMeshComponent;

/**
 * The venue: the hall, its roof and its rig's structure, placed from the design sheet (`VenueLayout`). Everything stands still but the seven rails and the 20 flown battens, which move as the show
 * poses them, the 54 hoist cables, which follow them from their pins to their anchors, and the wing baffles, which show only while the show asks for them.
 */
UCLASS()
class UPerihelionVenuePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void Assemble() override;

	/** Reads `Rails`, `Flown`, `Show.bAreWingsVisible` and `Show.bIsIsolated`. */
	virtual void ApplyFrame(const Perihelion::FShowFrame& Frame) override;

private:
	/** Creates a component of the part, attached to `Parent`, replacing one an earlier assembly left under the same name. */
	template <typename TComponent> TComponent& NewPiece(const FName Name, USceneComponent& Parent);

	/** A mesh piece showing a Generator mesh at a transform of the stage plan; null where the mesh has not been generated. */
	UStaticMeshComponent* NewMeshPiece(FName Name, USceneComponent& Parent, FStringView Mesh, const FTransform& PlanTransform = FTransform::Identity);

	/** An instanced piece showing a Generator mesh at transforms of the stage plan; null where the mesh has not been generated. */
	UInstancedStaticMeshComponent* NewInstancedPiece(FName Name, FStringView Mesh, TConstArrayView<FTransform> PlanTransforms);

	/** The rails' and the flown battens' roots, rails first, each carrying its truss, its frame and its screen. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> Roots;

	/** The hoist cables, one instance per hoist in `VenueLayout::Hoists()` order. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Cables;

	/** The wing baffles. */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Baffles;

	/** Every component the part created, so the next assembly can replace them. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> Pieces;

	/** The cables' transforms of the last frame, kept between frames so a frame allocates nothing. */
	TArray<FTransform> CableTransforms;

	/** The visibility the last frame left, so a frame changes it only when the show does. */
	TOptional<bool> bWereWingsVisible;
	TOptional<bool> bWasIsolated;
};
