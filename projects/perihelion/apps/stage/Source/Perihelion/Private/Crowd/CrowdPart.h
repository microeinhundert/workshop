#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "StagePart.h"

#include "CrowdPart.generated.h"

class UAnimSequenceTransformProviderDataInstance;
class UInstancedSkinnedMeshComponent;
class UPerihelionCrowd;

/**
 * The audience: the design's 7,198 people on the floor, each a body of the cast in their own build and clothes, moving to the show on the GPU. One instanced skinned mesh per body and per phone
 * (four in all) draws them, each animated by the crowd's pool of tracks (`CrowdMotion`); the part decides each track's motion from the show's time and the desk's crowd block.
 *
 * The crowd is laid when play begins, from the layout's fixed seed, rather than saved with the map: the layout is a pure function, and seven thousand instances with their GPU animation would
 * otherwise be written into the map and rebuilt on load. It is kept out of ray tracing (the owner's decision): its shadows come from the virtual shadow maps of the lights that cast them, and
 * Lumen sees it only on screen.
 *
 * Per frame (`ShowFrame`): for each of the 96 tracks, one pose (`CrowdMotion::PoseAt`, a few dozen flops) and, on each of the four animations, one position per layer, a sequence change only on
 * a beat where the motion changes, and a layer weight only where it changes; a phone's screen level is written per instance only on a frame where its track's level changes. Nothing allocates.
 */
UCLASS()
class UPerihelionCrowdPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	virtual void BeginPlay() override;

	/** Builds nothing into the map: the crowd is laid when play begins. */
	virtual void Build() override;

private:
	/** One instanced mesh of the crowd: a body, empty-handed or with a phone, its animation and the people it draws, by track. */
	struct FBodyDraw
	{
		UInstancedSkinnedMeshComponent* Component = nullptr;
		UAnimSequenceTransformProviderDataInstance* Animation = nullptr;
	};

	/** What a track showed last, so the renderer is told only what changed. */
	struct FTrackShown
	{
		EPerihelionCrowdMotion Body = EPerihelionCrowdMotion::IdleSway;
		EPerihelionCrowdMotion Arms = EPerihelionCrowdMotion::HandsUp;
		float ArmsWeight = -1.0f;
		float ScreenLevel = 0.0f;
		bool bIsShown = false;
	};

	/** Lays the crowd and starts its animation; false, with a warning, where the Generator has not written the crowd. */
	bool Lay();

	/** The crowd's assets. */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionCrowd> Crowd;

	/** The instanced meshes and their animations, kept from the garbage collector. */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UInstancedSkinnedMeshComponent>> Components;

	UPROPERTY(Transient)
	TArray<TObjectPtr<UAnimSequenceTransformProviderDataInstance>> Animations;

	/** The instanced meshes, by body and then empty-handed and with a phone. */
	TArray<FBodyDraw> Draws;

	/** The people on the floor. */
	TArray<Perihelion::CrowdLayout::FPerson> People;

	/** Each phone track's phone holders, as their instance in the phone mesh of their body, for the screens. */
	TArray<TArray<TPair<int32, FPrimitiveInstanceId>>> PhonesByTrack;

	/** What each track showed last. */
	TStaticArray<FTrackShown, Perihelion::CrowdMotion::TrackCount> Shown;

	/** Each motion's clip length, seconds, and its beats. */
	TStaticArray<float, PerihelionCrowdMotionCount> ClipSeconds;
	TStaticArray<float, PerihelionCrowdMotionCount> ClipBeats;
};
