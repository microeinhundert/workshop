#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "SmokePlume.h"

class UPerihelionFrameLight;

/**
 * How the smoke's air is laid out: the shaders' own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::StageSmokeLayout
{
#include "StageSmokeLayout.ush"
}

/**
 * A frame's smoke, and what lights it, as the passes that hang it in the air read them (`Shaders/SmokeAir.usf`): plain
 * data laid out as the shader's structures are. Positions are metres in the stage plan.
 */
namespace Perihelion::SmokeAir
{
	/**
	 * A puff as the shader reads it (`FStageSmokePuff`).
	 */
	struct FSmokePuffData
	{
		/**
		 * Its middle.
		 */
		FVector3f Middle = FVector3f::ZeroVector;

		/**
		 * Its deviation across its axis.
		 */
		float Across = 1.0f;

		/**
		 * The axis.
		 */
		FVector3f Axis = FVector3f::UpVector;

		/**
		 * Its deviation along it.
		 */
		float Along = 1.0f;

		/**
		 * The extinction at its middle.
		 */
		float Extinction = 0.0f;

		/**
		 * How far it is torn.
		 */
		float Torn = 0.0f;

		/**
		 * Which pattern of lobes it is cut by.
		 */
		float Pattern = 0.0f;

		/**
		 * How long ago it left the machine.
		 */
		float Age = 0.0f;

		/**
		 * How far along its pattern it lies, in its deviations.
		 */
		float Passed = 0.0f;

		/**
		 * Not used: keeps the layout's rows whole.
		 */
		FVector3f Unused = FVector3f::ZeroVector;
	};

	/**
	 * A light's rays as the shader reads them (`FSmokeRays`).
	 */
	struct FSmokeRays
	{
		/**
		 * Where they start.
		 */
		FVector3f Start = FVector3f::ZeroVector;

		/**
		 * Their first texel, its column in the low half and its row in the high.
		 */
		uint32 Texel = 0;

		/**
		 * The first ray's direction.
		 */
		FVector3f First = FVector3f::ZeroVector;

		/**
		 * How many there are across and up, packed as the texel is.
		 */
		uint32 Size = 0;

		/**
		 * What takes the first ray's direction to the last's of the same row.
		 */
		FVector3f Across = FVector3f::ZeroVector;

		/**
		 * How far along each ray its light begins.
		 */
		float Begins = 0.0f;

		/**
		 * What takes it to the last's of the same column.
		 */
		FVector3f Up = FVector3f::ZeroVector;

		/**
		 * Keeps the layout's rows whole.
		 */
		float Unused = 0.0f;
	};

	/**
	 * A light on the smoke as the shader reads it (`FSmokeLight`).
	 */
	struct FSmokeLight
	{
		/**
		 * Where its edges meet, or where it stands.
		 */
		FVector3f Apex = FVector3f::ZeroVector;

		/**
		 * The tangent of its field's half angle; 0 for a light that shines every way.
		 */
		float TanField = 0.0f;

		/**
		 * Its direction.
		 */
		FVector3f Axis = FVector3f::UpVector;

		/**
		 * How far from the apex it begins.
		 */
		float Start = 0.0f;

		/**
		 * Its intensity on the axis, less what its image holds back, candela.
		 */
		FVector3f Candelas = FVector3f::ZeroVector;

		/**
		 * The share of its field it is flat over.
		 */
		float FlatShare = 0.0f;

		/**
		 * Its image's right.
		 */
		FVector3f Right = FVector3f::ForwardVector;

		/**
		 * The first texel of its tile of the reach texture.
		 */
		uint32 Texel = 0;
	};

	/**
	 * A region of the LED wall or a wing as the shader reads it (`FSmokeRegion`).
	 */
	struct FSmokeRegion
	{
		/**
		 * Its middle.
		 */
		FVector3f Place = FVector3f::ZeroVector;

		/**
		 * How wide it is.
		 */
		float Wide = 0.0f;

		/**
		 * How high.
		 */
		float High = 0.0f;

		/**
		 * Where its middle lies on the screens' atlas (`ScreenAtlas`), texture coordinates.
		 */
		FVector2f OnAtlas = FVector2f::ZeroVector;

		/**
		 * Keeps the layout's rows whole.
		 */
		float Unused = 0.0f;
	};

	/**
	 * The puffs of a frame, listed by the boxes of air they reach into, so that a point of the air asks the few there.
	 */
	struct FSmokeLists
	{
		/**
		 * The puffs, the smallest first.
		 */
		TArray<FSmokePuffData> Puffs;

		/**
		 * Where each brick's list of the small ones begins in `Listed`, in the low 20 bits, and how many it holds.
		 */
		TArray<uint32> Bricks;

		/**
		 * The same for the wide ones, tile by tile.
		 */
		TArray<uint32> Tiles;

		/**
		 * The lists, one after another: places among the puffs, the smallest first in each.
		 */
		TArray<uint32> Listed;

		/**
		 * The box that holds them all, within the smoke's air; not valid where there are none.
		 */
		FBox Bounds = FBox(ForceInit);
	};

	/**
	 * A frame of the smoke as the pass takes it from the game thread.
	 */
	struct FSmokeFrame
	{
		/**
		 * The puffs in the air. The pass has nothing to do where there are none.
		 */
		FSmokeLists Lists;

		/**
		 * The rays of every light, in the stage plan.
		 */
		TArray<FSmokeRays> Rays;

		/**
		 * What each group of the pass follows: which light, and from which of its rays on.
		 */
		TArray<FUintVector2> Groups;

		/**
		 * The lights that shine on the smoke.
		 */
		TArray<FSmokeLight> Lights;

		/**
		 * A full white of the screens at their master level, nits.
		 */
		float WhiteNits = 0.0f;

		/**
		 * The light the hall scatters round the smoke, nits.
		 */
		FLinearColor HallNits = FLinearColor::Black;

		/**
		 * The haze's densities in the air (`StageHaze::Densities`, times its share).
		 */
		FLinearColor HazeDensities = FLinearColor::Black;

		/**
		 * What a beam loses to the haze, per metre.
		 */
		float BeamExtinction = 0.0f;

		/**
		 * The show's time, seconds.
		 */
		float Seconds = 0.0f;

		/**
		 * Where the stage stands in the world.
		 */
		FTransform Stage = FTransform::Identity;
	};

	/**
	 * A frame's smoke with what lights it: the rays of the lasers' stretches and of the lit heads, which the smoke
	 * follows as well, and the heads, the flames, the fountains and the strobes' flashes that shine on it.
	 */
	FSmokeFrame FrameOf(const FShowFrame& Frame, const UPerihelionFrameLight& Light, const FTransform& Stage);

	/**
	 * Lists a frame's puffs.
	 */
	FSmokeLists ListsOf(TConstArrayView<SmokePlume::FPuff> Puffs);

	/**
	 * The flames and the fountains of sparks that burn in a frame, as lights that shine every way.
	 */
	TArray<FSmokeLight> FiresOf(const FShowFrame& Frame);

	/**
	 * The strobe field's flash in a frame, three lights to a row of it. Each shines as it does toward a place, or as it
	 * does on its own axis where none is given; a strobe throws next to nothing far off that.
	 */
	TArray<FSmokeLight> FlashesOf(const FShowFrame& Frame, const TOptional<FVector>& Toward);

	/**
	 * The regions the screens' light on the smoke is worked out from,
	 * `StageSmokeLayout::SmokeWallRegions` of them: the LED wall's, then each wing's.
	 */
	TConstArrayView<FSmokeRegion> ScreenRegions();
}
