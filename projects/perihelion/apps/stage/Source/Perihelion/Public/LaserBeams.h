#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The lasers' beams as the hall shows them: each a hair-thin line from its projector's aperture to the first surface of the hall it meets (the floor and its rake, the stage deck, the side walls,
 * the ceiling, the back wall or the upstage end), seen by the light the haze scatters out of it toward the camera, and a hot spot where it lands. Positions are metres in the stage plan's frame,
 * angles degrees.
 */
namespace Perihelion::LaserBeams
{
	/** The beams' mesh, a rod a metre long and a metre round along the plan's +z, which each instance scales to a beam or to its landing spot. The Generator writes it with its material. */
	inline constexpr const TCHAR* BeamMesh = TEXT("SM_LaserBeam");

	/**
	 * The beams' material: light added over the scene, the luminance the haze scatters out of a beam toward the camera (its flux times the haze's scattering times the haze's phase function at
	 * the angle between the beam and the view, over the width the beam is drawn with), sparkling where droplets drift through it; and for a landing spot, the flux the hall's dark paint throws
	 * back over the spot. Drawn at least a pixel wide, its light spread to match.
	 */
	inline constexpr const TCHAR* BeamMaterial = TEXT("M_LaserBeam");

	/** The custom data floats per instance: the flux in linear colour (lumens, 3), the beam's direction in Unreal's axes (3), and 1 for a landing spot or 0 for a beam. */
	inline constexpr int32 InstanceDataFloats = 7;

	/** A beam's radius as it leaves the aperture, metres. */
	inline constexpr double BeamRadius = 0.002;

	/** The radius of the spot a beam lights where it lands, metres: it has spread to a few centimetres across the hall. */
	inline constexpr double SpotRadius = 0.025;

	/** The luminous flux in one beam at full output, lumens: an arena projector's 30 W of white light (about 6,000 lm) split over the fifteen beams of its fan. */
	inline constexpr double BeamFlux = 400.0;

	/** The output below which a beam is dark: a 255th of full. */
	inline constexpr double DarkLevel = 1.0 / 255.0;

	/** One beam as drawn. */
	struct FBeamLine
	{
		/** Whether it shows. */
		bool bIsLit = false;

		/** Where it leaves its projector's aperture, metres. */
		FVector Start = FVector::ZeroVector;

		/** Where it meets the hall, metres. */
		FVector End = FVector::ZeroVector;

		/** Its luminous flux, linear colour times lumens. */
		FLinearColor Flux = FLinearColor::Black;
	};

	/** A beam's direction in the stage plan, of unit length: its bearing about the up axis (0 toward the audience, positive toward +x), then its elevation. */
	PERIHELION_API FVector Direction(const FLaserBeam& Beam);

	/** How far a ray from a point inside the hall runs before it meets one of the hall's surfaces, metres. */
	PERIHELION_API double ReachInHall(const FVector& Origin, const FVector& Direction);

	/** Beam `Index` (0 to `LaserBeamCount - 1`) of a frame as drawn. */
	PERIHELION_API FBeamLine LineOf(const FShowFrame& Frame, int32 Index);
}
