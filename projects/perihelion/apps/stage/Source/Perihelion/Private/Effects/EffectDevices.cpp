#include "EffectDevices.h"

#include "Algo/AnyOf.h"

#include "SmokeMachines.h"
#include "SmokePlume.h"

namespace Perihelion::EffectDevices
{
	namespace
	{
		/**
		 * The luminous efficacy of radiation at 555 nm, lumens a watt.
		 */
		constexpr double LuminousEfficacy = 683.0;

		/**
		 * Gravity, metres a second squared.
		 */
		constexpr double Gravity = 9.81;

		/**
		 * Stefan–Boltzmann's constant, watts a square metre per kelvin to the fourth.
		 */
		constexpr double StefanBoltzmann = 5.670374419e-8;

		/**
		 * How long after a shot the last pieces of confetti have
		 * come down, seconds: warm air holds a few up for minutes.
		 */
		constexpr double ConfettiFallSeconds = 240.0;

		/**
		 * One lobe of the eye's colour matching functions: a Gaussian
		 * with a different width on each side of its peak, nanometres.
		 */
		double Lobe(const double Nanometres, const double Peak, const double WidthBelow, const double WidthAbove)
		{
			const double Width = Nanometres < Peak ? WidthBelow : WidthAbove;
			return FMath::Exp(-0.5 * FMath::Square((Nanometres - Peak) / Width));
		}

		/**
		 * The CIE 1931 colour matching functions at a wavelength, as the sums of lobes fitted by Wyman, Sloan and
		 * Shirley ("Simple Analytic Approximations to the CIE XYZ Color Matching Functions", JCGT 2013), within a few
		 * per cent of the tables; ȳ is the eye's photopic response V(λ).
		 */
		FVector3d ColorMatching(const double Nanometres)
		{
			const double X = 1.056 * Lobe(Nanometres, 599.8, 37.9, 31.0) + 0.362 * Lobe(Nanometres, 442.0, 16.0, 26.7) - 0.065 * Lobe(Nanometres, 501.1, 20.4, 26.2);
			const double Y = 0.821 * Lobe(Nanometres, 568.8, 46.9, 40.5) + 0.286 * Lobe(Nanometres, 530.9, 16.3, 31.1);
			const double Z = 1.217 * Lobe(Nanometres, 437.0, 11.8, 36.0) + 0.681 * Lobe(Nanometres, 459.0, 26.0, 13.8);

			return FVector3d(X, Y, Z);
		}

		/**
		 * A black body's tristimulus values at a temperature, candela per square metre: Planck's spectral radiance
		 * weighted by the matching functions over the visible band, in 1 nm steps.
		 */
		FVector3d BlackBodyTristimulus(const double Kelvin)
		{
			constexpr double Planck = 6.62607015e-34;
			constexpr double Light = 2.99792458e8;
			constexpr double Boltzmann = 1.380649e-23;

			FVector3d Sum = FVector3d::ZeroVector;
			for (int32 Nanometres = 360; Nanometres <= 830; ++Nanometres)
			{
				const double Metres = Nanometres * 1e-9;
				const double Radiance = 2.0 * Planck * Light * Light / FMath::Pow(Metres, 5.0) / (FMath::Exp(Planck * Light / (Metres * Boltzmann * Kelvin)) - 1.0);
				Sum += ColorMatching(Nanometres) * (Radiance * 1e-9);
			}

			return Sum * LuminousEfficacy;
		}

		/**
		 * Rises smoothly from 0 to 1 as a share goes from 0 to 1.
		 */
		double Ease(const double Share)
		{
			const double X = FMath::Clamp(Share, 0.0, 1.0);
			return X * X * (3.0 - 2.0 * X);
		}

		/**
		 * The heat a flame standing at a height releases, watts: Heskestad's flame
		 * height, L = 0.235 Q^(2/5) − 1.02 D (metres, Q in kilowatts), solved for Q.
		 */
		double HeatWatts(const double HeightMetres)
		{
			return 1000.0 * FMath::Pow((HeightMetres + 1.02 * FlameUnit.NozzleDiameterMetres) / 0.235, 2.5);
		}

		/**
		 * The height a flame stands at that releases so much heat, metres: `HeatWatts` the
		 * other way round, and 0 for so little that no flame stands clear of the nozzle.
		 */
		double HeightOf(const double Watts)
		{
			return FMath::Max(0.235 * FMath::Pow(Watts / 1000.0, 0.4) - 1.02 * FlameUnit.NozzleDiameterMetres, 0.0);
		}

		/**
		 * The light the soot's radiation carries, lumens a watt: a black body's luminous exitance over its radiant
		 * exitance at the soot's temperature, worked out once.
		 */
		double SootEfficacy()
		{
			static const double Efficacy = UE_DOUBLE_PI * BlackBodyLuminance(FlameUnit.SootKelvin) / (StefanBoltzmann * FMath::Pow(FlameUnit.SootKelvin, 4.0));
			return Efficacy;
		}

		/**
		 * How long a flame unit's valve keeps its gas on: the shot, but never less than the valve's shortest flame.
		 */
		double BurnSeconds(const FDeviceShot& Shot)
		{
			return FMath::Max(Shot.DurationSeconds, FlameUnit.MinimumBurnSeconds);
		}

		/**
		 * The apex a granule launched straight up reaches against a linear
		 * drag: its speed over the drag, less what gravity takes back.
		 */
		double ApexFor(const double Speed)
		{
			const double Drag = SparkMachine.Drag;
			return Speed / Drag - Gravity / (Drag * Drag) * FMath::Loge(1.0 + Drag * Speed / Gravity);
		}

		/**
		 * The hall's air, kelvin.
		 */
		constexpr double AirKelvin = 293.0;

		/**
		 * The heat the air carries off a sphere a degree hotter than it, watts a square metre
		 * per kelvin: Ranz and Marshall's Nusselt number for a sphere in a stream, Nu = 2 + 0.6
		 * Re^(1/2) Pr^(1/3), with the air's conductivity and viscosity at the film's temperature
		 * (power laws through the tables of air from 273 to 2,500 K, within some ten per cent).
		 */
		double ConvectionCoefficient(const double DiameterMetres, const double SurfaceKelvin)
		{
			const double Film = 0.5 * (SurfaceKelvin + AirKelvin) / 273.0;
			const double Conductivity = 0.0241 * FMath::Pow(Film, 0.81);
			const double Viscosity = 1.33e-5 * FMath::Pow(Film, 1.72);
			const double Reynolds = SparkMachine.AirspeedMetresPerSecond * DiameterMetres / Viscosity;
			const double Nusselt = 2.0 + 0.6 * FMath::Sqrt(Reynolds) * FMath::Pow(0.71, 1.0 / 3.0);

			return Nusselt * Conductivity / DiameterMetres;
		}

		/**
		 * The mass of a ball of the granules' metal, grams.
		 */
		double MetalBallGrams(const double DiameterMetres)
		{
			return SparkMachine.MetalGramsPerCubicMetre * UE_DOUBLE_PI * FMath::Cube(DiameterMetres) / 6.0;
		}

		/**
		 * How long a granule of a size burns at its combustion temperature, seconds: the
		 * heat of what burns of it over what it radiates and the air carries off a second.
		 */
		double GlowSecondsOf(const double DiameterMetres)
		{
			const double Kelvin = SparkMachine.BurningKelvin;
			const double Heat = MetalBallGrams(DiameterMetres) * SparkMachine.BurntShare * SparkMachine.HeatJoulesPerGram;
			const double LostPerSquareMetre = SparkMachine.Emissivity * StefanBoltzmann * FMath::Pow(Kelvin, 4.0) + ConvectionCoefficient(DiameterMetres, Kelvin) * (Kelvin - AirKelvin);

			return Heat / (UE_DOUBLE_PI * FMath::Square(DiameterMetres) * LostPerSquareMetre);
		}

		/**
		 * How long the granules glow on average, seconds.
		 */
		constexpr double MeanGlowSeconds = SparkMachine.GlowSeconds * 0.5 * (1.0 + SparkMachine.ShortestGlowShare);

		/**
		 * How many lifetimes stand for the granules' spread of them.
		 */
		constexpr int32 GranuleLives = 16;

		/**
		 * Calls back for each of the granules' lifetimes that has some in the air at a shot's moment, with the ages of
		 * the youngest and the oldest of them, seconds: those thrown within that lifetime while the valve was open.
		 */
		void ForEachAirborne(const FDeviceShot& Shot, const TFunctionRef<void(double Youngest, double Oldest)>& Visit)
		{
			for (int32 Life = 0; Life < GranuleLives; ++Life)
			{
				const double Seconds = SparkMachine.GlowSeconds * FMath::Lerp(SparkMachine.ShortestGlowShare, 1.0, (Life + 0.5) / GranuleLives);
				const double Youngest = FMath::Max(0.0, Shot.SinceFiredSeconds - Shot.DurationSeconds);
				const double Oldest = FMath::Min(Shot.SinceFiredSeconds, Seconds);

				if (Oldest > Youngest)
				{
					Visit(Youngest, Oldest);
				}
			}
		}

		/**
		 * How high a granule launched straight up at a speed stands at
		 * an age, metres, slowed by the air and pulled down by gravity.
		 */
		double GranuleHeightAt(const double Speed, const double Seconds)
		{
			const double Falling = Gravity / SparkMachine.Drag;
			return (Speed + Falling) * (1.0 - FMath::Exp(-SparkMachine.Drag * Seconds)) / SparkMachine.Drag - Falling * Seconds;
		}

		/**
		 * The shot a cue fired: its age since it started and the valve's time,
		 * kept once the cue ends; none before it started or where no cue was set.
		 */
		FDeviceShot ShotOf(const FEffectCue& Cue)
		{
			if (Cue.DurationSeconds <= 0.0 || Cue.Elapsed < 0.0)
			{
				return {};
			}

			return FDeviceShot{.bHasFired = true, .SinceFiredSeconds = Cue.Elapsed, .DurationSeconds = Cue.ValveSeconds};
		}

		/**
		 * Programs some of the smoke machines, which run alike, from their cue.
		 */
		void Program(const TArrayView<FSmokeMachineState> Machines, const FEffectCue& Cue)
		{
			for (FSmokeMachineState& Machine : Machines)
			{
				Machine = FSmokeMachineState{.bIsArmed = Cue.bIsRunning, .Shot = ShotOf(Cue)};
			}
		}

		/**
		 * The devices' shots in `ShotsOf`'s order, as `TShot` (`FDeviceShot`, or `const FDeviceShot` to read them).
		 */
		template <typename TShot, typename TDevices> TStaticArray<TShot*, ShotCount> ShotsIn(TDevices& Devices)
		{
			TStaticArray<TShot*, ShotCount> Shots;
			int32 Index = 0;

			for (auto& Jet : Devices.Co2Jets)
			{
				Shots[Index++] = &Jet.Shot;
			}

			for (auto& Unit : Devices.FlameUnits)
			{
				Shots[Index++] = &Unit.Shot;
			}

			for (auto& Machine : Devices.SparkMachines)
			{
				Shots[Index++] = &Machine.Shot;
			}

			for (auto& Machine : Devices.SmokeMachines)
			{
				Shots[Index++] = &Machine.Shot;
			}

			return Shots;
		}
	}

	double BlackBodyLuminance(const double Kelvin)
	{
		return BlackBodyTristimulus(Kelvin).Y;
	}

	FLinearColor BlackBodyColor(const double Kelvin)
	{
		const FVector3d Tristimulus = BlackBodyTristimulus(Kelvin);
		const FVector3d Xyz = Tristimulus / Tristimulus.Y;

		// XYZ to linear Rec. 709 (sRGB's primaries, D65); a channel below zero is
		// outside the primaries' gamut and is clipped before the luminance is restored.
		const double R = FMath::Max(0.0, 3.2404542 * Xyz.X - 1.5371385 * Xyz.Y - 0.4985314 * Xyz.Z);
		const double G = FMath::Max(0.0, -0.9692660 * Xyz.X + 1.8760108 * Xyz.Y + 0.0415560 * Xyz.Z);
		const double B = FMath::Max(0.0, 0.0556434 * Xyz.X - 0.2040259 * Xyz.Y + 1.0572252 * Xyz.Z);
		const double Luminance = 0.2126 * R + 0.7152 * G + 0.0722 * B;

		return FLinearColor(static_cast<float>(R / Luminance), static_cast<float>(G / Luminance), static_cast<float>(B / Luminance));
	}

	bool IsValveOpen(const FDeviceShot& Shot, const bool bIsArmed)
	{
		return bIsArmed && Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && Shot.SinceFiredSeconds < Shot.DurationSeconds;
	}

	FFlameBurn FlameAt(const FFlameUnitState& Unit)
	{
		const FDeviceShot& Shot = Unit.Shot;
		if (!Unit.bIsArmed || !Shot.bHasFired || Shot.SinceFiredSeconds < 0.0)
		{
			return {};
		}

		const double Burn = BurnSeconds(Shot);
		const double Since = Shot.SinceFiredSeconds;
		const double Rise = Ease(FMath::Min(Since, Burn) / FlameUnit.RiseSeconds);
		const double Level = Since <= Burn ? Rise : Rise * (1.0 - Ease((Since - Burn) / FlameUnit.DieSeconds));
		const double FullHeight = FlameHeightOf(Unit);

		if (Level <= 0.0 || FullHeight <= 0.0)
		{
			return {};
		}

		// The gas that burns left the burner while the valve was open and
		// within the time it burns: the last of it as the valve closed.
		const double Speed = FlameSpeedFor(FullHeight) * 0.5 * (1.0 + FlameUnit.SlowestLaunchShare);
		const double Youngest = FMath::Max(0.0, Since - Burn);
		const double Oldest = FMath::Min(Since, FlameUnit.DieSeconds);
		constexpr int32 Ages = 8;
		double Heights = 0.0;
		double Burning = 0.0;
		for (int32 Index = 0; Index < Ages; ++Index)
		{
			const double Age = FMath::Lerp(Youngest, Oldest, (Index + 0.5) / Ages);
			const double Left = 1.0 - Ease((Age / FlameUnit.DieSeconds - FlameUnit.BurningShare) / (1.0 - FlameUnit.BurningShare));
			Heights += Left * TravelAgainstDrag(Speed, FlameUnit.Drag, Age);
			Burning += Left;
		}

		// The flame burns its full fuel while it stands; rising and dying, its light follows how much of it burns.
		return FFlameBurn{
			.Level = Level,
			.FootMetres = TravelAgainstDrag(Speed, FlameUnit.Drag, Youngest),
			.HeightMetres = Rise * FullHeight,
			.MiddleMetres = Burning > 0.0 ? Heights / Burning : 0.0,
			.LuminousFlux = Level * FlameUnit.RadiantFraction * HeatWatts(FullHeight) * SootEfficacy(),
		};
	}

	double FlameHeightOf(const FFlameUnitState& Unit)
	{
		const double Highest = Unit.bIsBigFlame ? FlameUnit.BigFlameHeightMetres : FlameUnit.HeightMetres;

		return Unit.Level < 1.0 ? HeightOf(FMath::Max(Unit.Level, 0.0) * HeatWatts(Highest)) : Highest;
	}

	double FuelGramsPerSecond(const double HeightMetres)
	{
		return HeatWatts(HeightMetres) / FlameUnit.FuelJoulesPerGram;
	}

	double FlameEmissivity(const double HeightMetres)
	{
		const double Surface = UE_DOUBLE_PI * FlameUnit.DiameterMetres * HeightMetres;
		return FlameUnit.RadiantFraction * HeatWatts(HeightMetres) / (StefanBoltzmann * FMath::Pow(FlameUnit.SootKelvin, 4.0) * Surface);
	}

	double FlameSpeedFor(const double HeightMetres)
	{
		// The gas flies its height in the time it burns: H = v / k (1 - e^(-k t)), solved for v.
		return HeightMetres / TravelAgainstDrag(1.0, FlameUnit.Drag, FlameUnit.DieSeconds);
	}

	double TravelAgainstDrag(const double Speed, const double Drag, const double Seconds)
	{
		return Speed / Drag * (1.0 - FMath::Exp(-Drag * Seconds));
	}

	double GranuleDiameterMetres()
	{
		// A bigger granule holds more metal for the surface it loses heat through, so it glows longer: halving the
		// bracket closes on the size that glows for the longest glow.
		static const double Diameter = [] {
			double Small = 1.0e-5;
			double Large = 5.0e-3;

			for (int32 Step = 0; Step < 60; ++Step)
			{
				const double Middle = 0.5 * (Small + Large);
				(GlowSecondsOf(Middle) < SparkMachine.GlowSeconds ? Small : Large) = Middle;
			}

			return 0.5 * (Small + Large);
		}();

		return Diameter;
	}

	double GranuleGrams()
	{
		return MetalBallGrams(GranuleDiameterMetres());
	}

	double GranuleKelvin(const double LifeShare)
	{
		return FMath::Lerp(SparkMachine.BurningKelvin, SparkMachine.FadingKelvin, Ease((LifeShare - SparkMachine.BurningShare) / (1.0 - SparkMachine.BurningShare)));
	}

	double LaunchSpeedFor(const double HeightMetres)
	{
		// The apex grows with the speed, so halving the bracket closes on the speed that reaches the height.
		double Slow = 0.0;
		double Fast = 100.0;
		for (int32 Step = 0; Step < 60; ++Step)
		{
			const double Speed = 0.5 * (Slow + Fast);
			(ApexFor(Speed) < HeightMetres ? Slow : Fast) = Speed;
		}

		return 0.5 * (Slow + Fast);
	}

	double GranuleRate(const FSparkMachineState& Machine)
	{
		const double Height = FMath::Clamp(Machine.HeightMetres, SparkMachine.MinimumHeightMetres, SparkMachine.MaximumHeightMetres);
		const double Throw = (Height - SparkMachine.MinimumHeightMetres) / (SparkMachine.MaximumHeightMetres - SparkMachine.MinimumHeightMetres);
		const double Feed = SparkMachine.FeedGramsPerSecond * FMath::Lerp(0.5, 1.0, Throw) * FMath::Clamp(Machine.Density, 0.0, 1.0);

		return Feed / GranuleGrams();
	}

	double FountainFlux(const FSparkMachineState& Machine)
	{
		// Each granule is a glowing sphere (its flux pi times its luminance times its
		// surface); a full fountain holds every granule of the last lifetime, each at
		// its own share of its life. The mean over a life is worked out once.
		static const double MeanFlux = [] {
			constexpr int32 Steps = 64;
			const double Surface = UE_DOUBLE_PI * FMath::Square(GranuleDiameterMetres());

			double Sum = 0.0;
			for (int32 Step = 0; Step < Steps; ++Step)
			{
				Sum += UE_DOUBLE_PI * SparkMachine.Emissivity * BlackBodyLuminance(GranuleKelvin((Step + 0.5) / Steps)) * Surface / Steps;
			}

			return Sum;
		}();

		return GranuleRate(Machine) * MeanGlowSeconds * MeanFlux;
	}

	double FountainFluxAt(const FSparkMachineState& Machine)
	{
		const FDeviceShot& Shot = Machine.Shot;
		if (!Shot.bHasFired || Shot.SinceFiredSeconds < 0.0)
		{
			return 0.0;
		}

		// The granules in the air, as a share of a full fountain's.
		double Airborne = 0.0;
		ForEachAirborne(Shot, [&Airborne](const double Youngest, const double Oldest) {
			Airborne += (Oldest - Youngest) / GranuleLives;
		});

		return FountainFlux(Machine) * Airborne / MeanGlowSeconds;
	}

	double FountainMiddleAt(const FSparkMachineState& Machine)
	{
		const FDeviceShot& Shot = Machine.Shot;
		if (!Shot.bHasFired || Shot.SinceFiredSeconds <= 0.0)
		{
			return 0.0;
		}

		const double Speed = LaunchSpeedFor(FMath::Clamp(Machine.HeightMetres, SparkMachine.MinimumHeightMetres, SparkMachine.MaximumHeightMetres)) * 0.5 * (SparkMachine.SlowestLaunchShare + SparkMachine.FastestLaunchShare);

		// The mean height of a lifetime's granules: as many of each age between the youngest and the oldest of them.
		constexpr int32 Ages = 8;
		double Heights = 0.0;
		double Airborne = 0.0;
		ForEachAirborne(Shot, [Speed, &Heights, &Airborne](const double Youngest, const double Oldest) {
			for (int32 Age = 0; Age < Ages; ++Age)
			{
				Heights += GranuleHeightAt(Speed, FMath::Lerp(Youngest, Oldest, (Age + 0.5) / Ages)) * (Oldest - Youngest) / Ages;
			}

			Airborne += Oldest - Youngest;
		});

		return Airborne > 0.0 ? Heights / Airborne : 0.0;
	}

	double Co2VisibleSeconds(const FDeviceShot& Shot)
	{
		return Shot.DurationSeconds + Co2Jet.LingerSeconds;
	}

	double FlameVisibleSeconds(const FDeviceShot& Shot)
	{
		return BurnSeconds(Shot) + FMath::Max(FlameUnit.DieSeconds, FlameUnit.ShimmerSeconds * 1.15);
	}

	double FlameLightAt(const FFlameUnitState& Unit)
	{
		return Unit.Level * FlameAt(Unit).Level;
	}

	double FlameRisesFor(const FFlameUnitState& Unit)
	{
		return FMath::Max(FMath::Min(BurnSeconds(Unit.Shot), FlameUnit.RiseSeconds) - Unit.Shot.SinceFiredSeconds, 0.0);
	}

	double SparksVisibleSeconds(const FDeviceShot& Shot)
	{
		return Shot.DurationSeconds + SparkMachine.GlowSeconds;
	}

	bool IsShowing(const FDeviceShot& Shot, const double VisibleSeconds)
	{
		return Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && Shot.SinceFiredSeconds < VisibleSeconds;
	}

	bool IsAnyShowing(const FEffectDevicesState& Devices)
	{
		return Algo::AnyOf(Devices.Co2Jets, [](const FCo2JetState& Jet) {
			return IsShowing(Jet.Shot, Co2VisibleSeconds(Jet.Shot));
		}) || Algo::AnyOf(Devices.FlameUnits, [](const FFlameUnitState& Unit) {
			return Unit.bIsArmed && IsShowing(Unit.Shot, FlameVisibleSeconds(Unit.Shot));
		}) || Algo::AnyOf(Devices.SparkMachines, [](const FSparkMachineState& Machine) {
			return IsShowing(Machine.Shot, SparksVisibleSeconds(Machine.Shot));
		}) || Algo::AnyOf(Devices.SmokeMachines, [](const FSmokeMachineState& Machine) {
			return IsShowing(Machine.Shot, SmokePlume::VisibleSeconds(Machine.Shot)) || IsShowing(Machine.Earlier, SmokePlume::VisibleSeconds(Machine.Earlier));
		}) || IsShowing(Devices.Confetti.Shot, ConfettiFallSeconds);
	}

	TStaticArray<FDeviceShot*, ShotCount> ShotsOf(FEffectDevicesState& Devices)
	{
		return ShotsIn<FDeviceShot>(Devices);
	}

	TStaticArray<const FDeviceShot*, ShotCount> ShotsOf(const FEffectDevicesState& Devices)
	{
		return ShotsIn<const FDeviceShot>(Devices);
	}

	bool IsSameShot(const FDeviceShot& Shot, const FDeviceShot& Other)
	{
		return Shot.bHasFired == Other.bHasFired && Shot.SinceFiredSeconds == Other.SinceFiredSeconds && Shot.DurationSeconds == Other.DurationSeconds;
	}

	void Program(const EEffect Effect, const FEffectsState& Cues, const uint8 BlastJets, FEffectDevicesState& Devices)
	{
		switch (Effect)
		{
			case EEffect::Flames:
				for (FFlameUnitState& Unit : Devices.FlameUnits)
				{
					Unit = FFlameUnitState{.bIsArmed = Cues.Flames.bIsRunning, .Shot = ShotOf(Cues.Flames), .Level = Cues.KeptFlameLevel.Get(1.0)};
				}

				break;

			case EEffect::Sparks:
				for (FSparkMachineState& Machine : Devices.SparkMachines)
				{
					Machine = FSparkMachineState{.bIsArmed = Cues.Sparks.bIsRunning, .Shot = ShotOf(Cues.Sparks), .HeightMetres = SparkMachine.MaximumHeightMetres};
				}

				break;

			case EEffect::Jets:
				for (int32 Jet = 0; Jet < JetCount; ++Jet)
				{
					const bool bIsInBlast = (BlastJets & (1u << Jet)) != 0u;
					Devices.Co2Jets[Jet] = FCo2JetState{.bIsArmed = bIsInBlast && Cues.Jets.bIsRunning, .Shot = bIsInBlast ? ShotOf(Cues.Jets) : FDeviceShot()};
				}

				break;

			case EEffect::SmokeColumns:
				Program(MakeArrayView(Devices.SmokeMachines).Left(SmokeColumnCount), Cues.SmokeColumns);
				break;

			case EEffect::SmokeBed:
				Program(MakeArrayView(Devices.SmokeMachines).RightChop(SmokeColumnCount), Cues.SmokeBed);
				break;

			case EEffect::Confetti:
				Devices.Confetti = FConfettiState{.bIsArmed = Cues.Confetti.bIsRunning, .Pieces = Cues.ConfettiPieces, .Shot = ShotOf(Cues.Confetti)};
				break;

			case EEffect::Count:
				checkNoEntry();
				break;
		}
	}

	FEffectDevicesState Program(const FEffectsState& Cues, const uint8 BlastJets)
	{
		FEffectDevicesState Devices;

		for (int32 Effect = 0; Effect < static_cast<int32>(EEffect::Count); ++Effect)
		{
			Program(static_cast<EEffect>(Effect), Cues, BlastJets, Devices);
		}

		return Devices;
	}

	TOptional<double> LongestShotSeconds(const EEffect Effect)
	{
		switch (Effect)
		{
			case EEffect::Flames:
				return FlameUnit.LongestShotSeconds;

			case EEffect::Sparks:
				return SparkMachine.BagGrams / SparkMachine.FeedGramsPerSecond;

			case EEffect::Jets:
				return Co2Jet.CylinderKilograms / Co2Jet.LiquidKilogramsPerSecond;

			case EEffect::SmokeColumns:
				return SmokeMachines::PersonalityOf(SmokeMachines::EKind::VerticalFogger).LongestBurstSeconds;

			case EEffect::SmokeBed:
				return FMath::Min(SmokeMachines::PersonalityOf(SmokeMachines::EKind::FanGenerator).LongestBurstSeconds, SmokeMachines::PersonalityOf(SmokeMachines::EKind::FogMachine).LongestBurstSeconds);

			case EEffect::Confetti:
			case EEffect::Count:
				break;
		}

		return {};
	}

	double RecoverySecondsOf(const EEffect Effect)
	{
		switch (Effect)
		{
			case EEffect::SmokeColumns:
				return SmokeMachines::PersonalityOf(SmokeMachines::EKind::VerticalFogger).RecoverySeconds;

			case EEffect::SmokeBed:
				return FMath::Max(SmokeMachines::PersonalityOf(SmokeMachines::EKind::FanGenerator).RecoverySeconds, SmokeMachines::PersonalityOf(SmokeMachines::EKind::FogMachine).RecoverySeconds);

			case EEffect::Flames:
			case EEffect::Sparks:
			case EEffect::Jets:
			case EEffect::Confetti:
			case EEffect::Count:
				break;
		}

		return 0.0;
	}

	FString SystemPath(const FStringView Name)
	{
		return FString::Printf(TEXT("/Game/Generated/Effects/%.*s"), Name.Len(), Name.GetData());
	}
}
