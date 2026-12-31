#pragma once

#include "CoreMinimal.h"

#include "LaserBeams.h"
#include "ShowFrame.h"

class UPerihelionFrameLight;

/**
 * What lights the confetti in a frame, as its passes read it (`Shaders/ConfettiLight.usf`): plain
 * data laid out as the shader's structures are. Positions are metres on the stage plan.
 */
namespace Perihelion::ConfettiLight
{
	/**
	 * A region of the LED wall, a wing or a flown screen as the shader reads it (`FConfettiRegion`).
	 */
	struct FRegion
	{
		/**
		 * Its middle.
		 */
		FVector3f Place = FVector3f::ZeroVector;

		/**
		 * How large it is, square metres.
		 */
		float Area = 0.0f;

		/**
		 * The way it faces.
		 */
		FVector3f Normal = FVector3f::ForwardVector;

		/**
		 * How wide it is.
		 */
		float Wide = 1.0f;

		/**
		 * Where its middle lies on the screens' atlas (`ScreenAtlas`), texture coordinates.
		 */
		FVector2f OnAtlas = FVector2f::ZeroVector;

		/**
		 * Keeps the layout's rows whole.
		 */
		FVector2f Unused = FVector2f::ZeroVector;
	};

	/**
	 * Every screen region by region, the flown ones where the frame's trusses hold them.
	 */
	TArray<FRegion> RegionsOf(const FShowFrame& Frame);

	/**
	 * The flames and the fountains that burn in a frame and the strobes' flashes, two rows to each: where its light
	 * comes from, then 1 for a strobe's, which goes only where its bar throws it, and 0 for a fire's; and its candela.
	 */
	TArray<FVector4f> FiresOf(const FShowFrame& Frame);

	/**
	 * Stretches of the lasers' figures as the shaders read them (`Shaders/StageConfettiLasers.ush`),
	 * in the stage's own space, `ConfettiLaserRows` rows to each: the aperture, centimetres, and how
	 * far its first edge runs to the hall's surfaces; that edge's direction and how far the other
	 * one runs; the other's direction and where its run in the reach texture begins, counted row by
	 * row; and its flux, lumens. Each stretch comes with its rays, in the same order.
	 */
	TArray<FVector4f> LasersOf(TConstArrayView<LaserBeams::FBeamLine> Lines, TConstArrayView<FLightRays> Rays);

	/**
	 * All that lights the confetti in a frame.
	 */
	struct FLight
	{
		/**
		 * The lit heads' beams, one after another, each the numbers its shaft's
		 * instance holds (`RigLights::BeamDataFloats`), four to a row.
		 */
		TArray<FVector4f> Beams;

		/**
		 * How fast they thin in the haze, a metre.
		 */
		float BeamExtinction = 0.0f;

		/**
		 * The stretches of the lasers' figures (`LasersOf`).
		 */
		TArray<FVector4f> Lasers;

		/**
		 * Every screen region by region.
		 */
		TArray<FRegion> Regions;

		/**
		 * What burns, two rows to a light.
		 */
		TArray<FVector4f> Fires;

		/**
		 * What the hall throws back of the rig's light from every way, nits.
		 */
		FLinearColor HallNits = FLinearColor::Black;

		/**
		 * A full white of the screens at their master level, nits.
		 */
		float WhiteNits = 0.0f;
	};

	/**
	 * What lights the confetti in a frame of the show, by the frame's light.
	 */
	FLight LightOf(const FShowFrame& Frame, const UPerihelionFrameLight& Light);
}
