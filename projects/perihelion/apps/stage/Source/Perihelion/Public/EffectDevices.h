#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * The effect devices on the apron, each modelled as its real unit: a CO2 jet, a propane flame unit and a cold-spark fountain. A personality holds the unit's published numbers (with their
 * sources) and the physics the stage takes from them; the model turns a device's channels (`FCo2JetState`, `FFlameUnitState`, `FSparkMachineState`) into what it does at that moment, as a pure
 * function of its last shot. Lengths are metres, times seconds, light in candela, lumens and kelvin.
 */
namespace Perihelion::EffectDevices
{
	/**
	 * A CO2 jet: the class of the MagicFX CO2 Jet and PsyCO2Jet. Liquid CO2 from a dip-tube cylinder (57 bar, its vapour pressure at 20 °C) flashes through the nozzle into a dense white plume
	 * of dry-ice snow and condensed water that shoots up, slows as it entrains the air, stalls and mushrooms into a head, and hangs there sinking until it has thinned away.
	 * - Effect height "up to 8 m (depending on humidity)", liquid CO2 "up to 0.5 kg/s" (Thomann's data for the MagicFX CO2 Jet I, thomann.co.uk/magic_fx_co2_jet_i.htm, read 2026-12-20).
	 * - A safety DMX address that enables the jet only between 100 and 155 (MagicFX PsyCO2Jet user manual, section 1.7), modelled as `FCo2JetState::bIsArmed`.
	 *
	 * How much it hides follows from the snow it carries.
	 * - Snow. Liquid at 20 °C (255.9 kJ/kg) that flashes to the air's pressure leaves vapour at the snow's 194.7 K (422.6 kJ/kg) and snow 573 kJ/kg below it (the heat of sublimation), so
	 *   (422.6 - 255.9) / 573 = 29 % of it freezes. The same balance gives 46 % for liquid stored at -18 °C, against the "theoretical maximum of 47 percent" the makers of dry ice work with
	 *   (US patent 4,415,346, read 2026-12-22).
	 * - Extinction. A grain that is large against light blocks twice its cross-section: 3 / (ρ d) of its mass, 640 m²/kg for dry ice (1,560 kg/m³) in grains of 3 µm, a size taken as an
	 *   estimate. So a full jet lets out 0.5 × 0.29 × 640 = 93 m² of white a second, and the column it stands in, some two metres wide at its top, is opaque all the way up.
	 *
	 * How it moves is read from the maker's own film of the jet (MagicFX, magicfx.com/products/co2jet-ii, seen 2026-12-22) and set so the plume stands at the published height. A white point at the
	 * nozzle opens into a ragged cone whose edges lean 10 to 15° out, lumps as large as a fifth of its width rolling up along them, and its top breaks into a loose, thinning head. The fog is
	 * colder than the air by some degrees and heavier by a few per cent, which sinks it at a bit under a metre a second (an estimate), and it is gone two to three seconds after the valve closes,
	 * as its snow sublimes and its droplets dry.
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
		 * How fast the air slows the plume, per second: the entrainment of a turbulent jet as a linear drag, so the plume reaches `ExitSpeed / Drag`.
		 */
		double Drag = 0.0;

		/**
		 * How fast the cold, heavy fog sinks once the jet has spent its push, metres a second.
		 */
		double SinkSpeed = 0.0;

		/**
		 * The full angle of the cone the column's fog leaves the nozzle in, and of the wider one the head's spreads over, degrees.
		 */
		double StemConeDegrees = 0.0;
		double HeadConeDegrees = 0.0;

		/**
		 * The radius of a puff of the plume at the nozzle and where the air has stopped it, metres, and how fast it still spreads as it hangs, metres a second.
		 */
		double NozzleRadiusMetres = 0.0;
		double StalledRadiusMetres = 0.0;
		double HangingSpreadSpeed = 0.0;

		/**
		 * The liquid the open valve lets out, kilograms a second.
		 */
		double LiquidKilogramsPerSecond = 0.0;

		/**
		 * The share of the liquid that freezes to snow as it flashes to the air's pressure.
		 */
		double SnowShare = 0.0;

		/**
		 * How much a kilogram of the snow hides, square metres.
		 */
		double SnowExtinctionSquareMetresPerKilogram = 0.0;

		/**
		 * How long the fog keeps all its white after it left the nozzle, and how long it then takes to thin to a third, seconds.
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
		.ExitSpeed = 28.0,
		.Drag = 4.0,
		.SinkSpeed = 0.7,
		.StemConeDegrees = 17.0,
		.HeadConeDegrees = 22.0,
		.NozzleRadiusMetres = 0.06,
		.StalledRadiusMetres = 0.45,
		.HangingSpreadSpeed = 0.15,
		.LiquidKilogramsPerSecond = 0.5,
		.SnowShare = 0.29,
		.SnowExtinctionSquareMetresPerKilogram = 640.0,
		.MixingSeconds = 0.7,
		.ThinningSeconds = 0.7,
		.LingerSeconds = 3.3,
		.OutletHeightMetres = 0.341,
	};

	/**
	 * A flame unit: the class of the MagicFX Stage Flame and the Galaxis G-Flame, a propane flame projector. The flame valve fires a column of burning gas whose sooty body glows by its
	 * temperature; a second valve adds the aerosol's liquid fuel for the big flame.
	 * - Flame height "approximately" 4 m on the gas bottle and 6 m in big-flame mode, one DMX address as the safety channel (enabled between 40 % and 60 %), one for the flame and one for the big
	 *   flame (MagicFX Stage Flame manual, v1.0, "DMX settings" and the flame-height table).
	 * - The flame dies shortly after the valves close (SpecialFX Australia's G-Flame data sheet); a desk fires shots of 0.1 to 1 s (Finale 3D's G-Flame and Flamaniac firing data).
	 * The soot's temperature is that of a luminous hydrocarbon diffusion flame (about 1,650 K); the column's diameter is read from footage of the class.
	 *
	 * The light a flame throws is bounded by the heat it releases, which its height gives. Worked by hand for the 4 m flame:
	 * - Heat. Heskestad's flame height, L = 0.235 Q^(2/5) − 1.02 D (L and the nozzle's D in metres, Q in kW), gives Q = ((4 + 1.02 × 0.05) / 0.235)^(5/2) ≈ 1,234 kW for a 5 cm nozzle:
	 *   26.6 g of propane a second at its 46.35 MJ/kg. The maker's count agrees: "more than 1,000 flames" from a 5 kg bottle (Leisuretec's MagicFX Stage Flame listing) is 5 g or less a short shot,
	 *   0.19 s at 26.6 g/s. The 6 m big flame releases about 3.4 MW.
	 * - Radiation. A sooty propane flame radiates about a quarter of its heat (the radiant fraction of large propane fires, 0.2 to 0.3), 308 kW for the 4 m flame, nearly all of it infrared.
	 * - Light. Soot glowing at 1,650 K turns its radiated power into light at π L(T) / σT⁴ = 0.255 lm/W (`BlackBodyLuminance`; σ is Stefan–Boltzmann's constant), so the flame throws
	 *   308 kW × 0.255 lm/W ≈ 79,000 lm, the output of one and a half 50,000 lm moving heads; the big flame about 214,000 lm.
	 * - Luminance. Spread over the column's surface (π × 0.8 m × 4 m), that light is a mean luminance of about 2,500 cd/m², some 32 times a white surface at the show's exposure (EV100 6,
	 *   77 cd/m²): the column's apparent emissivity, 0.073 (`FlameEmissivity`), far below the 0.5 an opaque column a metre thick would have, since the soot is in a thin, broken sheet.
	 * A column glowing at an emissivity of 0.5 over its whole surface would throw 538,000 lm and radiate 2.1 MW, more than the 1.2 MW its fuel releases.
	 */
	struct FFlameUnitPersonality
	{
		/** The flame's height on the gas alone, and with the big-flame valve open, metres. */
		double HeightMetres = 0.0;
		double BigFlameHeightMetres = 0.0;

		/** The column's mean diameter, metres. */
		double DiameterMetres = 0.0;

		/** How fast the air slows the burning gas, per second: the gas leaves at its height times this and stands that high (`FlameSpeedFor`). */
		double Drag = 0.0;

		/** How long the flame takes to reach its height once the valve opens, seconds. */
		double RiseSeconds = 0.0;

		/** How long it takes to die once the valve closes, seconds. */
		double DieSeconds = 0.0;

		/** The shortest flame the valve gives, seconds: a shorter shot burns this long. */
		double MinimumBurnSeconds = 0.0;

		/** The glowing soot's temperature where the body burns hottest, and at the tips as the flame breaks up, kelvin. */
		double SootKelvin = 0.0;
		double TipKelvin = 0.0;

		/** The share of the flame's heat it radiates, light and infrared together. */
		double RadiantFraction = 0.0;

		/** The burner's nozzle, metres across. */
		double NozzleDiameterMetres = 0.0;

		/** The heat a gram of the fuel releases as it burns, joules: propane's lower heating value. */
		double FuelJoulesPerGram = 0.0;

		/** The luminance of the blue, premixed foot just over the nozzle, candela per square metre. */
		double FootLuminance = 0.0;

		/** How long the heat shimmer hangs over the spent flame, seconds. */
		double ShimmerSeconds = 0.0;

		/** The burner's outlet over the unit's centre, metres. */
		double OutletHeightMetres = 0.0;
	};

	/** The flame units of the design. */
	inline constexpr FFlameUnitPersonality FlameUnit = {
		.HeightMetres = 4.0,
		.BigFlameHeightMetres = 6.0,
		.DiameterMetres = 0.8,
		.Drag = 3.0,
		.RiseSeconds = 0.19,
		.DieSeconds = 0.45,
		.MinimumBurnSeconds = 0.1,
		.SootKelvin = 1650.0,
		.TipKelvin = 1250.0,
		.RadiantFraction = 0.25,
		.NozzleDiameterMetres = 0.05,
		.FuelJoulesPerGram = 46.35e3,
		.FootLuminance = 400.0,
		.ShimmerSeconds = 1.2,
		.OutletHeightMetres = 0.21,
	};

	/**
	 * A cold-spark fountain: the class of the Showven Sparkular. A heater ignites granules of a metal alloy and a blower throws them up: thousands of tiny incandescent grains, too small to burn
	 * what they touch, that cool from white-yellow to orange as they fly, slowed by the air, and fall back.
	 * - Fountain height 2.0 to 5.0 m with the large granules (HC8200 LARGE), 500 W, DMX start and stop at any time, a 200 g bag lasting 10 to 20 min by height (Showven, "Sparkular
	 *   specifications" and "Consumable HC8200").
	 * The grains' size and temperatures are estimates (a titanium alloy powder of about 0.3 mm, burning white-hot and cooling to a dull orange over its flight); the drag is that of such a grain.
	 */
	struct FSparkMachinePersonality
	{
		/** The fountain's lowest and highest throw, metres. */
		double MinimumHeightMetres = 0.0;
		double MaximumHeightMetres = 0.0;

		/** The granules burnt at the highest throw, grams a second: a 200 g bag in 10 minutes. */
		double FeedGramsPerSecond = 0.0;

		/** One granule's mass, grams, and diameter, metres. */
		double GranuleGrams = 0.0;
		double GranuleDiameterMetres = 0.0;

		/** How fast the air slows a granule, per second: its terminal speed is gravity over this. */
		double Drag = 0.0;

		/** How long the longest-lived granule glows, seconds, and the share of that the shortest-lived one does: granules burn out evenly between the two. */
		double GlowSeconds = 0.0;
		double ShortestGlowShare = 0.0;

		/** A granule's temperature as it leaves the nozzle and as it fades out, kelvin. */
		double NozzleKelvin = 0.0;
		double FadingKelvin = 0.0;

		/** A granule's emissivity. */
		double Emissivity = 0.0;

		/** The nozzle's outlet over the unit's centre, metres. */
		double OutletHeightMetres = 0.0;
	};

	/** The spark machines of the design. */
	inline constexpr FSparkMachinePersonality SparkMachine = {
		.MinimumHeightMetres = 2.0,
		.MaximumHeightMetres = 5.0,
		.FeedGramsPerSecond = 200.0 / 600.0,
		.GranuleGrams = 6.4e-5,
		.GranuleDiameterMetres = 3.0e-4,
		.Drag = 1.6,
		.GlowSeconds = 2.4,
		.ShortestGlowShare = 0.65,
		.NozzleKelvin = 2200.0,
		.FadingKelvin = 1300.0,
		.Emissivity = 0.8,
		.OutletHeightMetres = 0.21,
	};

	/** The camera's shutter the effects' streaks are drawn for, seconds: the 1/200 s the show's exposure is set for (`ImageExposure`). */
	inline constexpr double ShutterSeconds = 1.0 / 200.0;

	/** The luminance of a black body at a temperature, candela per square metre: Planck's law weighted by the eye's photopic response. */
	PERIHELION_API double BlackBodyLuminance(double Kelvin);

	/** The colour of a black body at a temperature, linear, scaled so its luminance is one candela per square metre: a material multiplies it by the luminance it emits. */
	PERIHELION_API FLinearColor BlackBodyColor(double Kelvin);

	/** Whether a shot's valve is open at its moment: not before it fired, not after it closed and never while the device is disarmed. */
	PERIHELION_API bool IsValveOpen(const FDeviceShot& Shot, bool bIsArmed);

	/** What a flame unit's flame does at a moment. */
	struct FFlameBurn
	{
		/** How far the flame stands, 0 (out) to 1 (its full height). */
		double Level = 0.0;

		/** Its height above the outlet, metres. */
		double HeightMetres = 0.0;

		/** The luminous flux its glowing body throws, lumens: the share of its heat it radiates, as light at the soot's temperature. */
		double LuminousFlux = 0.0;
	};

	/** A flame unit's flame at its shot's moment: it rises over `RiseSeconds`, stands while the valve is open (at least `MinimumBurnSeconds`), and dies over `DieSeconds`. */
	PERIHELION_API FFlameBurn FlameAt(const FFlameUnitState& Unit);

	/** The propane a flame unit burns a second for its flame to stand at a height, grams: Heskestad's flame height solved for the heat it releases. */
	PERIHELION_API double FuelGramsPerSecond(double HeightMetres);

	/** The apparent emissivity of a flame's column standing at a height: its radiated heat over what a black column of its size would radiate at the soot's temperature. */
	PERIHELION_API double FlameEmissivity(double HeightMetres);

	/** The speed a flame unit's gas leaves the burner at for its flame to stand at a height, metres a second. */
	PERIHELION_API double FlameSpeedFor(double HeightMetres);

	/** The speed a spark machine throws its granules at to reach a height against the air's drag, metres a second. */
	PERIHELION_API double LaunchSpeedFor(double HeightMetres);

	/** How many granules a spark machine throws a second at its height and feed while it fires. */
	PERIHELION_API double GranuleRate(const FSparkMachineState& Machine);

	/** The luminous flux a spark machine's fountain throws once it is full, lumens: every granule in the air, each glowing by its temperature along its flight. */
	PERIHELION_API double FountainFlux(const FSparkMachineState& Machine);

	/** The luminous flux a spark machine's fountain throws at its shot's moment, lumens: it fills as granules join the air and fades as the last of them burn out. */
	PERIHELION_API double FountainFluxAt(const FSparkMachineState& Machine);

	/** How long after its shot a device still shows something, seconds: the valve's time and what lingers after it (the fog, the dying flame and its shimmer, the falling granules). */
	PERIHELION_API double Co2VisibleSeconds(const FDeviceShot& Shot);
	PERIHELION_API double FlameVisibleSeconds(const FDeviceShot& Shot);
	PERIHELION_API double SparksVisibleSeconds(const FDeviceShot& Shot);

	/** Whether a shot still shows something at its moment, as long after it as it shows (`Co2VisibleSeconds` and its siblings). */
	PERIHELION_API bool IsShowing(const FDeviceShot& Shot, double VisibleSeconds);

	/** Whether any device shows something at its shots' moment: a jet's fog, an armed unit's flame, a machine's granules. */
	PERIHELION_API bool IsAnyShowing(const FEffectDevicesState& Devices);

	/** How many shots the devices hold: one for each jet, flame unit and spark machine. */
	inline constexpr int32 ShotCount = JetCount + FlameUnitCount + SparkMachineCount;

	/**
	 * Each device's shot, the jets first, then the flame units and the spark machines. A shot starts at a moment of the show and runs on the devices' own clock from there
	 * (`FShowFrame::DeviceSeconds`), so a flame fired before a desk's hold burns out through it and one under a capture's hold stands still: the desk ages them through these.
	 */
	PERIHELION_API TStaticArray<FDeviceShot*, ShotCount> ShotsOf(FEffectDevicesState& Devices);
	PERIHELION_API TStaticArray<const FDeviceShot*, ShotCount> ShotsOf(const FEffectDevicesState& Devices);

	/** Whether two shots are one firing: fired alike, as long ago and for as long. */
	PERIHELION_API bool IsSameShot(const FDeviceShot& Shot, const FDeviceShot& Other);

	/**
	 * A device's firings since the show's start, as the desk records them: when its latest shot fired on the devices' clock (`FShowFrame::DeviceSeconds`), and how long its valve stood
	 * open in the shots before it. What a device can still do may hang on them (a CO2 tank's pressure, a spark machine's charge, a flame unit's cycle).
	 */
	struct FDeviceFirings
	{
		/** When the latest shot fired, on the devices' clock; nothing while the device has not fired. */
		double LatestFiredAt = 0.0;

		/** The seconds the valve stood open in the shots before the latest. */
		double EarlierOnSeconds = 0.0;
	};

	/** The seconds a device's valve has stood open since the show's start at a reading of the devices' clock: the earlier shots' time and the latest shot's so far. */
	PERIHELION_API double OnSeconds(const FDeviceFirings& Firings, const FDeviceShot& Latest, double DeviceSeconds);

	/**
	 * The built-in show's program for the devices, from the score's cues: the jets of the blast (`BlastJets`, bit j for jet j) blast 2 s of every blast, every flame unit fires 0.55 s at a
	 * flame burst (the fireball of the design, rising in .19 s and dying by 1.06 s), and every spark machine throws 0.5 s at full height with it. A device is armed while its cue runs; its
	 * last shot stays its last shot after the cue ends, so what it threw keeps flying and fading.
	 */
	PERIHELION_API FEffectDevicesState Program(const FEffectsState& Cues, uint8 BlastJets);

	/** The Niagara systems and materials the Generator writes for the devices. */
	inline constexpr const TCHAR* Co2JetSystem = TEXT("NS_Co2Jet");
	inline constexpr const TCHAR* FlameUnitSystem = TEXT("NS_FlameUnit");
	inline constexpr const TCHAR* SparkFountainSystem = TEXT("NS_SparkFountain");
	inline constexpr const TCHAR* Co2FogMaterial = TEXT("M_Co2Fog");
	inline constexpr const TCHAR* FlameMaterial = TEXT("M_Flame");
	inline constexpr const TCHAR* HeatShimmerMaterial = TEXT("M_HeatShimmer");
	inline constexpr const TCHAR* SparkMaterial = TEXT("M_Spark");
	inline constexpr const TCHAR* BillowsTexture = TEXT("T_Billows");
	inline constexpr const TCHAR* FlameNoiseTexture = TEXT("T_FlameNoise");
	inline constexpr const TCHAR* ShimmerReliefTexture = TEXT("T_HeatShimmer");

	/** The package of a generated Niagara system, `/Game/Generated/Effects/<Name>`. */
	PERIHELION_API FString SystemPath(FStringView Name);

	/** The systems' user parameters, which the stage sets from the model as a device's channels change. */
	namespace SystemParameters
	{
		/** How long the shot's valve stays open, seconds. */
		inline constexpr const TCHAR* ValveSeconds = TEXT("User.ValveSeconds");

		/** A flame's rise speed, metres a second, which sets its height. */
		inline constexpr const TCHAR* FlameSpeed = TEXT("User.FlameSpeed");

		/** A fountain's launch speed, metres a second, and its granules a second. */
		inline constexpr const TCHAR* LaunchSpeed = TEXT("User.LaunchSpeed");
		inline constexpr const TCHAR* GranuleRate = TEXT("User.GranuleRate");
	}
}
