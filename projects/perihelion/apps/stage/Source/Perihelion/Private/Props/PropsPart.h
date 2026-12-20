#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "PropsPart.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMesh;

/**
 * The stage's hardware: the fixtures' mounts (base pads, clamps, the ladders' steel and masts), the front of the stage, the booth set, the effect devices and the solo view's set, each a
 * Nanite mesh of the props' Generator step placed by `PropsLayout`, a repeated piece instanced. The clamps on the rails and flown battens move with them; the solo set shows only while the
 * show is isolated, and the stage's props only while it is not.
 */
UCLASS()
class UPerihelionPropsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void Assemble() override;

	virtual void ApplyFrame(const Perihelion::FShowFrame& Frame) override;

	virtual void BeginPlay() override;

private:
	/** Adds a scene component under a parent at a placement in the stage plan's frame. */
	USceneComponent& AddRoot(FName Name, USceneComponent& Parent, const FTransform& Placement);

	/** Adds the instances of a mesh under a parent, each at a placement in the stage plan's frame relative to the parent; none where the mesh is missing. */
	UInstancedStaticMeshComponent* AddInstances(FName Name, USceneComponent& Parent, const FString& Mesh, TConstArrayView<FTransform> Placements);

	/** Adds one mesh under a parent at a placement in the stage plan's frame. */
	void AddMesh(FName Name, USceneComponent& Parent, const FString& Mesh, const FTransform& Placement);

	/** Adds the fixtures themselves at rest, for a look at the props before the light's part poses them (`-PropsPreviewFixtures`). */
	void AddPreviewFixtures();

	/** Registers a component built at runtime or in construction, and records it so the next `Assemble` removes it. */
	void Register(USceneComponent& Component, USceneComponent& Parent);

	/** Everything the last `Assemble` built, which the next removes. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> Built;

	/** The stage's props, hidden while the show is isolated. */
	UPROPERTY()
	TObjectPtr<USceneComponent> StageRoot;

	/** The solo view's set, shown only while the show is isolated. */
	UPROPERTY()
	TObjectPtr<USceneComponent> SoloRoot;

	/** The frames that carry the clamps of each rail, which the show moves. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> RailRoots;

	/** The frames that carry the clamps of each flown batten, which the show flies. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> BattenRoots;

	/** Whether the solo set shows. */
	bool bShowsSolo = false;
};
