#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "Views.h"

/**
 * The effect devices on the apron, each modelled as its real unit: a CO2 jet, a propane flame unit
 * and a cold-spark fountain. A personality holds the unit's published numbers (with their sources)
 * and the physics the stage takes from them; the model turns a device's channels (`FCo2JetState`,
 * `FFlameUnitState`, `FSparkMachineState`) into what it does at that moment, as a pure function of
 * its last shot. Lengths are metres, times seconds, light in candela, lumens and kelvin.
 */
namespace Perihelion::EffectDevices
{
	/**
	 * A CO2 jet: the class of the MagicFX CO2 Jet and PsyCO2Jet. Liquid CO2 from a dip-tube
	 * cylinder (57 bar, its vapour pressure at 20 °C) flashes through the nozzle into a dense
	 * white plume of dry-ice snow and condensed water that shoots up, slows as it entrains the
	 * air, stalls and mushrooms into a head, and hangs there sinking until it has thinned away.
	 * - Effect height "up to 8 m (depending on humidity)", liquid CO2 "up to 0.5 kg/s" (Thomann's
	 *   data for the MagicFX CO2 Jet I, thomann.co.uk/magic_fx_co2_jet_i.htm, read 2026-12-20).
	 * - A safety DMX address that enables the jet only between 100 and 155 (MagicFX
	 *   PsyCO2Jet user manual, section 1.7), modelled as `FCo2JetState::bIsArmed`.
	 *
	 * How much it hides follows from the snow it carries.
	 * - Snow. Liquid at 20 °C (255.9 kJ/kg) that flashes to the air's pressure leaves vapour at the snow's
	 *   194.7 K (422.6 kJ/kg) and snow 573 kJ/kg below it (the heat of sublimation), so (422.6 - 255.9) / 573 =
	 *   29 % of it freezes. The same balance gives 46 % for liquid stored at -18 °C, against the "theoretical
	 *   maximum of 47 percent" the makers of dry ice work with (US patent 4,415,346, read 2026-12-22).
	 * - Extinction. A grain that is large against light blocks twice its cross-section: 3 / (ρ
	 *   d) of its mass, 640 m²/kg for dry ice (1,560 kg/m³) in grains of 3 µm, a size taken as
	 *   an estimate. So a full jet lets out 0.5 × 0.29 × 640 = 93 m² of white a second, and
	 *   the column it stands in, some two metres wide at its top, is opaque all the way up.
	 *
	 * How it moves is read from the maker's own film of the jet (MagicFX, magicfx.com/products/co2jet-ii,
	 * seen 2026-12-22) and set so the plume stands at the published height. A white point at the nozzle opens
	 * into a ragged cone whose edges lean 10 to 15° out, lumps as large as a fifth of its width rolling up
	 * along them, and its top breaks into a loose, thinning head. The fog is colder than the air by some
	 * degrees and heavier by a few per cent, which sinks it at a bit under a metre a second (an estimate),
	 * and it is gone two to three seconds after the valve closes, as its snow sublimes and its droplets dry.
	 */
	struct FCo2JetPersonality
	{
		/**
		 * How high the plume reaches indoors, metres: the published 8 m less the hall's warmth and dryness.
		 */
		double PlumeHeightMetres = 0.0;

		/**
		 * The speed the snow and vapour leave the nozzle, metres a second.
		 */
		double ExitSpeed = 0.0;

		/**
		 * How fast the air slows the plume, per second: the entrainment of a
		 * turbulent jet as a linear drag, so the plume reaches `ExitSpeed / Drag`.
		 */
		double Drag = 0.0;

		/**
		 * How fast the cold, heavy fog sinks once the jet has spent its push, metres a second.
		 */
		double SinkSpeed = 0.0;

		/**
		 * The full angle of the cone the column's fog leaves the nozzle
		 * in, and of the wider one the head's spreads over, degrees.
		 */
		double StemConeDegrees = 0.0;
		double HeadConeDegrees = 0.0;

		/**
		 * The radius of a puff of the plume at the nozzle and where the air has stopped
		 * it, metres, and how fast it still spreads as it hangs, metres a second.
		 */
		double NozzleRadiusMetres = 0.0;
		double StalledRadiusMetres = 0.0;
		double HangingSpreadSpeed = 0.0;

		/**
		 * The liquid the open valve lets out, kilograms a second.
		 */
		double LiquidKilogramsPerSecond = 0.0;

		/**
		 * The liquid in the cylinder that feeds it, kilograms, which one blast can empty. An estimate: the makers
		 * name no size, and a 50 lb dip-tube cylinder is a common one
		 * (`projects/perihelion/docs/research/effect-devices.md`).
		 */
		double CylinderKilograms = 0.0;

		/**
		 * The share of the liquid that freezes to snow as it flashes to the air's pressure.
		 */
		double SnowShare = 0.0;

		/**
		 * How much a kilogram of the snow hides, square metres.
		 */
		double SnowExtinctionSquareMetresPerKilogram = 0.0;

		/**
		 * How long the fog keeps all its white after it left the nozzle,
		 * and how long it then takes to thin to a third, seconds.
		 */
		double MixingSeconds = 0.0;
		double ThinningSeconds = 0.0;

		/**
		 * How long the fog can be seen after it left the nozzle, seconds.
		 */
		double LingerSeconds = 0.0;

		/**
		 * The nozzle's outlet over its foot, metres.
		 */
		double OutletHeightMetres = 0.0;
	};

	/**
	 * The CO2 jets of the design.
	 */
	inline constexpr FCo2JetPersonality Co2Jet = {
		.PlumeHeightMetres = 7.0,
		.ExitSpeed = 45.0,
		.Drag = 6.0,
		.SinkSpeed = 0.6,
		.StemConeDegrees = 23.0,
		.HeadConeDegrees = 25.0,
		.NozzleRadiusMetres = 0.05,
		.StalledRadiusMetres = 0.55,
		.HangingSpreadSpeed = 0.5,
		.LiquidKilogramsPerSecond = 0.5,
		.CylinderKilograms = 22.5,
		.SnowShare = 0.29,
		.SnowExtinctionSquareMetresPerKilogram = 192.0,
		.MixingSeconds = 0.35,
		.ThinningSeconds = 0.4,
		.LingerSeconds = 2.4,
		.OutletHeightMetres = 0.341,
	};

	/**
	 * A flame unit: the class of the MagicFX Stage Flame and the Galaxis G-Flame, a propane
	 * flame projector. The flame valve fires a column of burning gas whose sooty body glows
	 * by its temperature; a second valve adds the aerosol's liquid fuel for the big flame.
	 * - Flame height "approximately" 4 m on the gas bottle and 6 m in big-flame mode, one DMX
	 *   address as the safety channel (enabled between 40 % and 60 %), one for the flame and one for
	 *   the big flame (MagicFX Stage Flame manual, v1.0, "DMX settings" and the flame-height table).
	 * - The flame dies shortly after the valves close (SpecialFX Australia's G-Flame data sheet);
	 *   a desk fires shots of 0.1 to 1 s (Finale 3D's G-Flame and Flamaniac firing data).
	 * The soot's temperature is that of a luminous hydrocarbon diffusion flame (about 1,650 K).
	 *
	 * Its shape and course are read from the maker's own film of the unit (MagicFX,
	 * magicfx.com/products/stage-flame, seen 2026-12-22). The gas burns blue and thin for a hand's length or two
	 * over the nozzle before its soot glows; above, a narrow column, about a fifth as wide as it is tall,
	 * white-hot to the camera with a thin orange rim, its edge a cauliflower of lobes a tenth of its width that
	 * throws off tongues, and at its top the first gas, slowed by the air, rolled up into a ball. As the valve
	 * closes the column lifts off the nozzle, the ball floats up and tears into orange filaments with dark holes
	 * between them, all gone 0.4 s later, while a small flame gutters at the nozzle. No smoke is seen over it.
	 *
	 * The light a flame throws is bounded by the heat it releases,
	 * which its height gives. Worked by hand for the 4 m flame:
	 * - Heat. Heskestad's flame height, L = 0.235 Q^(2/5) − 1.02 D (L and the nozzle's D in metres, Q in kW), gives
	 *   Q = ((4 + 1.02 × 0.05) / 0.235)^(5/2) ≈ 1,234 kW for a 5 cm nozzle: 26.6 g of propane a second at its 46.35
	 *   MJ/kg. The maker's count agrees: "more than 1,000 flames" from a 5 kg bottle (Leisuretec's MagicFX Stage
	 *   Flame listing) is 5 g or less a short shot, 0.19 s at 26.6 g/s. The 6 m big flame releases about 3.4 MW.
	 * - Radiation. A sooty propane flame radiates about a quarter of its heat (the radiant fraction
	 *   of large propane fires, 0.2 to 0.3), 308 kW for the 4 m flame, nearly all of it infrared.
	 * - Light. Soot glowing at 1,650 K turns its radiated power into light at π L(T) / σT⁴ = 0.255 lm/W
	 *   (`BlackBodyLuminance`; σ is Stefan–Boltzmann's constant), so the flame throws 308 kW × 0.255 lm/W
	 *   ≈ 79,000 lm, the output of one and a half 50,000 lm moving heads; the big flame about 214,000 lm.
	 * - Luminance. Spread over the column's surface (π × 0.8 m × 4 m), that light is a mean luminance
	 *   of about 2,500 cd/m², some 40 times what the Floor View shows as a bright white (2^EV100, 60
	 *   cd/m²): the column's apparent emissivity, 0.073 (`FlameEmissivity`), far below the 0.5 an
	 *   opaque column a metre thick would have, since the soot is in a thin, broken sheet.
	 * A column glowing at an emissivity of 0.5 over its whole surface would throw
	 * 538,000 lm and radiate 2.1 MW, more than the 1.2 MW its fuel releases.
	 */
	struct FFlameUnitPersonality
	{
		/**
		 * The flame's height on the gas alone, and with the big-flame valve open, metres.
		 */
		double HeightMetres = 0.0;
		double BigFlameHeightMetres = 0.0;

		/**
		 * The column's mean diameter, metres.
		 */
		double DiameterMetres = 0.0;

		/**
		 * How fast the air slows the burning gas, per second: the jet leaves the nozzle far faster than
		 * the flame stands, and most of its flight is spent near the top, where the column billows.
		 */
		double Drag = 0.0;

		/**
		 * How long the flame takes to reach its height once the valve opens, seconds.
		 */
		double RiseSeconds = 0.0;

		/**
		 * How long a parcel of gas burns once it left the burner, seconds. It flies the flame's height in that time
		 * (`FlameSpeedFor`), so the flame dies this long after the valve closes, as the last of its gas has burnt.
		 */
		double DieSeconds = 0.0;

		/**
		 * The slowest gas's speed at the burner, as a share of the fastest's, which
		 * reaches the flame's height: the rest leaves at every speed between.
		 */
		double SlowestLaunchShare = 0.0;

		/**
		 * The share of `DieSeconds` the gas burns whole for; from there it burns out, to nothing at its end.
		 */
		double BurningShare = 0.0;

		/**
		 * The shortest flame the valve gives, seconds: a shorter shot burns this long.
		 */
		double MinimumBurnSeconds = 0.0;

		/**
		 * The longest shot a desk gives the unit, seconds.
		 */
		double LongestShotSeconds = 0.0;

		/**
		 * The glowing soot's temperature where the body burns hottest, and at the tips as the flame breaks up, kelvin.
		 */
		double SootKelvin = 0.0;
		double TipKelvin = 0.0;

		/**
		 * How much cooler the flame burns at its torn edge than in its body, kelvin: the
		 * air that mixes in there cools the soot, which rims the white body in orange.
		 */
		double EdgeKelvinDrop = 0.0;

		/**
		 * The share of the flame's heat it radiates, light and infrared together.
		 */
		double RadiantFraction = 0.0;

		/**
		 * The burner's nozzle, metres across.
		 */
		double NozzleDiameterMetres = 0.0;

		/**
		 * The heat a gram of the fuel releases as it burns, joules: propane's lower heating value.
		 */
		double FuelJoulesPerGram = 0.0;

		/**
		 * The luminance of the blue foot over the nozzle, where the gas burns before its
		 * soot glows, candela per square metre: a bright white at the Floor View's
		 * exposure, as in the maker's film, whose camera is exposed so that the body clips.
		 */
		double FootLuminance = 0.0;

		/**
		 * How tall the blue foot stands, metres.
		 */
		double FootHeightMetres = 0.0;

		/**
		 * How long the heat shimmer hangs over the spent flame, seconds.
		 */
		double ShimmerSeconds = 0.0;

		/**
		 * The burner's outlet over the unit's centre, metres.
		 */
		double OutletHeightMetres = 0.0;
	};

	/**
	 * The flame units of the design.
	 */
	inline constexpr FFlameUnitPersonality FlameUnit = {
		.HeightMetres = 4.0,
		.BigFlameHeightMetres = 6.0,
		.DiameterMetres = 0.8,
		.Drag = 8.0,
		.RiseSeconds = 0.19,
		.DieSeconds = 0.45,
		.SlowestLaunchShare = 0.72,
		.BurningShare = 0.45,
		.MinimumBurnSeconds = 0.1,
		.LongestShotSeconds = 1.0,
		.SootKelvin = 1650.0,
		.TipKelvin = 1400.0,
		.EdgeKelvinDrop = 300.0,
		.RadiantFraction = 0.25,
		.NozzleDiameterMetres = 0.05,
		.FuelJoulesPerGram = 46.35e3,
		.FootLuminance = 80.0,
		.FootHeightMetres = 0.4,
		.ShimmerSeconds = 1.2,
		.OutletHeightMetres = 0.21,
	};

	/**
	 * A cold-spark fountain: the class of the Showven Sparkular and the MagicFX Sparxtar. A
	 * heater ignites granules of a titanium and zirconium alloy and a blower throws them up: a
	 * narrow shower of burning grains, too small to burn what they touch, slowed by the air.
	 * - Fountain height 2.0 to 5.0 m with the large granules (HC8200 LARGE), 500 W, DMX start and
	 *   stop at any time, a 200 g bag lasting 10 to 20 min by height (Showven, "Sparkular
	 *   specifications" and "Consumable HC8200"). The Sparxtar II throws 2 to 5 m within half a
	 *   metre of its axis, 150 g in 6 minutes (magicfx.com/products/sparxtar-ii, read 2026-12-22).
	 *
	 * How its grains burn is read from the maker's film of the Sparxtar II (magicfx.com/pages/sparxtar-ii,
	 * seen 2026-12-22). Every streak is the same warm white from the nozzle to where it goes out, most of
	 * them near the top of their flight, a second or so after they left, and hardly one falls back
	 * burning; here and there one bursts at its end into a star of finer sparks. The streaks run into a
	 * solid white at the foot and stand apart, a few hundred of them, in the upper half.
	 *
	 * That a grain keeps its colour is its burning: its metal oxidises at the surface, which holds
	 * it near its combustion temperature until what will burn is gone, and then it quenches.
	 * - Temperature. 2,500 K, an estimate for titanium particles in
	 *   air, with the oxidised metal's emissivity, 0.6, another.
	 * - Heat. Titanium burning to its dioxide releases 19.7 kJ a gram (944 kJ/mol over 47.87
	 *   g/mol, its enthalpy of formation). A grain does not burn through: the grit it leaves
	 *   on the stage is still metal at its core, so 40 % of it is taken to burn, an estimate.
	 * - Size. A grain loses heat by radiation (εσT⁴ over its surface) and to the air (Ranz and Marshall's
	 *   Nusselt number for a sphere at 6 m/s, an estimate of its mean airspeed). What burns of it over
	 *   that loss is how long it glows, which grows with its size, so the glow gives the size: about 0.6
	 *   mm (`GranuleDiameterMetres`), some 700 grains a second at the feed above. The air slows a titanium
	 *   ball that large at 1.7 a second (a drag coefficient of 0.65 at 8 m/s), which is the drag taken.
	 * - Light. It shines with about a candela. A shutter spreads that over its streak: at 1/120 s a grain at 8 m/s
	 *   draws 7 cm, and seen from 30 m on a 2,560 pixel frame (1.2 cm a pixel) each pixel it crosses holds some
	 *   1,200 cd/m², far over white at every View's exposure, however much thinner than the pixel the streak is.
	 */
	struct FSparkMachinePersonality
	{
		/**
		 * The fountain's lowest and highest throw, metres.
		 */
		double MinimumHeightMetres = 0.0;
		double MaximumHeightMetres = 0.0;

		/**
		 * The granules burnt at the highest throw, grams a second: a bag in 10 minutes.
		 */
		double FeedGramsPerSecond = 0.0;

		/**
		 * The granules in the bag that fills it, grams.
		 */
		double BagGrams = 0.0;

		/**
		 * How fast the air slows a granule, per second: its terminal speed is gravity over this.
		 */
		double Drag = 0.0;

		/**
		 * How long the longest-lived granule glows, seconds, and the share of that
		 * the shortest-lived one does: granules burn out evenly between the two.
		 */
		double GlowSeconds = 0.0;
		double ShortestGlowShare = 0.0;

		/**
		 * The slowest and the fastest granule's launch, as shares of the speed that reaches
		 * the fountain's height: the grains leave the nozzle at every speed between.
		 */
		double SlowestLaunchShare = 0.0;
		double FastestLaunchShare = 0.0;

		/**
		 * The share of its life a granule burns at its combustion
		 * temperature before what will burn of it is gone and it quenches.
		 */
		double BurningShare = 0.0;

		/**
		 * A burning granule's temperature, and its temperature as it fades out, kelvin.
		 */
		double BurningKelvin = 0.0;
		double FadingKelvin = 0.0;

		/**
		 * A granule's emissivity: its metal under the oxide it grows.
		 */
		double Emissivity = 0.0;

		/**
		 * The metal's density, grams a cubic metre.
		 */
		double MetalGramsPerCubicMetre = 0.0;

		/**
		 * The heat a gram of the metal releases as it burns to its
		 * oxide, joules, and the share of a granule that burns.
		 */
		double HeatJoulesPerGram = 0.0;
		double BurntShare = 0.0;

		/**
		 * How fast a granule moves through the air on average over its flight,
		 * metres a second, which sets how much heat the air carries off it.
		 */
		double AirspeedMetresPerSecond = 0.0;

		/**
		 * How many granules a second burst into a star of finer sparks as they burn out, at the full feed.
		 */
		double BurstsPerSecond = 0.0;

		/**
		 * The nozzle's outlet over the unit's centre, metres.
		 */
		double OutletHeightMetres = 0.0;
	};

	/**
	 * The spark machines of the design.
	 */
	inline constexpr FSparkMachinePersonality SparkMachine = {
		.MinimumHeightMetres = 2.0,
		.MaximumHeightMetres = 5.0,
		.FeedGramsPerSecond = 200.0 / 600.0,
		.BagGrams = 200.0,
		.Drag = 1.7,
		.GlowSeconds = 1.2,
		.ShortestGlowShare = 0.5,
		.SlowestLaunchShare = 0.8,
		.FastestLaunchShare = 1.05,
		.BurningShare = 0.9,
		.BurningKelvin = 2500.0,
		.FadingKelvin = 1300.0,
		.Emissivity = 0.6,
		.MetalGramsPerCubicMetre = 4.51e6,
		.HeatJoulesPerGram = 19.7e3,
		.BurntShare = 0.4,
		.AirspeedMetresPerSecond = 6.0,
		.BurstsPerSecond = 25.0,
		.OutletHeightMetres = 0.21,
	};

	/**
	 * One granule's diameter, metres: the size that, burning at its combustion
	 * temperature, holds what glows for the longest glow (the heat balance above).
	 */
	PERIHELION_API double GranuleDiameterMetres();

	/**
	 * One granule's mass, grams.
	 */
	PERIHELION_API double GranuleGrams();

	/**
	 * A granule's temperature at a share of its life, kelvin:
	 * its combustion temperature while it burns, then quenching.
	 */
	PERIHELION_API double GranuleKelvin(double LifeShare);

	/**
	 * The camera's shutter the effects' streaks are drawn for, seconds: the Views' camera's 1/120 s (`ViewCamera`).
	 */
	inline constexpr double ShutterSeconds = ViewCamera::ShutterSeconds;

	/**
	 * The luminance of a black body at a temperature, candela per square
	 * metre: Planck's law weighted by the eye's photopic response.
	 */
	PERIHELION_API double BlackBodyLuminance(double Kelvin);

	/**
	 * The colour of a black body at a temperature, linear, scaled so its luminance is
	 * one candela per square metre: a material multiplies it by the luminance it emits.
	 */
	PERIHELION_API FLinearColor BlackBodyColor(double Kelvin);

	/**
	 * Whether a shot's valve is open at its moment: not before it fired,
	 * not after it closed and never while the device is disarmed.
	 */
	PERIHELION_API bool IsValveOpen(const FDeviceShot& Shot, bool bIsArmed);

	/**
	 * What a flame unit's flame does at a moment.
	 */
	struct FFlameBurn
	{
		/**
		 * How far the flame stands, 0 (out) to 1 (its full height).
		 */
		double Level = 0.0;

		/**
		 * Its foot and its top above the outlet, metres: it stands on the outlet while the
		 * valve is open, then its last gas climbs away from it while the ball at its top hangs.
		 */
		double FootMetres = 0.0;
		double HeightMetres = 0.0;

		/**
		 * The middle of the gas that burns, above the outlet, metres, where its light shines from.
		 */
		double MiddleMetres = 0.0;

		/**
		 * The luminous flux its glowing body throws, lumens: the share
		 * of its heat it radiates, as light at the soot's temperature.
		 */
		double LuminousFlux = 0.0;
	};

	/**
	 * A flame unit's flame at its shot's moment: it rises over `RiseSeconds`, stands while
	 * the valve is open (at least `MinimumBurnSeconds`), and dies over `DieSeconds`.
	 */
	PERIHELION_API FFlameBurn FlameAt(const FFlameUnitState& Unit);

	/**
	 * How high a flame unit's flame stands at its full, metres. At a lower level it burns less gas, and
	 * so stands lower: as high as the flame whose heat, and with it its light, is that share of the full.
	 */
	PERIHELION_API double FlameHeightOf(const FFlameUnitState& Unit);

	/**
	 * The propane a flame unit burns a second for its flame to stand at a
	 * height, grams: Heskestad's flame height solved for the heat it releases.
	 */
	PERIHELION_API double FuelGramsPerSecond(double HeightMetres);

	/**
	 * The apparent emissivity of a flame's column standing at a height: its radiated
	 * heat over what a black column of its size would radiate at the soot's temperature.
	 */
	PERIHELION_API double FlameEmissivity(double HeightMetres);

	/**
	 * The speed a flame unit's gas leaves the burner at for its flame to stand at a height,
	 * metres a second: it flies the height, against the air's drag, in the time it burns.
	 */
	PERIHELION_API double FlameSpeedFor(double HeightMetres);

	/**
	 * How far something launched at a speed travels against a linear drag in a time, metres.
	 */
	PERIHELION_API double TravelAgainstDrag(double Speed, double Drag, double Seconds);

	/**
	 * The speed a spark machine throws its granules at to reach a height against the air's drag, metres a second.
	 */
	PERIHELION_API double LaunchSpeedFor(double HeightMetres);

	/**
	 * How many granules a spark machine throws a second at its height and feed while it fires.
	 */
	PERIHELION_API double GranuleRate(const FSparkMachineState& Machine);

	/**
	 * The luminous flux a spark machine's fountain throws once it is full, lumens:
	 * every granule in the air, each glowing by its temperature along its flight.
	 */
	PERIHELION_API double FountainFlux(const FSparkMachineState& Machine);

	/**
	 * The luminous flux a spark machine's fountain throws at its shot's moment, lumens:
	 * it fills as granules join the air and fades as the last of them burn out.
	 */
	PERIHELION_API double FountainFluxAt(const FSparkMachineState& Machine);

	/**
	 * How high over the outlet the middle of a spark machine's burning granules stands at its
	 * shot's moment, metres: low as the first leave the nozzle, at the top of their flight once
	 * the valve has closed; 0 with none in the air. The fountain's light shines from there.
	 */
	PERIHELION_API double FountainMiddleAt(const FSparkMachineState& Machine);

	/**
	 * How long after its shot a device still shows something, seconds: the valve's time and
	 * what lingers after it (the fog, the dying flame and its shimmer, the falling granules).
	 */
	PERIHELION_API double Co2VisibleSeconds(const FDeviceShot& Shot);
	PERIHELION_API double FlameVisibleSeconds(const FDeviceShot& Shot);
	PERIHELION_API double SparksVisibleSeconds(const FDeviceShot& Shot);

	/**
	 * The light of a flame unit's flame at its shot's moment, a share of its full.
	 */
	PERIHELION_API double FlameLightAt(const FFlameUnitState& Unit);

	/**
	 * How long a flame rises on from its shot's moment until it is at its highest, seconds; 0 once it has risen.
	 */
	PERIHELION_API double FlameRisesFor(const FFlameUnitState& Unit);

	/**
	 * Whether a shot still shows something at its moment, as long
	 * after it as it shows (`Co2VisibleSeconds` and its siblings).
	 */
	PERIHELION_API bool IsShowing(const FDeviceShot& Shot, double VisibleSeconds);

	/**
	 * Whether any device shows something at its shots' moment:
	 * a jet's fog, an armed unit's flame, a machine's granules.
	 */
	PERIHELION_API bool IsAnyShowing(const FEffectDevicesState& Devices);

	/**
	 * How many shots the devices hold: one for each jet, flame unit, spark machine and smoke machine.
	 */
	inline constexpr int32 ShotCount = JetCount + FlameUnitCount + SparkMachineCount + SmokeMachineCount;

	/**
	 * Where the smoke machines' shots begin among them.
	 */
	inline constexpr int32 FirstSmokeShot = ShotCount - SmokeMachineCount;

	/**
	 * Each device's shot, the jets first, then the flame units, the spark machines and the
	 * smoke machines. A shot starts at a moment of the show and runs on the devices' own clock
	 * from there (`FShowFrame::DeviceSeconds`), so a flame fired before a desk's hold burns out
	 * through it and one under a capture's hold stands still: the desk ages them through these.
	 */
	PERIHELION_API TStaticArray<FDeviceShot*, ShotCount> ShotsOf(FEffectDevicesState& Devices);
	PERIHELION_API TStaticArray<const FDeviceShot*, ShotCount> ShotsOf(const FEffectDevicesState& Devices);

	/**
	 * Whether two shots are one firing: fired alike, as long ago and for as long.
	 */
	PERIHELION_API bool IsSameShot(const FDeviceShot& Shot, const FDeviceShot& Other);

	/**
	 * Programs the devices of one effect from its cue, and leaves the others as they are: the jets
	 * of the blast (`BlastJets`, bit j for jet j), every flame unit, every spark machine at full
	 * height, the smoke machines of the columns or of the bed, or the cannons. A device is armed
	 * while its cue runs, its valve open for the cue's time (`FEffectCue::ValveSeconds`); its last
	 * shot stays its last shot after the cue ends, so what it threw keeps flying and fading.
	 */
	PERIHELION_API void Program(EEffect Effect, const FEffectsState& Cues, uint8 BlastJets, FEffectDevicesState& Devices);

	/**
	 * The devices with every effect programmed.
	 */
	PERIHELION_API FEffectDevicesState Program(const FEffectsState& Cues, uint8 BlastJets);

	/**
	 * How long the devices of an effect can run in one shot, seconds; none for
	 * the confetti cannons, which empty at once however long they are asked for.
	 */
	PERIHELION_API TOptional<double> LongestShotSeconds(EEffect Effect);

	/**
	 * How long the devices of an effect rest after a shot before they can fire the next, seconds:
	 * the smoke machines until they are back to heat, and the others not at all.
	 */
	PERIHELION_API double RecoverySecondsOf(EEffect Effect);

	/**
	 * The Niagara systems and materials the Generator writes for the devices.
	 */
	inline constexpr const TCHAR* Co2JetSystem = TEXT("NS_Co2Jet");
	inline constexpr const TCHAR* FlameUnitSystem = TEXT("NS_FlameUnit");
	inline constexpr const TCHAR* SparkFountainSystem = TEXT("NS_SparkFountain");
	inline constexpr const TCHAR* Co2FogMaterial = TEXT("M_Co2Fog");
	inline constexpr const TCHAR* FlameMaterial = TEXT("M_Flame");
	inline constexpr const TCHAR* HeatShimmerMaterial = TEXT("M_HeatShimmer");
	inline constexpr const TCHAR* FlameFootMaterial = TEXT("M_FlameFoot");
	inline constexpr const TCHAR* SparkMaterial = TEXT("M_Spark");
	inline constexpr const TCHAR* SparkBurstMaterial = TEXT("M_SparkBurst");
	inline constexpr const TCHAR* BillowsTexture = TEXT("T_Billows");
	inline constexpr const TCHAR* ShimmerReliefTexture = TEXT("T_HeatShimmer");

	/**
	 * The scalar parameter of the sparks' material that holds the shutter its streaks are drawn for, seconds.
	 */
	inline constexpr const TCHAR* ShutterParameter = TEXT("ShutterSeconds");

	/**
	 * The package of a generated Niagara system, `/Game/Generated/Effects/<Name>`.
	 */
	PERIHELION_API FString SystemPath(FStringView Name);

	/**
	 * The systems' user parameters, which the stage sets from the model as a device's channels change.
	 */
	namespace SystemParameters
	{
		/**
		 * How long the shot's valve stays open, seconds.
		 */
		inline constexpr const TCHAR* ValveSeconds = TEXT("User.ValveSeconds");

		/**
		 * A flame's rise speed, metres a second, which sets its height.
		 */
		inline constexpr const TCHAR* FlameSpeed = TEXT("User.FlameSpeed");

		/**
		 * A fountain's launch speed, metres a second, and its granules a second.
		 */
		inline constexpr const TCHAR* LaunchSpeed = TEXT("User.LaunchSpeed");
		inline constexpr const TCHAR* GranuleRate = TEXT("User.GranuleRate");
	}
}
