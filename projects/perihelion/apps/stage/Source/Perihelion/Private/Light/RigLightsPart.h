#pragma once

#include "CoreMinimal.h"

#include "CanvasMips.h"
#include "FixtureOptics.h"
#include "Light/ImageTiles.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "RigLightsPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class USpotLightComponent;
class UTextureRenderTarget2D;

/**
 * The rig's moving heads and their light: the rig's heads (`FixtureCount`) posed on their mounts (base, yoke turned by
 * pan, head turned by tilt, each an instanced Nanite mesh), one movable spot light under MegaLights leaving each head's
 * lens along its beam, and its shaft in the haze and the light leaving its lens drawn by an instanced cone with the
 * beams' material (`RigLights::BeamMaterial`). A dark head's light is hidden and its beam shrunk to nothing. Which
 * lights cast ray-traced shadows is `Perihelion.RigLights.ShadowedHeads`: the lit heads nearest the view.
 *
 * Each head's optical train (`FixtureOptics`) shapes its light: a head whose image is more than a disc takes a tile of
 * the images' atlas, which the rig creates at play, shared by every head with the same image and drawn only in a frame
 * its image changed; its spot light projects the tile through the tile's light function, and its beam reads it. The
 * engine's light function atlas holds a slot for every tile (`FixtureOptics::LightFunctionSlots`, in
 * `Config/DefaultEngine.ini`), and the rig logs an error in a frame it would not.
 *
 * A frame sets only what changed: a head whose channels, reported positions (wheels, prism arm, strobe clock) and
 * carrier are as before sets nothing, a moved head its three instances and its light's transform, a light's intensity
 * only past a step the eye could see, and each mesh takes one batch of the range of instances that changed with its
 * render state marked dirty once; the caches are sized once, so no frame allocates. What a frame takes on the game
 * thread is `PerihelionParts/RigLights` of a CSV profile.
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
	 * Poses and lights the heads whose channels or carriers changed (`Fixtures`, `Rails`, `Flown`), and shows the solo
	 * set's spot alone where the show is solo (`Show.bIsSolo`).
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Asks where each lit head's beam ends: its shaft stops at the first solid thing and runs on beside it.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, UPerihelionLightReach& Reach) override;

	/**
	 * What follows the view and the console rather than the show, each tick: which lights cast shadows near the view,
	 * and which design draws the shafts.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * The rig lights the stage: a spot light another actor of the map placed as a stand-in for it is turned off.
	 */
	void BeginPlay() override;

	/**
	 * The image a head's beam carries as last shown, for what the beam lights beside the rig's own shafts and pools; an
	 * open disc for a head that was never shown.
	 */
	Perihelion::RigLights::FShownImage ShownImage(int32 Head) const;

	/**
	 * The atlas the images' tiles are in; null until play and in a world that draws none.
	 */
	UTextureRenderTarget2D* ShownImages() const;

protected:
	/**
	 * Makes the heads' instanced meshes, their beams and their lights, and the solo set's spot. The heads on rails and
	 * flown battens are posed from their carriers' states in the part's own frame rather than hung from the carriers'
	 * roots, so each mesh stays one instanced component for the whole rig.
	 */
	void Build() override;

private:
	/**
	 * An instanced piece showing a Generator mesh, one instance per head, each at the transform it starts from until a
	 * frame poses it; null where the mesh has not been generated.
	 */
	UInstancedStaticMeshComponent* NewHeadsPiece(FName Name, FStringView Mesh, int32 CustomDataFloats, const FTransform& Start);

	/**
	 * Sizes the caches of the last frame once, after an assembly or a load (they are not saved with the map), so no
	 * frame allocates.
	 */
	void PrepareCaches();

	/**
	 * The lights' shadows: the lit heads nearest the view cast them, as many as `Perihelion.RigLights.ShadowedHeads`
	 * says (all where it is negative).
	 */
	void CastShadowsNearView();

	/**
	 * Creates the images' atlas, its materials' instances and the beams' instance once, in a game world that renders;
	 * says whether the rig draws images.
	 */
	bool PrepareImages();

	/**
	 * Brings the atlas and the light functions up to the heads' tiles: draws the images and sets the blurs that changed
	 * this frame.
	 */
	void ShowTiles();

	/**
	 * Draws the tiles whose images changed this frame into the atlas, and its mips.
	 */
	void DrawTiles();

	/**
	 * Logs an error, once, in a frame whose projected tiles outnumber the engine's light function atlas's slots: the
	 * engine then lights the lights past its last slot unshaped, and says so nowhere in the log.
	 */
	void GuardLightFunctionSlots();

	/**
	 * Draws the shafts in the haze as `Perihelion.RigLights.FogShafts` says, where it changed: the beams, or the
	 * lights' own scattering in the volumetric fog.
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
	 * The heads' beams in the haze, one instance per head in `RigLayout::Fixtures()` order, a dark head's shrunk to
	 * nothing.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Beams;

	/**
	 * The heads' lights, in `RigLayout::Fixtures()` order.
	 */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/**
	 * The solo set's spot, which lights the solo view's head from its own fixture.
	 */
	UPROPERTY()
	TObjectPtr<USpotLightComponent> SoloLight;

	/**
	 * Each head's channels as last shown, so a head whose state did not change sets nothing.
	 */
	TArray<Perihelion::FFixtureState> LastStates;

	/**
	 * How the carrier of each head hung as last shown; at its default for a fixed head.
	 */
	TArray<Perihelion::FTrussState> LastCarriers;

	/**
	 * Whether the caches hold a frame shown since the last assembly, load or change of view.
	 */
	bool bHasShown = false;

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
	 * The image each head's beam carried in the last frame.
	 */
	TArray<Perihelion::RigLights::FShownImage> HeadImages;

	/**
	 * Each head's beam as drawn in the last frame, without a width where the head is dark.
	 */
	TArray<Perihelion::RigLights::FHeadBeam> HeadBeams;

	/**
	 * Whether a CO2 jet's fog stood in the air in the last frame.
	 */
	bool bShowedPlumes = false;

	/**
	 * The images' atlas; none until play, nor in a world that cannot render.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Images;

	/**
	 * The instance of the image material that draws each tile of the atlas.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> ImageMaterials;

	/**
	 * The instance of the light function that projects each tile of the atlas.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> LightFunctions;

	/**
	 * The beams' instance of their material, which reads the atlas.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> BeamMaterial;

	/**
	 * Whether the images' atlas was tried, so a world that cannot render tries once.
	 */
	bool bTriedImages = false;

	/**
	 * Which tile of the atlas each head shows.
	 */
	Perihelion::FImageTiles Tiles;

	/**
	 * The tile each head's light projects (-1 for none).
	 */
	TArray<int32> ProjectedTiles;

	/**
	 * Whether the rig has logged that its images outgrew the atlas, which it does once.
	 */
	bool bSaidFull = false;

	/**
	 * Whether the rig has logged that the engine's light function atlas has too few slots, which it does once.
	 */
	bool bSaidSlotsShort = false;

	/**
	 * The optical function `Perihelion.RigLights.Optics` put into the heads in the last frame.
	 */
	int32 LastShowcase = 0;

	/**
	 * When the atlas's mips are built again after a draw: in a frame after it, from the tick (`CanvasMips`), since
	 * built in the frame of the draw they read black.
	 */
	Perihelion::CanvasMips::FSchedule ImageMips;

	/**
	 * The beams' transforms of the last frame.
	 */
	TArray<FTransform> BeamTransforms;

	/**
	 * The beams' custom data of the last frame (`RigLights::BeamDataFloats` a head).
	 */
	TArray<float> BeamData;

	/**
	 * The heads' lenses' custom data of the last frame (`RigLights::LensDataFloats` a head).
	 */
	TArray<float> LensData;

	/**
	 * The lit heads by their squared distance from the view, refilled each frame in its reserved space.
	 */
	TArray<TPair<double, int32>> NearestLit;

	/**
	 * Whether each head's light cast shadows in the last frame, so a frame changes only what the view changed.
	 */
	TBitArray<> bWereShadowed;

	/**
	 * Whether each head's light is to cast shadows in this frame, worked out anew each tick.
	 */
	TBitArray<> bShadowedNow;

	/**
	 * Whether the rig was hidden for the solo view in the last frame.
	 */
	TOptional<bool> bWasIsolated;
};
