#pragma once

#include "CoreMinimal.h"

#include "Mechanics.h"

/**
 * What a kind of moving head is and is able to do, as its maker publishes it: the numbers the stage plans its rigging
 * with, the ranges and inventory a desk addresses, and the speeds its mechanics move at. Lengths are metres, angles
 * degrees, times seconds.
 *
 * The rig's heads are all one class, the flagship LED profile with framing shutters, modelled on Robe's FORTE with the
 * TE 1,000 W HP White LED engine. The sources, read December 2026:
 * - the datasheet, robe.cz/api/robe/pdfs/en/product/4220 (dated 16 April 2026): the mechanics' height, width and depth,
 *   the source, the optics, the effect inventory, the ranges and the strobe and iris rates;
 * - the dimension drawing "Robin Forte – Dimensions",
 *   robe.cz/res/downloads/exterior_dimensions/Robin_Forte-dimensions.pdf (14 July 2020), for the head and the yoke;
 * - Robe's photometric report (2022-04-13), printed in the FORTE leaflet of July 2025
 *   (robe.cz/res/downloads/catalogues/ROBE_FORTE_FS_leaflet_online_version.pdf), for the beam's intensity: 115,000 lx
 *   at 5 m on the axis at 5° (2,875,000 cd, 16,869 lm in the beam) and 2,520 lx at 5 m at 55° (63,000 cd, 40,607 lm);
 *   the 2026 datasheet rounds the first to 113,000 lx;
 * - Ayrton's photometry of the Domino Profile S, a head of the same class
 *   (ayrton.eu/wp-content/uploads/2021/10/Domino-Profile-S_photometry.pdf), for how the zoom's efficiency climbs
 *   between its ends: at a third of its range it already sends four fifths of its widest beam's flux.
 *
 * Robe publishes no speeds, so the FORTE's are those of its class as an independent reviewer timed them on the bench,
 * Mike Wood for Lighting&Sound America (mikewoodconsulting.com/articles):
 * - Martin's MAC Ultra Performance, the other flagship LED profile with framing shutters (June 2021): pan 540° in 4.5 s
 *   and 180° in 2.5 s, tilt 268° in 3.6 s and 180° in 2.8 s, zoom from end to end in .85 s and focus in .75 s: the
 *   motors that carry the head's weight and its large lenses;
 * - Robe's Esprite, the FORTE's smaller sister, whose imaging parts are built alike (January 2020): the iris in .25 s,
 *   a gobo's next slot in .3 s and its furthest in .7 s, the prism in .6 s, a framing blade in .4 s, the animation
 *   wheel in .25 s; and its optics in three groups, two that move for zoom and focus and a fixed output group, the
 *   frosts on the front moving one (page 88), which the lens glass draws (`Shaders/StageLens.ush`; the FORTE's
 *   datasheet gives its 13 lenses and its 180 mm output lens, not their groups);
 * - Clay Paky's Scenius Profile (September 2016): the framing module 90° in 1.5 s, the colour flags in .3 s at worst;
 *   Martin's MAC Quantum Profile (March 2015): the colour wheel's next slot in under .2 s, its furthest in .3 s.
 * No maker or review gives an acceleration: each is derived from the times above, less the time the motor control's
 * smoothing takes where a motor is smoothed (`Mechanics::FSmoothedMotion`). What no review timed is marked an estimate.
 * The colour wheel's filters are read from the datasheet's swatches, so they too are estimates.
 */
namespace Perihelion
{
	/**
	 * One filter of a colour wheel: its name and the share of each of red, green and blue it lets through, linear.
	 */
	struct FColorFilter
	{
		/**
		 * The maker's name and part number.
		 */
		const TCHAR* Name = TEXT("");

		/**
		 * The share of the open beam it passes in each of red, green and blue.
		 */
		FLinearColor Transmission = FLinearColor(1.0f, 1.0f, 1.0f);
	};

	/**
	 * The speeds of every moving part of a moving head, each in its own unit as the state holds it.
	 */
	struct FFixtureSpeeds
	{
		/**
		 * The pan, degrees, at a move speed of 1.
		 */
		Mechanics::FLimits Pan;

		/**
		 * The tilt, degrees, at a move speed of 1.
		 */
		Mechanics::FLimits Tilt;

		/**
		 * The dimmer, a share of full: the electronic dimmer's response, which the desk's fades sit on.
		 */
		Mechanics::FLimits Dimmer;

		/**
		 * The zoom lens's carriage, a share of its travel from the narrowest to the widest beam.
		 */
		Mechanics::FLimits Zoom;

		/**
		 * The focus lens's carriage, a share of its travel from the nearest to the furthest sharp distance.
		 */
		Mechanics::FLimits Focus;

		/**
		 * The iris, a share of its travel.
		 */
		Mechanics::FLimits Iris;

		/**
		 * The cyan, magenta and yellow flags and the colour correction, a share of their travel.
		 */
		Mechanics::FLimits Flags;

		/**
		 * The colour wheel, slots.
		 */
		Mechanics::FLimits ColorWheel;

		/**
		 * A gobo wheel's change of slot, slots.
		 */
		Mechanics::FLimits GoboWheel;

		/**
		 * A gobo's index and rotation, degrees.
		 */
		Mechanics::FLimits GoboRotation;

		/**
		 * A frost's paddle, a share of its travel.
		 */
		Mechanics::FLimits Frost;

		/**
		 * The prism's arm, a share of its travel into the beam.
		 */
		Mechanics::FLimits PrismInsertion;

		/**
		 * The prism's index and rotation, degrees.
		 */
		Mechanics::FLimits PrismRotation;

		/**
		 * The animation wheel's arm, a share of its travel into the beam.
		 */
		Mechanics::FLimits AnimationInsertion;

		/**
		 * The animation wheel's rotation, degrees.
		 */
		Mechanics::FLimits AnimationRotation;

		/**
		 * A framing blade's insertion, a share of its travel.
		 */
		Mechanics::FLimits BladeInsertion;

		/**
		 * A framing blade's angle, degrees.
		 */
		Mechanics::FLimits BladeAngle;

		/**
		 * The framing module's rotation, degrees.
		 */
		Mechanics::FLimits FramingRotation;
	};

	/**
	 * One kind of moving head.
	 */
	struct FFixturePersonality
	{
		/**
		 * The whole fixture with its head pointing along the pan axis, from the base's floor to the head's front: 843
		 * mm.
		 */
		double Height = 0.0;

		/**
		 * The base across the yoke's plane, the fixture's widest part: 483.5 mm.
		 */
		double BaseWidth = 0.0;

		/**
		 * The base across the other way: 335.5 mm.
		 */
		double BaseDepth = 0.0;

		/**
		 * The tilt axis above the base's floor: 491 mm.
		 */
		double TiltAxisHeight = 0.0;

		/**
		 * The head's front (its lens bezel) ahead of the tilt axis: 352 mm of its 624.5 mm length.
		 */
		double FrontReach = 0.0;

		/**
		 * The head's depth across the tilt axis's normal, its widest section: 288.5 mm.
		 */
		double HeadDepth = 0.0;

		/**
		 * The yoke's arms across their outer faces: 455 mm.
		 */
		double YokeWidth = 0.0;

		/**
		 * The front lens's diameter: 180 mm.
		 */
		double LensDiameter = 0.0;

		/**
		 * The source's light out of the fixture, lumens, in an integrating sphere: 50,000 lm (40,000 lm on a
		 * goniophotometer) of the engine's 82,000 lm.
		 */
		double Lumens = 0.0;

		/**
		 * The intensity on the beam's axis at full at the narrowest zoom, candela: 2,875,000 cd (the photometric
		 * report).
		 */
		double NarrowestCandelas = 0.0;

		/**
		 * The intensity on the beam's axis at full at the widest zoom, candela: 63,000 cd (the photometric report).
		 */
		double WidestCandelas = 0.0;

		/**
		 * How the light follows the dimmer: its level raised to this. 2 is the square law, which a large LED profile
		 * dims by unless a desk picks another curve, since the eye takes a quarter of the light for about half: the
		 * default of the class's heads in the reviews above, which find it smooth down to the lowest levels.
		 */
		double DimmerExponent = 1.0;

		/**
		 * How the flux in the beam climbs from the narrowest zoom to the widest: it falls short of the widest beam's by
		 * this power of the zoom's remaining share of its range (Ayrton's curve).
		 */
		double ZoomEfficiencyExponent = 1.0;

		/**
		 * The source's colour temperature, kelvin: 6,700 K, CRI 70.
		 */
		double SourceKelvin = 0.0;

		/**
		 * The colour temperature at the colour correction's warmest, kelvin: 3,000 K.
		 */
		double WarmestKelvin = 0.0;

		/**
		 * What the colour correction at its warmest passes of red, green and blue, linear: a 6,700 K blackbody's light
		 * turned into a 3,000 K one's (CIE 1931 2°, Rec. 709).
		 */
		FLinearColor WarmestTransmission = FLinearColor(1.0f, 1.0f, 1.0f);

		/**
		 * What a cyan, magenta or yellow flag fully in the beam still passes of the band it removes. An estimate.
		 */
		double FlagLeak = 0.0;

		/**
		 * The pan's whole travel, degrees, centred on 0: 540°.
		 */
		double PanTravel = 0.0;

		/**
		 * The tilt's whole travel, degrees, centred on the base's axis: 270°, so the head reaches 135° from the axis
		 * either way.
		 */
		double TiltTravel = 0.0;

		/**
		 * The narrowest beam, degrees, full angle: 5°.
		 */
		double NarrowestZoom = 0.0;

		/**
		 * The widest beam, degrees, full angle: 55°.
		 */
		double WidestZoom = 0.0;

		/**
		 * The nearest distance the focus makes the image sharp at, metres. An estimate.
		 */
		double NearestFocus = 0.0;

		/**
		 * The furthest distance the focus makes the image sharp at, metres. An estimate.
		 */
		double FurthestFocus = 0.0;

		/**
		 * The iris's smallest opening, a share of the open gate's diameter. An estimate.
		 */
		double SmallestIris = 0.0;

		/**
		 * How far the light frost softens the beam, degrees: the 1° MagFrost paddle.
		 */
		double LightFrostDegrees = 0.0;

		/**
		 * How far the heavy frost softens the beam, degrees: the 5° MagFrost paddle.
		 */
		double HeavyFrostDegrees = 0.0;

		/**
		 * The fastest strobe, flashes a second: 20 Hz.
		 */
		double FastestStrobe = 0.0;

		/**
		 * The fastest iris pulse, a second: 3 Hz.
		 */
		double FastestIrisPulse = 0.0;

		/**
		 * The angle each framing blade turns either way, degrees: ±25°.
		 */
		double BladeTurn = 0.0;

		/**
		 * The angle the framing module turns either way, degrees: ±60°.
		 */
		double FramingTurn = 0.0;

		/**
		 * A rotating gobo's image diameter: 25 mm.
		 */
		double GoboImageDiameter = 0.0;

		/**
		 * The animation wheel's diameter: 112 mm.
		 */
		double AnimationWheelDiameter = 0.0;

		/**
		 * The colour wheel's filters, slot 1 on (slot 0 is open): colour wheel 1 of the datasheet, five dichroics.
		 */
		TArrayView<const FColorFilter> ColorWheel;

		/**
		 * The rotating gobo wheel's gobos, slot 1 on (slot 0 is open): rotating gobo wheel 1, six.
		 */
		TArrayView<const TCHAR* const> RotatingGobos;

		/**
		 * The gobos of the wheel the state calls static, slot 1 on (slot 0 is open): rotating gobo wheel 2, six, used
		 * without turning its gobos.
		 */
		TArrayView<const TCHAR* const> StaticGobos;

		/**
		 * The speeds of its moving parts.
		 */
		FFixtureSpeeds Speeds;

		/**
		 * The radius of the circle the yoke and head sweep about the pan axis through a whole pan at every tilt: the
		 * head's front at its widest section, swung out to the horizontal. An upper bound, since the drawing gives the
		 * head's depth and not its front's outline.
		 */
		double PanSweepRadius() const
		{
			return FMath::Max(FMath::Sqrt(FMath::Square(FrontReach) + FMath::Square(HeadDepth / 2.0)), YokeWidth / 2.0);
		}

		/**
		 * The furthest the tilt reaches from the base's axis, degrees.
		 */
		double FurthestTilt() const
		{
			return TiltTravel / 2.0;
		}

		/**
		 * The furthest the pan reaches either way from 0, degrees.
		 */
		double FurthestPan() const
		{
			return PanTravel / 2.0;
		}

		/**
		 * The front lens's radius, metres.
		 */
		double LensRadius() const
		{
			return LensDiameter / 2.0;
		}
	};

	namespace Personalities
	{
		/**
		 * Colour wheel 1 of the FORTE, its swatches read as linear transmissions, each normalised to its brightest
		 * band: estimates.
		 */
		inline constexpr FColorFilter ProfileColorWheel[] = {
			{TEXT("Red 14070483"), FLinearColor(1.0f, 0.0469f, 0.0596f)},
			{TEXT("Blue 14070484"), FLinearColor(0.0f, 0.2325f, 1.0f)},
			{TEXT("Light red 14070485"), FLinearColor(1.0f, 0.0929f, 0.0772f)},
			{TEXT("Green 14070486"), FLinearColor(0.0f, 1.0f, 0.2158f)},
			{TEXT("Deep blue 14070487"), FLinearColor(0.2008f, 0.1859f, 1.0f)},
		};

		/**
		 * Rotating gobo wheel 1 of the FORTE: breakups and aerials, by their look and part number.
		 */
		inline constexpr const TCHAR* ProfileRotatingGobos[] = {
			TEXT("Tangle 15020396"),
			TEXT("Slashes 15020397"),
			TEXT("Leaves 15020398"),
			TEXT("Grain 15020399"),
			TEXT("Shards 15020400"),
			TEXT("Water glass 15040025"),
		};

		/**
		 * Rotating gobo wheel 2 of the FORTE: breakups and aerials, by their look and part number.
		 */
		inline constexpr const TCHAR* ProfileStaticGobos[] = {
			TEXT("Three rings 15020401"),
			TEXT("Dash ring 15020402"),
			TEXT("Dots 15020403"),
			TEXT("Blades 15020404"),
			TEXT("Stars 15020405"),
			TEXT("Gravel 15020406"),
		};

		/**
		 * The rig's moving head: Robe's FORTE, from the datasheet and the dimension drawing named above, its speeds
		 * those its class was timed at.
		 */
		inline constexpr FFixturePersonality Profile{
			.Height = 0.843,
			.BaseWidth = 0.4835,
			.BaseDepth = 0.3355,
			.TiltAxisHeight = 0.491,
			.FrontReach = 0.352,
			.HeadDepth = 0.2885,
			.YokeWidth = 0.455,
			.LensDiameter = 0.18,
			.Lumens = 50000.0,
			.NarrowestCandelas = 2875000.0,
			.WidestCandelas = 63000.0,
			.DimmerExponent = 2.0,
			.ZoomEfficiencyExponent = 3.0,
			.SourceKelvin = 6700.0,
			.WarmestKelvin = 3000.0,
			.WarmestTransmission = FLinearColor(1.0f, 0.5040f, 0.1488f),
			.FlagLeak = 0.02,
			.PanTravel = 540.0,
			.TiltTravel = 270.0,
			.NarrowestZoom = 5.0,
			.WidestZoom = 55.0,
			.NearestFocus = 2.0,
			.FurthestFocus = 100.0,
			.SmallestIris = 0.1,
			.LightFrostDegrees = 1.0,
			.HeavyFrostDegrees = 5.0,
			.FastestStrobe = 20.0,
			.FastestIrisPulse = 3.0,
			.BladeTurn = 25.0,
			.FramingTurn = 60.0,
			.GoboImageDiameter = 0.025,
			.AnimationWheelDiameter = 0.112,
			.ColorWheel = ProfileColorWheel,
			.RotatingGobos = ProfileRotatingGobos,
			.StaticGobos = ProfileStaticGobos,
			// The times the class was measured at, above. Estimates: the dimmer's response, the frosts, a blade's turn,
			// and the rotations of the gobos, the prism and the animation wheel (the Esprite spins a gobo at 194 turns
			// a minute and its prism at 120).
			.Speeds =
				{
					.Pan = {.Speed = 185.0, .Acceleration = 124.0},
					.Tilt = {.Speed = 110.0, .Acceleration = 102.0},
					.Dimmer = {.Speed = 40.0, .Acceleration = 4000.0},
					.Zoom = {.Speed = 1.8, .Acceleration = 9.0},
					.Focus = {.Speed = 2.1, .Acceleration = 11.5},
					.Iris = {.Speed = 6.0, .Acceleration = 72.0},
					.Flags = {.Speed = 5.0, .Acceleration = 50.0},
					.ColorWheel = {.Speed = 14.0, .Acceleration = 200.0},
					.GoboWheel = {.Speed = 10.0, .Acceleration = 44.0},
					.GoboRotation = {.Speed = 600.0, .Acceleration = 1500.0},
					.Frost = {.Speed = 5.0, .Acceleration = 60.0},
					.PrismInsertion = {.Speed = 3.4, .Acceleration = 11.0},
					.PrismRotation = {.Speed = 600.0, .Acceleration = 1500.0},
					.AnimationInsertion = {.Speed = 6.0, .Acceleration = 72.0},
					.AnimationRotation = {.Speed = 360.0, .Acceleration = 720.0},
					.BladeInsertion = {.Speed = 5.0, .Acceleration = 25.0},
					.BladeAngle = {.Speed = 150.0, .Acceleration = 1500.0},
					.FramingRotation = {.Speed = 120.0, .Acceleration = 160.0},
				},
		};
	}
}
