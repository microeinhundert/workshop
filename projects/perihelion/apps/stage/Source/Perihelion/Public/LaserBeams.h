#pragma once

#include "CoreMinimal.h"

#include "LaserPersonality.h"
#include "LightReach.h"
#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The lasers' light as a hall shows it. A projector has one beam, which its scanners carry along the figure of its look
 * (`FLaserState`) hundreds of times a second: where the beam runs on it fills a sheet, a wave or a tunnel with light,
 * and where the controller holds it at a point and blanks the way to the next it stands as a beam. An eye and a show
 * photograph see the mean of those passes, a steady figure ("scanned more than 20 times per second, it appears static
 * to the human eye", Kvant Spectrum manual v181220, p. 5), so each stretch of the figure carries the projector's flux
 * times the share of a pass the beam spends on it: a beam alone carries it all, a sheet spreads it over its angle, and
 * the ends of a line, where the controller holds the beam while it switches, stand brighter than the line between.
 *
 * The light leaves the aperture, stops at the first solid thing in its way (`UPerihelionLightReach`),
 * and is seen by what the haze scatters out of it toward the camera, by the spot it lights where it
 * lands, and by the glow of the projector's window. The projector draws only within its scan field,
 * and its safety zone blanks whatever would cross the audience under the clearance.
 *
 * Positions are metres in the stage plan's frame, angles degrees.
 */
namespace Perihelion::LaserBeams
{
	/**
	 * The mesh every stretch of light is drawn with: a box from -1 to 1 across and up and from 0
	 * to 1 along the plan's +z, its faces turned inward so each ray through it draws one face,
	 * which the material shapes to the stretch. The Generator writes it with its material.
	 */
	inline constexpr const TCHAR* BeamMesh = TEXT("SM_LaserBeam");

	/**
	 * The material: light added over the scene, integrated along
	 * each view ray through the stretch (`Shaders/StageLaser.ush`).
	 */
	inline constexpr const TCHAR* BeamMaterial = TEXT("M_LaserBeam");

	/**
	 * The material's texture that holds how far the lights reach (`UPerihelionLightReach`).
	 */
	inline constexpr const TCHAR* ReachesParameter = TEXT("Reaches");

	/**
	 * Where an instance holds the aperture, Unreal's world, centimetres, three floats.
	 * The dust reads the same numbers in rows of four (`Shaders/StageLaserData.ush`).
	 */
	inline constexpr int32 ApertureData = 0;

	/**
	 * Where it holds the way the stretch's first edge runs, a unit vector of that world, three floats.
	 */
	inline constexpr int32 FromData = 3;

	/**
	 * Where it holds the way its other edge does, three floats.
	 */
	inline constexpr int32 ToData = 6;

	/**
	 * Where it holds how far the first edge runs to the hall's own surfaces, centimetres.
	 */
	inline constexpr int32 FromReachData = 9;

	/**
	 * Where it holds how far the other does, centimetres.
	 */
	inline constexpr int32 ToReachData = 10;

	/**
	 * Where it holds the flux, linear colour times lumens, three floats.
	 */
	inline constexpr int32 FluxData = 11;

	/**
	 * Where it holds the point along the figure the first edge lies at (`FStretch`).
	 */
	inline constexpr int32 FirstPointData = 14;

	/**
	 * Where it holds the point the other lies at.
	 */
	inline constexpr int32 LastPointData = 15;

	/**
	 * Where it holds the first texel of the stretch's run in the reach texture, two floats.
	 */
	inline constexpr int32 RunData = 16;

	/**
	 * How many floats an instance holds.
	 */
	inline constexpr int32 InstanceDataFloats = 18;

	/**
	 * How far an instance's box reaches past its stretch of light on every side, metres: room for the soft edge
	 * and for the pixels the material keeps a thin beam on, so the engine never culls light the box holds.
	 */
	inline constexpr double BoxMargin = 0.5;

	/**
	 * The projectors' class.
	 */
	inline constexpr const FLaserPersonality& Personality = LaserPersonalities::ShowLaser;

	/**
	 * The output below which a projector is dark: a 255th of full.
	 */
	inline constexpr double DarkLevel = 1.0 / 255.0;

	/**
	 * The most beams a figure is drawn as.
	 */
	inline constexpr int32 MaximumBeams = 48;

	/**
	 * How finely a figure that is scanned whole is cut into stretches, degrees along a flat line; a bent one is cut
	 * into the most there are. A stretch is flat, so this is how closely the light follows a curve.
	 */
	inline constexpr double StretchDegrees = 1.0;

	/**
	 * The most stretches a figure is cut into, and the most a projector draws with
	 * the held ends of its lit runs (a lit stretch that wraps round the figure's end,
	 * and a wave that leaves the scan field at its crests, make at most six runs).
	 */
	inline constexpr int32 MaximumSteps = 60;
	inline constexpr int32 MaximumStretches = MaximumSteps + 12;

	/**
	 * How many waves a line with a height is bent into.
	 */
	inline constexpr double WavesPerLine = 1.5;

	/**
	 * One stretch of a figure in the scan field: the beam running from one point to another, or held at one.
	 */
	struct FStretch
	{
		/**
		 * Its two ends, degrees off the projector's axis, across and up; the same point where the beam is held.
		 */
		FVector2D From = FVector2D::ZeroVector;
		FVector2D To = FVector2D::ZeroVector;

		/**
		 * The share of a pass the beam spends on it, 0 to 1.
		 */
		double Share = 0.0;

		/**
		 * Which of the controller's points along the figure its two ends lie at,
		 * counted from the figure's start: the mirrors slow a little at every point,
		 * which a sheet shows as fine streaks. The same number where the beam is held.
		 */
		double FirstPoint = 0.0;
		double LastPoint = 0.0;
	};

	/**
	 * One pass of a projector's scanners over its figure.
	 */
	struct FScan
	{
		/**
		 * The stretches the beam is on for, in the order the scanners draw them.
		 */
		TArray<FStretch, TInlineAllocator<MaximumStretches>> Stretches;

		/**
		 * How long the pass takes, seconds, the blanked jumps with it; 0 where nothing is drawn.
		 */
		double PassSeconds = 0.0;
	};

	/**
	 * One stretch of light in the hall: the wedge between two edges that
	 * leave the aperture together, a single beam where they are one.
	 */
	struct FBeamLine
	{
		/**
		 * The projector it leaves, by its place in `RigLayout::LaserProjectors()`.
		 */
		int32 Projector = 0;

		/**
		 * The aperture it leaves, metres.
		 */
		FVector Start = FVector::ZeroVector;

		/**
		 * Where its first edge meets the hall's own surfaces, metres: as far as its light gets with nothing in its way.
		 */
		FVector FromEnd = FVector::ZeroVector;

		/**
		 * Where its other edge does.
		 */
		FVector ToEnd = FVector::ZeroVector;

		/**
		 * The mean flux it carries, linear colour times lumens.
		 */
		FLinearColor Flux = FLinearColor::Black;

		/**
		 * Which points along the figure its edges lie at (`FStretch`).
		 */
		double FirstPoint = 0.0;
		double LastPoint = 0.0;
	};

	/**
	 * The pass a projector's scanners make over a look, whatever its level.
	 */
	PERIHELION_API FScan ScanOf(const FLaserState& Look);

	/**
	 * Every stretch of light the lasers draw in a frame, projector by projector, among the
	 * cameras that stand in the hall, metres; what a safety zone blanks is left out and
	 * what it dims carries less. The lines replace what the array held, whose room is kept.
	 */
	PERIHELION_API void LinesOf(const FShowFrame& Frame, TConstArrayView<FVector> Cameras, TArray<FBeamLine>& Lines);

	/**
	 * The rays that find where a stretch's light ends, by its place among the frame's: they fan out from the aperture
	 * between its edges, a single one for a beam, into its own run of the reach texture.
	 */
	PERIHELION_API FLightRays RaysOf(const FBeamLine& Line, int32 Place);

	/**
	 * The direction in the stage plan, of unit length, of a point of a projector's scan field: its two angles are
	 * projected on a plane across the projector's axis, so a straight line in the field is a flat sheet in the hall.
	 */
	PERIHELION_API FVector Direction(const FLaserProjector& Projector, const FVector2D& Angles);

	/**
	 * The point of a projector's scan field a direction in the stage plan lies at, the inverse of `Direction`: how
	 * the score turns an aim in the hall into a look's pan and tilt. The direction must point ahead of the projector.
	 */
	PERIHELION_API FVector2D AnglesTo(const FLaserProjector& Projector, const FVector& Direction);

	/**
	 * Whether a point of the scan field lies in it: within half the scan angle of the axis, across and up.
	 */
	PERIHELION_API bool IsInField(const FVector2D& Angles);

	/**
	 * How far a ray from a point inside the hall runs before it meets one of the hall's surfaces, metres.
	 */
	PERIHELION_API double ReachInHall(const FVector& Origin, const FVector& Direction);

	/**
	 * The least height over the floor at which a line crosses the audience (in front of
	 * the apron's edge, between the side walls), metres; none where it does not cross it.
	 */
	PERIHELION_API TOptional<double> AudienceClearance(const FVector& Start, const FVector& End);

	/**
	 * The luminous flux of a projector's beam at full output, linear colour times
	 * lumens, for a colour's channels, each the modulation of its diode line, 0 to 1.
	 */
	PERIHELION_API FLinearColor DrawnFlux(const FLinearColor& Channels);
}
