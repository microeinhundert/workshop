#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "PerihelionCrowd.h"

/**
 * Who stands where on the audience floor: the crowd's design sheet and the function that lays it out. Positions are
 * metres in the stage plan's frame (x across, y up, z toward the back of the hall), turns degrees. The floor's extent,
 * the rake and the barrier are the venue's; the crowd's own facts (how many, how dense where, the clearings the Views
 * need) are written here once.
 */
namespace Perihelion::CrowdLayout
{
	/**
	 * The people on the floor (the design's 7,198).
	 */
	inline constexpr int32 PeopleCount = 7198;

	/**
	 * The look values of `EPerihelionCrowdLook`.
	 */
	inline constexpr int32 LookCount = PerihelionCrowdLookCount;

	/**
	 * The standing area: across the floor within 30.4 m of the centre line, from just behind the barrier's front face
	 * to two metres short of the back wall.
	 */
	inline constexpr double HalfWidth = 30.4;
	inline constexpr double FrontEdge = 6.81;
	inline constexpr double BackEdge = 70.4;

	/**
	 * The closest two people's centres come: shoulder to shoulder in the crush at the barrier.
	 */
	inline constexpr double MinimumSpacing = 0.42;

	/**
	 * Where on the floor plan the crowd looks when it watches the show: between the booth and the LED wall, on the
	 * centre line.
	 */
	inline constexpr double StageFocusZ = -8.0;

	/**
	 * The bounds of the albedos the crowd wears, linear sRGB: what a real person's skin and clothes reflect, so the
	 * hall's light falls on them as on people.
	 */
	namespace Albedo
	{
		/**
		 * The ColorChecker's two skin patches, whose pigments were matched to the reflectance of real skin, dark and
		 * light (sRGB 115, 82, 68 and 194, 150, 130), and the ends of the crowd's skin tones beyond them: the deepest
		 * about half the dark patch, the fairest a tenth over the light one. Skin reflects red the most and blue the
		 * least at every tone.
		 */
		inline constexpr FLinearColor DarkestSkin(0.077f, 0.038f, 0.026f);
		inline constexpr FLinearColor DarkSkin(0.171f, 0.084f, 0.058f);
		inline constexpr FLinearColor LightSkin(0.539f, 0.305f, 0.223f);
		inline constexpr FLinearColor LightestSkin(0.593f, 0.336f, 0.245f);

		/**
		 * The most a fabric or hair reflects in any channel: a fresh white cotton, before the wear and dust of a night
		 * on the floor.
		 */
		inline constexpr float ClothMaximum = 0.8f;

		/**
		 * The least a dyed fabric reflects in its weakest channel, as a share of its strongest: no dye is a pure
		 * primary, and the ColorChecker's red and yellow patches keep about a twentieth.
		 */
		inline constexpr float MinimumChroma = 0.06f;
	}

	/**
	 * An area kept free of people, a rectangle on the floor.
	 */
	struct FClearing
	{
		/**
		 * Its centre across and along the floor, metres.
		 */
		double X = 0.0;
		double Z = 0.0;

		/**
		 * Its half extents across and along the floor, metres.
		 */
		double HalfWidth = 0.0;
		double HalfDepth = 0.0;

		/**
		 * Whether a point of the floor lies in it.
		 */
		bool Contains(double PointX, double PointZ) const;
	};

	/**
	 * The clearings the Views need: the In crowd lens's own place, with the space ahead of it a person would leave to
	 * see the stage between heads; the Floor View's camera platform, at its places in acts 0 to 3 and in acts 4 and 5.
	 */
	inline constexpr FClearing Clearings[] = {
		{.X = 0.0, .Z = 26.4, .HalfWidth = 0.66, .HalfDepth = 1.05},
		{.X = 0.0, .Z = 34.0, .HalfWidth = 0.75, .HalfDepth = 0.75},
		{.X = 17.3, .Z = 32.0, .HalfWidth = 0.75, .HalfDepth = 0.75},
	};

	/**
	 * One person on the floor.
	 */
	struct FPerson
	{
		/**
		 * Where their feet stand, metres: on the floor, or on the rake behind 49 m.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * Which way they face, degrees about the plan's up axis: 0 looks along -z, at the stage, and a positive angle
		 * turns toward the audience's left (-x), as a View's yaw does.
		 */
		double Facing = 0.0;

		/**
		 * Their standing height, metres.
		 */
		double Height = 1.75;

		/**
		 * How broad they are against their body's mesh, as a scale across the shoulders and the chest.
		 */
		double Build = 1.0;

		/**
		 * Which body of the cast they are.
		 */
		int32 Body = 0;

		/**
		 * The small group they came with: people of one group stand together.
		 */
		int32 Group = 0;

		/**
		 * Whether they hold a phone, which they raise in quiet moments.
		 */
		bool bHoldsPhone = false;

		/**
		 * Their look, indexed by `EPerihelionCrowdLook`.
		 */
		TStaticArray<float, LookCount> Look;
	};

	/**
	 * The floor's height under a point, metres: 0 on the flat floor, rising 7.6 cm a metre on the rake.
	 */
	double FloorHeight(double Z);

	/**
	 * The facing of a person at a point of the floor who looks at the stage's focus.
	 */
	double FacingStage(double X, double Z);

	/**
	 * How many people stand on a square metre at a point of the floor: about 3 against the barrier, thinning through
	 * the middle of the hall to about 1 at the back, and thinner again toward the side walls, where people stand
	 * loosely.
	 */
	double Density(double X, double Z);

	/**
	 * The crowd for a seed: `PeopleCount` people in small groups, spread by `Density`, nobody in a clearing, on the
	 * barrier's far side of the floor, behind the back edge, or closer to anyone than `MinimumSpacing`; most face the
	 * stage, some of each group face each other. A body is drawn evenly from `BodyHeights`, the cast's standing
	 * heights, and each person's height from the adult spread about it. The same seed always gives the same crowd.
	 */
	TArray<FPerson> Lay(int32 Seed, TConstArrayView<double> BodyHeights);
}
