#pragma once

#include "CoreMinimal.h"

#include "FixtureOptics.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "RigLightsPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class USpotLightComponent;
class UTextureRenderTarget2D;

/**
 * The rig's moving heads and their light: the rig's heads (`FixtureCount`) posed on their mounts (base, yoke turned by pan, head turned by tilt, each an instanced Nanite mesh), one movable spot
 * light under MegaLights leaving each head's lens along its beam, and its shaft in the haze and the light leaving its lens drawn by an instanced cone with the beams' material
 * (`RigLights::BeamMaterial`). A dark head's light is hidden and its beam shrunk to nothing. Which lights cast ray-traced shadows is `Perihelion.RigLights.ShadowedHeads`: the lit heads nearest the
 * view.
 *
 * Each head's optical train (`FixtureOptics`) shapes its light: a head whose image is more than a disc takes a tile of the images' atlas, which the rig creates at play, shared by every head with
 * the same image and drawn only in a frame its image changed; its spot light projects the tile through the tile's light function, and its beam reads it. The engine's light function atlas
 * holds a slot for every tile beside the wall's (`FixtureOptics::LightFunctionSlots`, in `Config/DefaultEngine.ini`), and the rig logs an error in a frame it would not.
 *
 * A frame sets only what changed: a head whose channels, reported positions (wheels, prism arm, strobe clock) and carrier are as before sets nothing, a moved head its three instances
 * and its light's transform, a light's intensity only past a step the eye could see, and each mesh takes one batch of the range of instances that changed with its render state marked dirty
 * once; the caches are sized once, so no frame allocates. Game thread per frame, measured with the show playing at 2560 x 1440 (`PerihelionParts/RigLights` of a CSV profile): see
 * `RigLightsPart.cpp`.
 */
UCLASS()
class UPerihelionRigLightsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	UPerihelionRigLightsPart();

	/** Reads `Fixtures`, `Rails`, `Flown` and `Show.bIsSolo`. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/** What follows the view and the console rather than the show, each tick: which lights cast shadows near the view, and which design draws the shafts. */
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/** The rig lights the stage: a spot light another actor of the map placed as a stand-in for it is turned off. */
	virtual void BeginPlay() override;

protected:
	/**
	 * Makes the heads' instanced meshes, their beams and their lights, and the solo set's spot. The heads on rails and flown battens are posed from their carriers' states in the part's own frame
	 * rather than hung from the carriers' roots, so each mesh stays one instanced component for the whole rig.
	 */
	virtual void Build() override;

private:
	/** An instanced piece showing a Generator mesh, one instance per head at the plan's origin; null where the mesh has not been generated. */
	UInstancedStaticMeshComponent* NewHeadsPiece(FName Name, FStringView Mesh, int32 CustomDataFloats);

	/** Sizes the caches of the last frame once, after an assembly or a load (they are not saved with the map), so no frame allocates. */
	void PrepareCaches();

	/** The lights' shadows: the lit heads nearest the view cast them, as many as `Perihelion.RigLights.ShadowedHeads` says (all where it is negative). */
	void CastShadowsNearView();

	/** Creates the images' atlas, its materials' instances and the beams' instance once, in a game world that renders; says whether the rig draws images. */
	bool PrepareImages();

	/**
	 * The tile a shaped head's image takes: its own where the image is as before, another head's with the same image, or a free one, drawn this frame and its light function set from this head's
	 * throw; -1 where every tile is taken, and the head draws a disc.
	 */
	int32 TakeTile(int32 Head, const Perihelion::FixtureOptics::FImageVectors& Vectors, const Perihelion::FixtureOptics::FHeadImage& Image, double PoolBlur);

	/** Gives up a head's tile, if it has one. */
	void ReleaseTile(int32 Head);

	/** Draws the tiles whose images changed this frame into the atlas, and its mips. */
	void DrawTiles();

	/**
	 * Logs an error, once, in a frame whose projected tiles and the wall's share (`FixtureOptics::LightFunctionSlots::WallRegions`) outnumber the engine's light function atlas's slots: the
	 * engine then lights the lights past its last slot unshaped, and says so nowhere in the log.
	 */
	void GuardLightFunctionSlots();

	/** Draws the shafts in the haze as `Perihelion.RigLights.FogShafts` says, where it changed: the beams, or the lights' own scattering in the volumetric fog. */
	void DrawShafts();

	/** The bases, yokes and heads, one instance per head in `RigLayout::Fixtures()` order. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bases;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Yokes;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Heads;

	/** The heads' beams in the haze, one instance per head in `RigLayout::Fixtures()` order, a dark head's shrunk to nothing. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Beams;

	/** The heads' lights, in `RigLayout::Fixtures()` order. */
	UPROPERTY()
	TArray<TObjectPtr<USpotLightComponent>> Lights;

	/** The solo set's spot, which lights the solo view's head from its own fixture. */
	UPROPERTY()
	TObjectPtr<USpotLightComponent> SoloLight;

	/** Each head's channels and carrier as last shown, so a head whose state did not change sets nothing. */
	TArray<Perihelion::FFixtureState> LastStates;
	TArray<Perihelion::FTrussState> LastCarriers;

	/** Whether the caches hold a frame shown since the last assembly, load or change of view. */
	bool bHasShown = false;

	/** Whether the shafts are the volumetric fog's rather than the beams' (`Perihelion.RigLights.FogShafts`). */
	bool bDrawsFogShafts = false;

	/** The instances' transforms of the last frame, kept so a frame allocates nothing. */
	TArray<FTransform> BaseTransforms;
	TArray<FTransform> YokeTransforms;
	TArray<FTransform> HeadTransforms;

	/** Each head's image's right in the part's frame: its light's y axis. */
	TArray<FVector> ImageRights;

	/** The images' atlas, the instance of the image material that draws each tile and of the light function that projects it, and the beams' instance that reads the atlas; none until play. */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Images;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> ImageMaterials;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UMaterialInstanceDynamic>> LightFunctions;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> BeamMaterial;

	/** Whether the images' atlas was tried, so a world that cannot render tries once. */
	bool bTriedImages = false;

	/** Each tile's image, its checksum, how many heads show it, and whether it holds a drawn image and is to be drawn this frame. */
	TArray<Perihelion::FixtureOptics::FImageVectors> TileVectors;
	TArray<uint32> TileKeys;
	TArray<int32> TileUsers;
	TBitArray<> bTileHeld;
	TBitArray<> bTileStale;

	/** Each head's tile (-1 for none) and the tile its light projects (-1 for none). */
	TArray<int32> HeadTiles;
	TArray<int32> ProjectedTiles;

	/** Whether the rig said that its images outgrew the atlas, and that the engine's light function atlas has too few slots. */
	bool bSaidFull = false;
	bool bSaidSlotsShort = false;

	/** The optical function `Perihelion.RigLights.Optics` put into the heads in the last frame. */
	int32 LastShowcase = 0;

	/**
	 * The frame (`GFrameCounter`) the atlas was last drawn in while its mips are not yet built again, else unset: the tick builds them in a later frame. The mips built right after the canvas's draw
	 * read black (pools and shafts dark wherever they read a mip above 0, mip 0 drawn); built a frame later, they hold the images. The tick does it, since a frozen moment shows no further frame.
	 */
	TOptional<uint64> MipsDrawnFrame;

	/** The beams' transforms and custom data of the last frame (`RigLights::BeamDataFloats` a head). */
	TArray<FTransform> BeamTransforms;
	TArray<float> BeamData;

	/** The lit heads by their squared distance from the view, refilled each frame in its reserved space. */
	TArray<TPair<double, int32>> NearestLit;

	/** Whether each light cast shadows in the last frame and should in this one, so a frame changes only what the view changed. */
	TBitArray<> bWereShadowed;
	TBitArray<> bShadowedNow;

	/** Whether the rig was hidden for the solo view in the last frame. */
	TOptional<bool> bWasIsolated;
};
