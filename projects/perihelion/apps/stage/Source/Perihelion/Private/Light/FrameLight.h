#pragma once

#include "Components/ActorComponent.h"
#include "CoreMinimal.h"

#include "BeamCut.h"
#include "FixtureOptics.h"
#include "JetLights.h"
#include "LaserBeams.h"
#include "Light/HeadShowcase.h"
#include "Light/ImageTiles.h"
#include "LightReach.h"
#include "PlumeBlock.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "Smoke/SmokeInAir.h"

#include "FrameLight.generated.h"

class UMaterialInterface;
class UPerihelionHeadImages;
class UTextureRenderTarget2D;

namespace Perihelion
{
	/**
	 * One moving head of a frame with its light, as every part that shows or is lit by it reads it.
	 */
	struct FShownHead
	{
		/**
		 * What it shows: the show's channels, with what the console puts over them (`HeadShowcase`).
		 */
		FFixtureState State;

		/**
		 * How its carrier hangs.
		 */
		FTrussState Carrier;

		/**
		 * Where it and its beam stand.
		 */
		RigLights::FHeadPose Pose;

		/**
		 * What its optical train makes of its gate, a disc where the atlas has no tile for more.
		 */
		FixtureOptics::FHeadImage Train;

		/**
		 * Its light, focused where its beam lands.
		 */
		RigLights::FHeadLight Light;

		/**
		 * Its beam as far as the last of its light runs, without a width where the head is dark.
		 */
		RigLights::FHeadBeam Beam;

		/**
		 * The intensity its beam carries to its pool, candela, less what the haze, the jets' fog and the smoke take.
		 */
		double PoolCandelas = 0.0;

		/**
		 * The image its beam carries.
		 */
		RigLights::FShownImage Image;

		/**
		 * The rays that find where its beam ends; none for a dark head.
		 */
		FLightRays Rays;

		/**
		 * The revision of the frame light in which it was last posed anew (`UPerihelionFrameLight::Revision`).
		 */
		uint32 Posed = 0;

		/**
		 * The one in which its light was last worked out anew.
		 */
		uint32 Lit = 0;

		/**
		 * The one in which its beam's numbers last changed past what the eye sees.
		 */
		uint32 Relit = 0;
	};
}

/**
 * The light of the frame the stage shows, worked out once, before any part shows the frame: the moving heads with their
 * beams, images and rays, the lasers' stretches with theirs, what stands in the air and takes light out of the beams,
 * and what the hall scatters back. Every part that throws this light or is lit by it reads it here, so the fog, the
 * smoke, the dust and the confetti are lit by the very beams the rig shows, in whatever order the parts are asked.
 *
 * A frame works out only what changed: a head whose channels, reported positions (wheels, prism arm, strobe clock) and
 * carrier are as before stays as it is, and its revisions say so to a part that keeps what it set. The caches are sized
 * once. What a frame takes on the game thread is `PerihelionParts/FrameLight` of a CSV profile.
 */
UCLASS()
class UPerihelionFrameLight : public UActorComponent
{
	GENERATED_BODY()

public:
	/**
	 * The most stretches of light the lasers draw in a frame.
	 */
	static constexpr int32 MostLaserLines = Perihelion::LaserProjectorCount * Perihelion::LaserBeams::MaximumStretches;

	/**
	 * Lets it tick, for the mips of the images' atlas.
	 */
	UPerihelionFrameLight();

	/**
	 * Works out a frame's light, for a stage that stands in the world as given.
	 */
	void WorkOut(const Perihelion::FShowFrame& Frame, const FTransform& Stage);

	/**
	 * Builds the mips of the images' atlas where they are due.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	/**
	 * How many frames were worked out: what a head's revisions count by.
	 */
	uint32 Revision() const
	{
		return Frames;
	}

	/**
	 * The heads, in `RigLayout::Fixtures()` order; none before the first frame.
	 */
	TConstArrayView<Perihelion::FShownHead> Heads() const
	{
		return Shown;
	}

	/**
	 * The heads' beams as the beams' mesh and material take them, `RigLights::BeamDataFloats` to a head,
	 * in the heads' order and in the world the stage stands in. An intensity follows its head's only past
	 * what the eye sees; a dark head's numbers are all 0.
	 */
	TConstArrayView<float> BeamData() const
	{
		return Beams;
	}

	/**
	 * The heads that shine, for what their light falls on.
	 */
	TConstArrayView<Perihelion::JetLights::FJetLight> LitHeads() const
	{
		return LitOnes;
	}

	/**
	 * What the hall scatters of the heads' light and of the lamps' under the roof, nits from every way.
	 */
	const FLinearColor& HallNits() const
	{
		return Hall;
	}

	/**
	 * The stretches of light the lasers draw, by their places in the reach texture; none while they are hidden.
	 */
	TConstArrayView<Perihelion::LaserBeams::FBeamLine> LaserLines() const
	{
		return Lines;
	}

	/**
	 * The rays that find where each stretch ends, in the stretches' order.
	 */
	TConstArrayView<Perihelion::FLightRays> LaserRays() const
	{
		return LineRays;
	}

	/**
	 * The stretches as their mesh and material take them, `LaserBeams::InstanceDataFloats` to a stretch.
	 */
	TConstArrayView<float> LaserData() const
	{
		return LineData;
	}

	/**
	 * The plume over each CO2 jet; none over one with no fog in the air.
	 */
	TConstArrayView<TOptional<Perihelion::PlumeBlock::FPlume>> Plumes() const
	{
		return JetPlumes;
	}

	/**
	 * The smoke machines' smoke in the air.
	 */
	TConstArrayView<Perihelion::SmokePlume::FPuff> Smoke() const
	{
		return Puffs;
	}

	/**
	 * How many lit heads draw a plain disc for want of an image: the rig is asked for more different
	 * images at once than its atlas holds. It counts the same where nothing is drawn.
	 */
	int32 HeadsWithoutImage() const
	{
		return Tiles.Without();
	}

	/**
	 * The atlas the heads' images are in; null until play and in a world that draws none.
	 */
	UTextureRenderTarget2D* Images() const;

	/**
	 * The light function that projects a head's image; null where it throws a disc or nothing is drawn.
	 */
	UMaterialInterface* ProjectionOf(int32 Head) const;

private:
	/**
	 * Sizes what is kept of the heads once, so no frame allocates.
	 */
	void PrepareCaches();

	/**
	 * Has the heads' images drawn from now on, once, in a game world that renders.
	 */
	void PrepareImages();

	/**
	 * Works out what stands in the frame's air.
	 */
	void WorkOutAir(const Perihelion::FShowFrame& Frame);

	/**
	 * Works out the heads that changed.
	 */
	void WorkOutHeads(const Perihelion::FShowFrame& Frame, const FTransform& Stage);

	/**
	 * Works out the lasers' stretches.
	 */
	void WorkOutLasers(const Perihelion::FShowFrame& Frame, const FTransform& Stage);

	/**
	 * Asks for a tile of the atlas for a posed head's image, or lets it go where the head is dark or its image a disc.
	 */
	void AskForImage(int32 Head);

	/**
	 * Lights a posed head as its state says and its tile lets it, its beam and its
	 * pool less what the clouds of smoke and the jets' fog in its way take.
	 */
	void LightHead(int32 Index, TConstArrayView<Perihelion::PlumeBlock::FPlume> Fog, TConstArrayView<Perihelion::BeamCut::FSmokeCloud> Clouds, const FTransform& Stage);

	/**
	 * Logs a warning in the first frame of each run of frames in which heads go without the image they ask for.
	 */
	void WarnOfPlainHeads();

	/**
	 * Gathers the heads that shine.
	 */
	void GatherLit();

	/**
	 * How many frames were worked out.
	 */
	uint32 Frames = 0;

	/**
	 * The heads.
	 */
	TArray<Perihelion::FShownHead> Shown;

	/**
	 * Their beams' numbers.
	 */
	TArray<float> Beams;

	/**
	 * Those that shine.
	 */
	TArray<Perihelion::JetLights::FJetLight> LitOnes;

	/**
	 * What the hall scatters back.
	 */
	FLinearColor Hall = FLinearColor::Black;

	/**
	 * Whether the heads hold a frame worked out since they were last to be worked out whole.
	 */
	bool bHasShown = false;

	/**
	 * What the console put over the heads in the last frame.
	 */
	Perihelion::HeadShowcase::FChoice Showcase;

	/**
	 * Whether fog or smoke took light out of the beams in the last frame.
	 */
	bool bHadCuts = false;

	/**
	 * Which tile of the atlas each head shows.
	 */
	Perihelion::FImageTiles Tiles;

	/**
	 * Whether heads went without the image they asked for in the last frame.
	 */
	bool bHadPlainHeads = false;

	/**
	 * The images, drawn; null until play and in a world that draws none.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionHeadImages> Drawn;

	/**
	 * Whether the images were tried, so a world that cannot draw them tries once.
	 */
	bool bTriedImages = false;

	/**
	 * The lasers' stretches.
	 */
	TArray<Perihelion::LaserBeams::FBeamLine> Lines;

	/**
	 * Their rays.
	 */
	TArray<Perihelion::FLightRays> LineRays;

	/**
	 * Their numbers.
	 */
	TArray<float> LineData;

	/**
	 * The plumes over the jets.
	 */
	TStaticArray<TOptional<Perihelion::PlumeBlock::FPlume>, Perihelion::JetCount> JetPlumes;

	/**
	 * What keeps the smoke from one frame to the next.
	 */
	Perihelion::FSmokeInAir Air;

	/**
	 * The smoke, which `Air` holds.
	 */
	TConstArrayView<Perihelion::SmokePlume::FPuff> Puffs;
};
