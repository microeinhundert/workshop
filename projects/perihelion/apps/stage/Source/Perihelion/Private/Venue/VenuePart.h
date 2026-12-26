#pragma once

#include "Containers/StaticArray.h"
#include "Math/Transform.h"
#include "Misc/Optional.h"

#include "ShowFrame.h"
#include "StagePart.h"
#include "VenueLayout.h"

#include "VenuePart.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMeshComponent;

/**
 * The venue: the audience's floor and the rig's structure, placed from the design sheet (`VenueLayout`); the building
 * round them is the hall part's. Everything stands still but the trusses, frames and screens of the seven rails and the
 * 20 flown battens, which hang from the carriers the stage moves, the hoist cables, which follow the carriers from
 * their pins to their anchors, and the wing baffles, which the show lowers like blinds from their top edges.
 */
UCLASS()
class UPerihelionVenuePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Reads `Rails`, `Flown` and `Show.BafflesDown`; moves the cables only when a carrier moved and the baffles only
	 * when they did, and has Lumen capture the screens' light again only when the frame changed their picture (the
	 * clock, the screens' state or where a carrier holds one before the canvas).
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Places the venue's pieces, the carriers' trusses, frames and screens on their carriers, the cables at rest and
	 * the baffles hidden.
	 */
	void Build() override;

private:
	/**
	 * What the screens' picture depends on.
	 */
	struct FScreenPicture
	{
		/**
		 * The show's beat, which every screen's look runs on.
		 */
		double Beat = 0.0;

		/**
		 * The phrase's beat, which every cue's graphic runs on.
		 */
		double PhraseBeat = 0.0;

		/**
		 * The act, whose last bar crosses into the next one's look.
		 */
		int32 Act = 0;

		/**
		 * The screens' look, motif, levels, master level and colours.
		 */
		Perihelion::FScreenState Screens;

		/**
		 * How the rails hang: a screen shows the part of the canvas it hangs before.
		 */
		TStaticArray<Perihelion::FTrussState, Perihelion::RailCount> Rails;

		/**
		 * How the flown battens hang.
		 */
		TStaticArray<Perihelion::FTrussState, Perihelion::FlownBattenCount> Flown;

		/**
		 * Whether two frames show the same picture.
		 */
		bool operator==(const FScreenPicture& Other) const = default;
	};

	/**
	 * Keeps a screen's component, if it was built, for Lumen's recapture.
	 */
	void AddScreen(UStaticMeshComponent* Screen);

	/**
	 * Every LED surface: the backdrop's, the booth's and each carrier's screens.
	 */
	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> Screens;

	/**
	 * The picture the screens last showed; none before the first frame.
	 */
	TOptional<FScreenPicture> PictureShown;

	/**
	 * The hoist cables, one instance per hoist in `VenueLayout::Hoists()` order.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Cables;

	/**
	 * The wing baffles, one instance each in `VenueLayout::Baffles()` order.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Baffles;

	/**
	 * The cables' transforms, a buffer of a size fixed at compile time, so showing a frame allocates nothing and needs
	 * nothing a build made.
	 */
	TStaticArray<FTransform, Perihelion::VenueLayout::HoistCount> CableTransforms;

	/**
	 * How the rails hung when the cables were last moved.
	 */
	TStaticArray<Perihelion::FTrussState, Perihelion::RailCount> RailsShown;

	/**
	 * How the flown battens hung when the cables were last moved.
	 */
	TStaticArray<Perihelion::FTrussState, Perihelion::FlownBattenCount> FlownShown;

	/**
	 * Whether the cables have shown a frame since the part was built or loaded.
	 */
	bool bHasShownCables = false;

	/**
	 * How far down the baffles hung at the last frame, 0 to 1; none before the first frame.
	 */
	TOptional<double> BafflesShown;
};
