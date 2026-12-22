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
 * The venue: the hall, its roof and its rig's structure, placed from the design sheet (`VenueLayout`). Everything
 * stands still but the trusses, frames and screens of the seven rails and the 20 flown battens, which hang from the
 * carriers the stage moves, the hoist cables, which follow the carriers from their pins to their anchors, and the wing
 * baffles, which the show lowers like blinds from their top edges.
 */
UCLASS()
class UPerihelionVenuePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Reads `Rails`, `Flown`, `Show.BafflesDown` and `Show.bIsSolo`; moves the cables only when a carrier moved and the
	 * baffles only when they did, and has Lumen capture the screens' light again only when the frame changed their
	 * picture (the clock, the screens' state or the palette).
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Places the hall's pieces, the carriers' trusses, frames and screens on their carriers, the cables at rest and the
	 * baffles hidden.
	 */
	virtual void Build() override;

private:
	/**
	 * What the screens' picture depends on.
	 */
	struct FScreenPicture
	{
		/**
		 * The show clock, which every screen's look runs on.
		 */
		double Seconds = 0.0;

		/**
		 * The screens' look, motif, levels and master level.
		 */
		Perihelion::FScreenState Screens;

		/**
		 * The act's key colour, which the looks are painted in.
		 */
		FLinearColor Primary;

		/**
		 * The act's accent colour, which the looks are painted in.
		 */
		FLinearColor Secondary;

		/**
		 * Whether two frames show the same picture.
		 */
		bool operator==(const FScreenPicture& Other) const;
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
	 * Whether the solo view was shown at the last frame, so a frame changes the venue's visibility only when the show
	 * does; none before the first frame.
	 */
	TOptional<bool> bIsSoloShown;

	/**
	 * How far down the baffles hung at the last frame, 0 to 1; none before the first frame and after a change of the
	 * solo view.
	 */
	TOptional<double> BafflesShown;
};
