#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"
#include "InstanceDataTypes.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdLens.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "StagePart.h"

#include "CrowdPart.generated.h"

class ACineCameraActor;
class UAnimSequenceTransformProviderDataInstance;
class UInstancedSkinnedMeshComponent;
class UPerihelionCrowd;
class UPerihelionPosedMeshComponent;
enum class ETeleportType : uint8;
enum class EUpdateTransformFlags : int32;

/**
 * The audience: the design's 7,198 people on the floor, each a body of the cast in their own build and clothes, moving
 * to the show on the GPU. One instanced skinned mesh per body and per phone (four in all) draws them, each animated by
 * its kind's share of the crowd's pool of tracks (`CrowdMotion`); the part decides each track's layers from the show's
 * time and the desk's crowd block.
 *
 * Near the lens (`CrowdLens`), up to 24 people step out of their instances into skeletal meshes of the same body, posed
 * on the CPU by the same layers (`FCrowdPose`), so a close View sees people drawn in full where a lens can tell: the
 * swap follows the camera's moves, and nothing ticks.
 *
 * The crowd is laid when play begins, from the layout's fixed seed, rather than saved with the map: the layout is a
 * pure function, and seven thousand instances with their GPU animation would otherwise be written into the map and
 * rebuilt on load. It is kept out of ray tracing (the owner's decision): its shadows come from the virtual shadow maps
 * of the lights that cast them, and Lumen sees it only on screen.
 *
 * Per frame (`ShowFrame`): for each of the 96 tracks, one pose (`CrowdMotion::PoseAt`, a few dozen flops) and, on the
 * two meshes of its kind, one position per layer that shows, a sequence only where a layer's motion changes and a
 * weight only where it changes; a phone's screen level is written only on a frame where its track's level changes. With
 * people drawn in full, their poses too: one to four clip samples each. Nothing allocates.
 */
UCLASS()
class UPerihelionCrowdPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Applies the crowd's console switches (`Perihelion.Crowd.Show`, `.RayTracing`, `.Close`) to what the part drew.
	 */
	void ApplySwitches();

protected:
	virtual void BeginPlay() override;

	virtual void EndPlay(EEndPlayReason::Type Reason) override;

	/**
	 * Builds nothing into the map: the crowd is laid when play begins.
	 */
	virtual void Build() override;

private:
	/**
	 * One instanced mesh of the crowd: a body, empty-handed or with a phone, its animation, and the pose of its people
	 * drawn in full.
	 */
	struct FBodyDraw
	{
		UInstancedSkinnedMeshComponent* Component = nullptr;
		UAnimSequenceTransformProviderDataInstance* Animation = nullptr;
		TUniquePtr<Perihelion::FCrowdPose> Pose;
	};

	/**
	 * Where a person is drawn: their body's mesh, and their instance in it while they are not drawn in full.
	 */
	struct FPersonDraw
	{
		int32 Draw = INDEX_NONE;
		FPrimitiveInstanceId Instance;
	};

	/**
	 * What one layer of a track showed last, so the renderer is told only what changed.
	 */
	struct FLayerShown
	{
		int32 Sequence = INDEX_NONE;
		float Weight = 0.0f;
	};

	/**
	 * What a track showed last.
	 */
	struct FTrackShown
	{
		TStaticArray<FLayerShown, Perihelion::CrowdAssets::LayerCount> Layers;
		float ScreenLevel = -1.0f;
	};

	/**
	 * Lays the crowd and starts its animation; false, with a warning, where the Generator has not written the crowd.
	 */
	bool Lay();

	/**
	 * Finds the stage's camera and follows it from now on.
	 */
	void FindLens();

	/**
	 * Draws in full the people the lens now sees close, and returns the others to their instances.
	 */
	void Reselect();

	/**
	 * Follows the lens: called whenever the camera moves.
	 */
	void LensMoved(USceneComponent* Moved, EUpdateTransformFlags Flags, ETeleportType Teleport);

	/**
	 * Draws a person in full in a pooled mesh, and hides their instance.
	 */
	void StepOut(int32 Slot, int32 Person);

	/**
	 * Returns the person a pooled mesh draws to their instance, and hides the mesh.
	 */
	void StepBack(int32 Slot);

	/**
	 * Poses a pooled mesh as its person's track plays now, and lights their phone's screen.
	 */
	void Pose(int32 Slot);

	/**
	 * A person's transform in the world: on their feet, turned their way, scaled to their height and build from their
	 * body's.
	 */
	FTransform PersonTransform(int32 Person) const;

	/**
	 * The crowd's assets.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionCrowd> Crowd;

	/**
	 * The instanced meshes and their animations, kept from the garbage collector.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UInstancedSkinnedMeshComponent>> Components;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UAnimSequenceTransformProviderDataInstance>> Animations;

	/**
	 * The skeletal meshes people near the lens are drawn in, `CrowdLens::MaximumPeople` of them.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UPerihelionPosedMeshComponent>> ClosePeople;

	/**
	 * The camera the close people are chosen for, once the stage has placed it.
	 */
	TWeakObjectPtr<ACineCameraActor> Lens;

	/**
	 * The instanced meshes, by body and then empty-handed and with a phone.
	 */
	TArray<FBodyDraw> Draws;

	/**
	 * The people on the floor, and where each is drawn.
	 */
	TArray<Perihelion::CrowdLayout::FPerson> People;
	TArray<FPersonDraw> PersonDraws;

	/**
	 * Each phone track's phone holders, by person.
	 */
	TArray<TArray<int32>> PhonesByTrack;

	/**
	 * What each track showed last, and what it plays now.
	 */
	TStaticArray<FTrackShown, Perihelion::CrowdMotion::TrackCount> Shown;
	TStaticArray<Perihelion::CrowdMotion::FTrackPose, Perihelion::CrowdMotion::TrackCount> Poses;

	/**
	 * The person each pooled mesh draws, or `INDEX_NONE`.
	 */
	TStaticArray<int32, Perihelion::CrowdLens::MaximumPeople> Standing;

	/**
	 * Each motion's clip length, seconds, and its beats.
	 */
	TStaticArray<double, PerihelionCrowdMotionCount> ClipSeconds;
	TStaticArray<double, PerihelionCrowdMotionCount> ClipBeats;

	/**
	 * Whether a frame has been shown, so the tracks' poses are known.
	 */
	bool bHasPoses = false;
};
