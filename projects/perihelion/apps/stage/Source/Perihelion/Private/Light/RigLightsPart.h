#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "StagePart.h"

#include "RigLightsPart.generated.h"

class UInstancedStaticMeshComponent;
class USpotLightComponent;

/**
 * The rig's moving heads and their light: the 384 heads posed on their mounts (base, yoke turned by pan, head turned by tilt, each an instanced Nanite mesh), one movable spot light under MegaLights
 * leaving each head's lens along its beam, and each lens lit with its beam's colour and output through the head's per-instance custom data. A dark head's light is hidden. Which lights cast
 * ray-traced shadows is `Perihelion.RigLights.ShadowedHeads`: the lit heads nearest the view.
 *
 * A frame sets only what changed: a head whose channels and carrier are as before sets nothing, a moved head its three instances and its light's transform, and each mesh takes one batch with its
 * render state marked dirty once; the caches are sized once, so no frame allocates. Game thread per frame, measured with the show playing at 2560 x 1440 (`PerihelionParts/RigLights` of a CSV
 * profile, 1,146 frames): 0.020 ms median, 0.025 ms at the 99th percentile.
 */
UCLASS()
class UPerihelionRigLightsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void Build() override;

	/** Reads `Fixtures`, `Rails`, `Flown` and `Show.bIsSolo`. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/** The rig lights the stage: a spot light another actor of the map placed as a stand-in for it is turned off. */
	virtual void BeginPlay() override;

private:
	/** Creates a component of the part, attached to the part, replacing one an earlier assembly left under the same name. */
	template <typename TComponent> TComponent& NewPiece(FName Name);

	/** An instanced piece showing a Generator mesh, one instance per head at the plan's origin; null where the mesh has not been generated. */
	UInstancedStaticMeshComponent* NewHeadsPiece(FName Name, FStringView Mesh, int32 CustomDataFloats);

	/** Sizes the caches of the last frame once, after an assembly or a load (they are not saved with the map), so no frame allocates. */
	void PrepareCaches();

	/** The lights' shadows: the lit heads nearest the view cast them, as many as `Perihelion.RigLights.ShadowedHeads` says (all where it is negative). */
	void CastShadowsNearView();

	/** The bases, yokes and heads, one instance per head in `RigLayout::Fixtures()` order. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bases;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Yokes;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Heads;

	/** The heads' lights, in `RigLayout::Fixtures()` order. */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/** The solo set's spot, which lights the solo view's head from its own fixture. */
	UPROPERTY()
	TObjectPtr<USpotLightComponent> SoloLight;

	/** Every component the part created, so the next assembly can replace them. */
	UPROPERTY()
	TArray<TObjectPtr<USceneComponent>> PartPieces;

	/** Each head's channels and carrier as last shown, so a head whose state did not change sets nothing. */
	TArray<Perihelion::FFixtureState> LastStates;
	TArray<Perihelion::FTrussState> LastCarriers;

	/** Whether the caches hold a frame shown since the last assembly, load or change of view. */
	bool bHasShown = false;

	/** The instances' transforms and the lenses' custom data of the last frame, kept so a frame allocates nothing. */
	TArray<FTransform> BaseTransforms;
	TArray<FTransform> YokeTransforms;
	TArray<FTransform> HeadTransforms;
	TArray<float> LensData;

	/** The lit heads by their squared distance from the view, refilled each frame in its reserved space. */
	TArray<TPair<double, int32>> NearestLit;

	/** Whether each light cast shadows in the last frame and should in this one, so a frame changes only what the view changed. */
	TBitArray<> bWereShadowed;
	TBitArray<> bShadowedNow;

	/** Whether the rig was hidden for the solo view in the last frame. */
	TOptional<bool> bWasIsolated;
};
