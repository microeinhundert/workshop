#pragma once

#include "CoreMinimal.h"

/**
 * The front-of-house position: the island in the audience the show is mixed and lit from, on the stage's centre line.
 * It is the one place of the floor with working light of its own through the show.
 *
 * The place and the size are an arena tour's, as its sound engineer describes them (FRONT of HOUSE, "From Where I
 * Sit", fohonline.com, read 2026-12-22): the mix stands about 110 feet from the front of the stage, on 12 feet across
 * by 10 deep of the arena's floor, with bike racks between it and the seats, and behind it the lighting stands on a
 * riser 12 feet across, 8 deep and one high. The desks are of the class such a tour brings: a DiGiCo Quantum 7 for the
 * sound, 1,496 by 875 by 503 mm (digico.biz), its armrest 40 inches over the floor as that article has it, and a
 * grandMA3 full-size for the light, 1,256 by 871 by 255 mm with two desk lights (MA Lighting's manual). Neither maker
 * says how bright its screens are: what they show and at how many nits is the finish's (`EFinish::DeskSheet`).
 *
 * Positions are metres in the stage plan's frame.
 */
namespace Perihelion::FrontOfHouse
{
	/**
	 * Half the width of the sound's floor and of the lighting's riser: 12 feet across in all.
	 */
	inline constexpr double HalfWidth = 1.83;

	/**
	 * Where the sound's floor begins, toward the stage: 33.5 m from the front of the deck.
	 */
	inline constexpr double FrontZ = 39.0;

	/**
	 * Where the lighting's riser begins, 10 feet behind that.
	 */
	inline constexpr double RiserZ = FrontZ + 3.05;

	/**
	 * Where the riser ends, 8 feet on.
	 */
	inline constexpr double BackZ = RiserZ + 2.44;

	/**
	 * The riser's height: a foot.
	 */
	inline constexpr double RiserHeight = 0.305;

	/**
	 * Where the sound's desk stands: the middle of its foot.
	 */
	inline const FVector SoundDesk(0.0, 0.0, FrontZ + 0.95);

	/**
	 * Where the lighting's desk stands on the riser.
	 */
	inline const FVector LightDesk(-0.62, RiserHeight, RiserZ + 0.75);

	/**
	 * Where the table with the lasers' and the screens' computers stands beside it.
	 */
	inline const FVector VideoTable(0.98, RiserHeight, RiserZ + 0.75);

	/**
	 * How far the barriers' line runs in front of the sound's floor.
	 */
	inline constexpr double BarrierMargin = 0.6;

	/**
	 * The barriers round it, one placement per section of `StageAssets::BarricadeMesh`, whose braced foot points in: a
	 * section is missing at the back, where the crew comes and goes.
	 */
	PERIHELION_API TArray<FTransform> Barriers();

	/**
	 * What the audience leaves free: the barriers' line and the width of a person past it.
	 */
	PERIHELION_API FBox Footprint();

	/**
	 * A lamp on a gooseneck over a desk.
	 */
	struct FDeskLamp
	{
		/**
		 * Where its neck leaves the desk.
		 */
		FVector Foot = FVector::ZeroVector;

		/**
		 * Where its head hangs.
		 */
		FVector Head = FVector::ZeroVector;

		/**
		 * The way it shines, of unit length.
		 */
		FVector Beam = FVector::DownVector;
	};

	/**
	 * The desks' lamps: one over the sound's desk, two over the lighting's.
	 */
	PERIHELION_API TArray<FDeskLamp> Lamps();

	/**
	 * A lamp's intensity on its axis at full, candela: 398 lux at 12 inches (Littlite's 18-inch LED console lamp, its
	 * specification sheet).
	 */
	inline constexpr double LampCandelas = 37.0;

	/**
	 * The share of that the crew leaves on during a show: enough to read a label by, an estimate.
	 */
	inline constexpr double LampShare = 0.4;

	/**
	 * The lamps' white, kelvin (the same sheet).
	 */
	inline constexpr double LampKelvin = 4000.0;

	/**
	 * One of the crew.
	 */
	struct FCrewMember
	{
		/**
		 * Where their feet stand.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * Which way they face, degrees about the plan's up axis, 0 at the stage.
		 */
		double Facing = 0.0;
	};

	/**
	 * The crew at their places: the sound engineer and the system's technician on the floor, the lighting's operator
	 * and the video's on the riser.
	 */
	PERIHELION_API TConstArrayView<FCrewMember> Crew();
}
