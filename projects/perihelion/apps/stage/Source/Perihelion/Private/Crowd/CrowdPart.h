#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"
#include "InstanceDataTypes.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdLens.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "Crowd/PersonLife.h"
#include "StagePart.h"

#include "CrowdPart.generated.h"

class ACineCameraActor;
class UAnimSequenceTransformProviderData;
class UAnimSequenceTransformProviderDataInstance;
class UInstancedSkinnedMeshComponent;
class UPerihelionCrowd;
class UPerihelionPosedMeshComponent;
class USkeletalMesh;
enum class ETeleportType : uint8;
enum class EUpdateTransformFlags : int32;

/**
 * The audience: the 7,198 people on the floor (`CrowdLayout`), each a body of the cast in their own build and clothes,
 * moving to the show on the GPU. One instanced skinned mesh per body, empty-handed and with a phone, draws them, each
 * animated by its kind's share of the crowd's pool of tracks (`CrowdMotion`); the part decides each track's layers from
 * the show's time and the desk's crowd block.
 *
 * Near the lens (`CrowdLens`), up to 24 people step out of their instances into skeletal meshes of the same body, posed
 * on the CPU by the same layers (`FCrowdPose`) with a life of their own laid over them (`PersonLife`), so a close View
 * sees people in every detail where a lens can tell: the swap follows the camera's moves, and nothing ticks.
 *
 * The crowd is laid when play begins, from the layout's fixed seed, rather than saved with the map: the layout is a
 * pure function, and seven thousand instances with their GPU animation would otherwise be written into the map and
 * rebuilt on load. It is kept out of ray tracing (the owner's decision): its shadows come from MegaLights' and Lumen's
 * traces on screen, and from the openness each body keeps in its mesh.
 */
UCLASS()
class UPerihelionCrowdPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Lays the crowd on the floor.
	 */
	void BeginPlay() override;

	/**
	 * Stops following the stage's camera.
	 */
	void EndPlay(EEndPlayReason::Type Reason) override;

	/**
	 * Moves the crowd to a frame of the show: for each of the 96 tracks, one pose (`CrowdMotion::PoseAt`, a few dozen
	 * flops) and, on each body's mesh of its kind, one position per layer that shows, a sequence only where a layer's
	 * motion changes and a weight only where it changes; a phone's screen level is written only on a frame where its
	 * track's level changes. With people drawn in full, their poses too: one to four clip samples each. Nothing
	 * allocates.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Who stands where on the floor; nobody before the crowd is laid.
	 */
	TConstArrayView<Perihelion::CrowdLayout::FPerson> Laid() const
	{
		return People;
	}

	/**
	 * Applies the crowd's console switches (`Perihelion.Crowd.Show`, `.RayTracing`, `.Close`) to what the part drew.
	 */
	void ApplySwitches();

protected:
	/**
	 * Builds nothing into the map: the crowd is laid when play begins.
	 */
	void Build() override;

private:
	/**
	 * One instanced mesh of the crowd: a body, empty-handed or with a phone. Everything in it is null where the crowd
	 * asset lacks the mesh or its animation does not build.
	 */
	struct FBodyDraw
	{
		/**
		 * The mesh; `Components` keeps it from the garbage collector.
		 */
		UInstancedSkinnedMeshComponent* Component = nullptr;

		/**
		 * Its GPU animation; `Animations` keeps it from the garbage collector.
		 */
		UAnimSequenceTransformProviderDataInstance* Animation = nullptr;

		/**
		 * The pose on the CPU of its people drawn in full.
		 */
		TUniquePtr<Perihelion::FCrowdPose> Pose;
	};

	/**
	 * Where a person is drawn.
	 */
	struct FPersonDraw
	{
		/**
		 * Their body's mesh, an index into `Draws`.
		 */
		int32 Draw = INDEX_NONE;

		/**
		 * The track they play on (`CrowdMotion::TracksOf`).
		 */
		int32 Track = INDEX_NONE;

		/**
		 * Their instance in it, invalid while they are drawn in full.
		 */
		FPrimitiveInstanceId Instance;
	};

	/**
	 * What one layer of a track showed last, so the renderer is told only what changed.
	 */
	struct FLayerShown
	{
		/**
		 * The clip it played, by its index in the GPU animation (`CrowdAssets::SequenceOf`); `INDEX_NONE` before the
		 * first.
		 */
		int32 Sequence = INDEX_NONE;

		/**
		 * The weight it showed at.
		 */
		float Weight = 0.0f;
	};

	/**
	 * What a track showed last.
	 */
	struct FTrackShown
	{
		/**
		 * Its layers, indexed by `CrowdAssets::ELayer`.
		 */
		TStaticArray<FLayerShown, Perihelion::CrowdAssets::LayerCount> Layers;

		/**
		 * How bright its phones' screens were, 0 to 1; negative before the first frame, so that frame writes them.
		 */
		float ScreenLevel = -1.0f;
	};

	/**
	 * Lays the crowd and starts its animation; false, with a warning, where the Generator has not written the crowd.
	 */
	bool Lay();

	/**
	 * Loads the crowd's assets; false, with a warning, where the Generator has not written them.
	 */
	bool LoadCrowd();

	/**
	 * Builds the instanced mesh of a body, empty-handed or with a phone, with its own animation of its kind's tracks.
	 */
	FBodyDraw DrawBody(USkeletalMesh* Mesh, UAnimSequenceTransformProviderData* Data, bool bHoldsPhone);

	/**
	 * Puts every person onto their body's mesh, on their track, wearing their look.
	 */
	void StandPeople(TConstArrayView<int32> Tracks);

	/**
	 * Builds the pool of meshes for the people near the lens: hidden, posed only when the show or the lens moves,
	 * ticking only the frame after a pose.
	 */
	void PoolCloseMeshes();

	/**
	 * Plays one layer of a track's pose on the meshes of the track's kind, telling them only what changed.
	 */
	void PlayLayer(int32 Track, int32 Layer);

	/**
	 * Lights the screens of a track's phones as its pose has them, where that changed.
	 */
	void LightScreens(int32 Track);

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
	 * Poses a pooled mesh as its person's track plays now with what they do on their own over it (`PersonLife`), and
	 * lights their phone's screen.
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
	 * The instanced meshes of `Draws`, kept from the garbage collector.
	 */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UInstancedSkinnedMeshComponent>> Components;

	/**
	 * The animations of `Draws`, kept from the garbage collector.
	 */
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
	 * The people on the floor.
	 */
	TArray<Perihelion::CrowdLayout::FPerson> People;

	/**
	 * Where each of `People` is drawn.
	 */
	TArray<FPersonDraw> PersonDraws;

	/**
	 * Each phone track's phone holders, by person.
	 */
	TArray<TArray<int32>> PhonesByTrack;

	/**
	 * What each track showed last.
	 */
	TStaticArray<FTrackShown, Perihelion::CrowdMotion::TrackCount> Shown;

	/**
	 * What each track plays now, which the people drawn in full are posed by.
	 */
	TStaticArray<Perihelion::CrowdMotion::FTrackPose, Perihelion::CrowdMotion::TrackCount> Poses;

	/**
	 * The person each pooled mesh draws, or `INDEX_NONE`.
	 */
	TStaticArray<int32, Perihelion::CrowdLens::MaximumPeople> Standing;

	/**
	 * How long each motion's clip plays, seconds, by `EPerihelionCrowdMotion`.
	 */
	TStaticArray<double, PerihelionCrowdMotionCount> ClipSeconds;

	/**
	 * How many beats each motion's clip loops over, by `EPerihelionCrowdMotion`.
	 */
	TStaticArray<double, PerihelionCrowdMotionCount> ClipBeats;

	/**
	 * Lays what the people drawn in full do on their own over their poses.
	 */
	TUniquePtr<Perihelion::PersonLife::FLaidOver> Life;

	/**
	 * The show's time of the last frame shown, seconds.
	 */
	double ShownSeconds = 0.0;

	/**
	 * Whether a frame has been shown, so the tracks' poses are known.
	 */
	bool bHasPoses = false;
};
