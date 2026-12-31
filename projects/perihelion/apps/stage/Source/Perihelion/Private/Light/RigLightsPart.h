#pragma once

#include "CoreMinimal.h"

#include "RigLights.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "RigLightsPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class USpotLightComponent;

namespace Perihelion
{
	struct FShownHead;
}

/**
 * The rig's moving heads and their light: the rig's heads (`FixtureCount`) posed on their mounts (base, yoke turned by
 * pan, head turned by tilt, each an instanced Nanite mesh), one movable spot light under MegaLights leaving each head's
 * lens along its beam, and its shaft in the haze and the light leaving its lens drawn by an instanced cone with the
 * beams' material (`RigLights::BeamMaterial`). A dark head's light is hidden and its beam shrunk to nothing. Every
 * head's light casts ray-traced shadows, and its shaft ends at the same solid things (`UPerihelionLightReach`).
 *
 * What a head shows is the frame's light (`UPerihelionFrameLight`): its spot light projects its image through the light
 * function of the image's tile, and its beam reads the tile.
 *
 * A frame sets only what changed, by the light's own revisions: a moved head its three instances and its light's
 * transform, a light's intensity only past a step the eye could see, and each mesh takes one batch of the range of
 * instances that changed with its render state marked dirty once; the caches are sized once, so no frame allocates.
 * What a frame takes on the game thread is `PerihelionParts/RigLights` of a CSV profile.
 */
UCLASS()
class UPerihelionRigLightsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lets the part tick, for what follows the view and the console.
	 */
	UPerihelionRigLightsPart();

	/**
	 * Poses and lights the heads that changed and asks where each lit head's
	 * beam ends: its shaft stops at the first solid thing and runs on beside it.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach) override;

	/**
	 * What follows the console rather than the show, each tick: which design draws the shafts.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * The rig lights the stage: a spot light another actor of the map placed as a stand-in for it is turned off.
	 */
	void BeginPlay() override;

protected:
	/**
	 * Makes the heads' instanced meshes, their beams and their lights. The heads on rails and
	 * flown battens are posed from their carriers' states in the part's own frame rather than hung
	 * from the carriers' roots, so each mesh stays one instanced component for the whole rig.
	 */
	void Build() override;

private:
	struct FChanges;

	/**
	 * An instanced piece showing a Generator mesh, one instance per head, each at the transform it starts from until a
	 * frame poses it; null where the mesh has not been generated.
	 */
	UInstancedStaticMeshComponent* NewHeadsPiece(FName Name, FStringView Mesh, int32 CustomDataFloats, const FTransform& Start);

	/**
	 * Sizes the caches of the last frame once, after an assembly or a
	 * load (they are not saved with the map), so no frame allocates.
	 */
	void PrepareCaches();

	/**
	 * Shows the heads that changed since the last light shown.
	 */
	void Show(const UPerihelionFrameLight& Light);

	/**
	 * Turns a head to its pose: its base, its yoke and itself, and its light.
	 */
	void TurnHead(int32 Index, const Perihelion::RigLights::FHeadPose& Pose);

	/**
	 * Lights a posed head: its spot light with what projects its image, its lens and its beam's cone.
	 */
	void LightHead(int32 Index, const Perihelion::FShownHead& Head, UMaterialInterface* Projection, FChanges& Changes);

	/**
	 * Hands the meshes what changed: one batch per mesh over the
	 * range of heads that did, each render state marked dirty once.
	 */
	void WriteChanges(const FChanges& Changes, TConstArrayView<float> BeamData);

	/**
	 * Draws the shafts in the haze as `Perihelion.RigLights.FogShafts` says, where
	 * it changed: the beams, or the lights' own scattering in the volumetric fog.
	 */
	void DrawShafts();

	/**
	 * The heads' bases, one instance per head in `RigLayout::Fixtures()` order.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bases;

	/**
	 * The heads' yokes, which the pan turns, in the same order.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Yokes;

	/**
	 * The heads themselves, which the tilt turns in their yokes, in the same order.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Heads;

	/**
	 * The heads' beams in the haze, one instance per head in
	 * `RigLayout::Fixtures()` order, a dark head's shrunk to nothing.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Beams;

	/**
	 * The heads' lights, in `RigLayout::Fixtures()` order.
	 */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/**
	 * The revision of the light last shown (`UPerihelionFrameLight::Revision`), 0 where every head is still to be set.
	 */
	uint32 ShownRevision = 0;

	/**
	 * Whether the shafts are the volumetric fog's rather than the beams' (`Perihelion.RigLights.FogShafts`).
	 */
	bool bDrawsFogShafts = false;

	/**
	 * The bases' transforms of the last frame, kept so a frame allocates nothing.
	 */
	TArray<FTransform> BaseTransforms;

	/**
	 * The yokes' transforms of the last frame.
	 */
	TArray<FTransform> YokeTransforms;

	/**
	 * The heads' transforms of the last frame.
	 */
	TArray<FTransform> HeadTransforms;

	/**
	 * The beams' instance of their material, which reads the atlas.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> BeamMaterial;

	/**
	 * The beams' transforms of the last frame.
	 */
	TArray<FTransform> BeamTransforms;

	/**
	 * The heads' lenses' custom data of the last frame (`RigLights::LensDataFloats` a head).
	 */
	TArray<float> LensData;
};
