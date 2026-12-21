#pragma once

#include "CoreMinimal.h"

#include "LaserPersonality.h"
#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The lasers' beams as the hall shows them and the camera records them. Each projector draws its fan as one beam its scanners carry from ray to ray (`FLaserPersonality`): it dwells on each lit
 * ray in turn and jumps to the next with the beam blanked, so the rays share the projector's light, and one pass over the fan takes a few milliseconds. The camera's exposure of 1/200 s catches
 * only the rays the scanners pass in it, so a frame shows each ray at the light it gathered in its exposure: a fan of a few rays shows whole and steady, a fan of many flickers from frame to frame
 * with some rays missing, as on any concert's video. A ray stands still for its whole dwell (a pattern moves by degrees a second, the scanners by thousands), so a ray is never dashed.
 *
 * Every ray is a hair-thin line from its projector's aperture to the first surface of the hall it meets (the floor and its rake, the stage deck, the side walls, the ceiling, the back wall or the
 * upstage end), seen by the light the haze scatters out of it toward the camera, with a hot spot where it lands. The projector draws only within its scan field and blanks every ray its safety
 * zone masks: one that would cross the audience less than the clearance over the floor. Positions are metres in the stage plan's frame, angles degrees, time seconds: the scanners run
 * on the rig's devices' clock (`FShowFrame::DeviceSeconds`), so they flicker on while the desk holds and a capture's frozen moment shows the same rays in every world.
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

	/** The projectors' class. */
	inline constexpr const FLaserPersonality& Personality = LaserPersonalities::ShowLaser;

	/** A beam's radius as it leaves the aperture, metres: half the personality's beam. */
	inline constexpr double BeamRadius = LaserPersonalities::ShowLaser.BeamDiameterMetres / 2.0;

	/** How far a beam typically runs before it lands, metres: from the stage to the back of the floor (an estimate from the hall's plan; the spot keeps one size whatever the throw). */
	inline constexpr double TypicalThrowMetres = 45.0;

	/** The radius of the spot a beam lights where it lands, metres: the aperture's radius widened by the divergence over a typical throw. */
	inline constexpr double SpotRadius = BeamRadius + TypicalThrowMetres * LaserPersonalities::ShowLaser.DivergenceRadians / 2.0;

	/** The output below which a ray is dark and the projector does not draw it: a 255th of full. */
	inline constexpr double DarkLevel = 1.0 / 255.0;

	/** The camera's exposure the frame records, seconds: the 1/200 s the image's exposure is set for (`ImageExposure`), ending at the frame's moment. */
	inline constexpr double ExposureSeconds = 1.0 / 200.0;

	/** Why a ray is dark. */
	enum class EBeamDark : uint8
	{
		/** It is lit. */
		None,

		/** Its output is under `DarkLevel`, so the projector does not draw it, or the scanners did not pass it in the exposure. */
		Unlit,

		/** It lies outside the projector's scan field: the controller clips it, so it is not drawn. */
		OutOfScan,

		/** It would cross the audience less than the clearance over the floor: the projector's safety zone blanks it where it is drawn. */
		Masked,
	};

	/** One beam as drawn. */
	struct FBeamLine
	{
		/** Whether it shows: lit, drawn, unmasked and in the camera's exposure. */
		bool bIsLit = false;

		/** Why it is dark, or `None`. */
		EBeamDark Dark = EBeamDark::Unlit;

		/** Where it leaves its projector's aperture, metres. */
		FVector Start = FVector::ZeroVector;

		/** Where it meets the hall, metres. */
		FVector End = FVector::ZeroVector;

		/** The luminous flux the camera records of it, linear colour times lumens: its flux while drawn times the share of the exposure the scanners spent on it. */
		FLinearColor Flux = FLinearColor::Black;

		/** Its flux averaged over time, as the eye sees it, linear colour times lumens: its flux while drawn times its share of the projector's scan. */
		FLinearColor MeanFlux = FLinearColor::Black;
	};

	/** One projector's pass over its fan. */
	struct FScan
	{
		/** How many rays it draws. */
		int32 Drawn = 0;

		/** How long one pass takes, seconds: every drawn ray's dwell and the blanked jumps between them; 0 where it draws none. */
		double PassSeconds = 0.0;

		/** The share of the pass the beam is on: the dwells over the pass, 1 for a single ray, which needs no jump. */
		double OnShare = 0.0;
	};

	/** Where a projector of a bank points its scanners' middle: bearing and elevation, degrees, the bearing for the right side's projector (the left's mirrors it). */
	struct FScanAim
	{
		double Bearing = 0.0;
		double Elevation = 0.0;
	};

	/**
	 * The aim of a projector: the middle of the field its bank's looks span (bearings toward the centre line negative), each mount turned to it. Read off the score by sampling every pattern and
	 * cue of the bank at every phase; where a look spans more than the scan angle, its outer rays lie outside the field and are not drawn.
	 */
	PERIHELION_API FScanAim AimOf(const FLaserProjector& Projector);

	/** A beam's direction in the stage plan, of unit length: its bearing about the up axis (0 toward the audience, positive toward +x), then its elevation. */
	PERIHELION_API FVector Direction(const FLaserBeam& Beam);

	/** How far a ray from a point inside the hall runs before it meets one of the hall's surfaces, metres. */
	PERIHELION_API double ReachInHall(const FVector& Origin, const FVector& Direction);

	/** The luminous flux of a projector's beam while it is drawn at full output, linear colour times lumens, for a colour's channels, each the modulation of its diode line, 0 to 1. */
	PERIHELION_API FLinearColor DrawnFlux(const FLinearColor& Channels);

	/** Whether a ray lies within its projector's scan field. */
	PERIHELION_API bool IsInScan(const FLaserProjector& Projector, const FLaserBeam& Beam);

	/** The least height over the floor at which a line crosses the audience (in front of the apron's edge, between the side walls), metres; none where it does not cross it. */
	PERIHELION_API TOptional<double> AudienceClearance(const FVector& Start, const FVector& End);

	/** A projector's pass over its fan in a frame. */
	PERIHELION_API FScan ScanOf(const FShowFrame& Frame, const FLaserProjector& Projector);

	/** Every beam of a frame as drawn, in `FShowFrame::LaserBeams` order; `Lines` holds `LaserBeamCount`. */
	PERIHELION_API void LinesOf(const FShowFrame& Frame, TArrayView<FBeamLine> Lines);

	/** Beam `Index` (0 to `LaserBeamCount - 1`) of a frame as drawn. */
	PERIHELION_API FBeamLine LineOf(const FShowFrame& Frame, int32 Index);
}
