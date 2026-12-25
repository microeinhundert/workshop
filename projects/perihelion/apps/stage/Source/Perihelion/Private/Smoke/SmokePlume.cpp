#include "SmokePlume.h"

#include "Algo/BinarySearch.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageHaze.h"

namespace Perihelion::SmokePlume
{
	namespace
	{
		using SmokeMachines::EKind;
		using SmokeMachines::FMachine;
		using SmokeMachines::FPersonality;

		/**
		 * How fast a jet swallows the air round it, as a share of its own speed.
		 */
		constexpr double JetEntrainment = 0.08;

		/**
		 * The same for a plume its warmth carries, half as fast again.
		 */
		constexpr double PlumeEntrainment = 0.13;

		/**
		 * How strongly the hall's air, warmer the higher it is, holds down what rises through it, per second squared: a
		 * third of a kelvin a metre, an estimate that ends a column where the makers have it.
		 */
		constexpr double Stratification = 0.01;

		/**
		 * The hall's air, kelvin.
		 */
		constexpr double HallKelvin = 293.0;

		/**
		 * Gravity, metres a second squared.
		 */
		constexpr double Gravity = 9.81;

		/**
		 * How far apart the stations of a path stand.
		 */
		constexpr double StationStep = 0.02;

		/**
		 * The longest path followed.
		 */
		constexpr double LongestPath = 40.0;

		/**
		 * The speed at which a burst has spent its push: the hall's own air moves as fast.
		 */
		constexpr double SpentSpeed = 0.25;

		/**
		 * The speed under which the hall's eddies begin to carry the smoke off.
		 */
		constexpr double SlowSpeed = 0.55;

		/**
		 * The deviation of the smoke across a plume over the plume's radius as `FStation` has it: the smoke spreads a
		 * quarter wider than the speed does.
		 */
		constexpr double DeviationShare = 0.625;

		/**
		 * How long the puffs of the finest level stand for, seconds of a burst; each level's stand for twice as long as
		 * the one's under it.
		 */
		constexpr double FinestSeconds = 0.00075;

		/**
		 * How many levels there are: the last one's puffs stand for longer than any burst.
		 */
		constexpr int32 Levels = 17;

		/**
		 * How many of them, the finest, stand only in a jet's first half metre, where the smoke is a hand wide and
		 * flies.
		 */
		constexpr int32 NozzleLevels = 2;

		/**
		 * How far apart the puffs of a level stand where it is the right one, in their own deviations.
		 */
		constexpr double Spacing = 1.1;

		/**
		 * How far apart a jet's own eddies follow one another, in its deviations: a width and a half.
		 */
		constexpr double WrithingSpacing = 6.0;

		/**
		 * The quickest of them told apart, seconds from one to the next.
		 */
		constexpr double QuickestWrithing = 0.0025;

		/**
		 * How far from its nozzle a jet has begun to roll up, metres: it leaves as round as the nozzle and grows its
		 * first lobes a few widths on.
		 */
		constexpr double RollsUpBy = 0.08;

		/**
		 * From where on its way to where the larger eddies take a jet over, metres: before, it is torn as much by those
		 * of half the size that ride on them.
		 */
		constexpr double GrownUp[2] = {0.2, 0.6};

		/**
		 * How strong those are, as a share of the larger, before and after: they notch the outline between one swing of
		 * it and the next.
		 */
		constexpr double FinerWrithing[2] = {1.2, 0.7};

		/**
		 * How far those swell and pinch the jet, as a share of what the larger do, before and after.
		 */
		constexpr double FinerSwelling[2] = {0.9, 0.3};

		/**
		 * How far over the deck the middle of a jet stays, in its deviations: as far out as its smoke still shows.
		 */
		constexpr double ClearOfTheDeck = 2.0;

		/**
		 * From where on its way to where a jet grows old, metres: its first eddies roll up whole, one behind the other,
		 * and tear it as wide as it is; further on they have broken up into many small ones that go every way at once.
		 */
		constexpr double GrowsOld[2] = {3.0, 6.0};

		/**
		 * How far they throw it aside, in its deviations, while it is young and once it is old.
		 */
		constexpr double WrithingAside[2] = {0.9, 0.45};

		/**
		 * How far they swell and pinch it then, as a share of its width.
		 */
		constexpr double WrithingSwell[2] = {0.35, 0.2};

		/**
		 * How fast the hall's eddies carry smoke to and fro, metres a second, on the level.
		 */
		constexpr double EddySpeed = 0.3;

		/**
		 * The same up and down, where the air lies in layers.
		 */
		constexpr double UprightEddySpeed = 0.2;

		/**
		 * How long one of those eddies keeps its way.
		 */
		constexpr double EddySeconds = 6.0;

		/**
		 * The way the hall's air drifts, metres a second: off the stage toward the audience and a little up, as its
		 * haze does.
		 */
		const FVector HallDrift(0.0, 0.03, 0.27);

		/**
		 * When the last of the smoke begins to go, so that none is there as it ends.
		 */
		constexpr double GoingSeconds = 35.0;

		/**
		 * The extinction under which a puff is not worth its place.
		 */
		constexpr double LeastExtinction = 1e-5;

		/**
		 * A burst's path with what the puffs ask of it.
		 */
		struct FPath
		{
			/**
			 * The stations, by their age.
			 */
			TArray<FStation> Stations;

			/**
			 * When the smoke has slowed so far that the hall's eddies take over.
			 */
			double SlowSeconds = 0.0;
		};

		/**
		 * Follows a round jet with buoyancy through still, layered air (Morton, Taylor and Turner, 1956): its volume
		 * grows by what it swallows, its level momentum stays and its warmth adds to the upright.
		 */
		FPath Follow(const FPersonality& Personality)
		{
			const double Area = UE_DOUBLE_PI * FMath::Square(Personality.OutletDiameterMetres / 2.0);
			const double Elevation = FMath::DegreesToRadians(Personality.ElevationDegrees);
			double Volume = Area * Personality.ExitSpeed;
			double Buoyancy = Gravity * Personality.ExcessKelvin / HallKelvin * Volume;
			FVector2D Momentum = Volume * Personality.ExitSpeed * FVector2D(FMath::Cos(Elevation), FMath::Sin(Elevation));
			FStation Station;
			FPath Path;

			while (Station.Metres < LongestPath)
			{
				const double Push = Momentum.Size();
				Station.Speed = Push / Volume;
				Station.Radius = Volume / FMath::Sqrt(UE_DOUBLE_PI * Push);
				Station.VolumeFlux = Volume;
				Station.Rise = Momentum.Y / Push;
				Path.Stations.Add(Station);

				if (Station.Speed >= SlowSpeed)
				{
					Path.SlowSeconds = Station.AgeSeconds;
				}

				if (Station.Speed < SpentSpeed)
				{
					break;
				}

				const double Buoyant = 5.0 * FMath::Max(Buoyancy, 0.0) * FMath::Square(Volume) / (8.0 * PlumeEntrainment * FMath::Sqrt(UE_DOUBLE_PI) * FMath::Pow(Push, 2.5));
				const double Entrainment = FMath::Lerp(JetEntrainment, PlumeEntrainment, FMath::Min(Buoyant, 1.0));
				Station.Metres += StationStep;
				Station.AgeSeconds += StationStep / Station.Speed;
				Station.Ahead += StationStep * Momentum.X / Push;
				Station.Up += StationStep * Station.Rise;
				Momentum.Y += StationStep * Buoyancy * Volume / Push;
				Buoyancy -= StationStep * Stratification * Volume * Station.Rise;
				Volume += StationStep * 2.0 * Entrainment * FMath::Sqrt(UE_DOUBLE_PI * Push);
			}

			return Path;
		}

		/**
		 * A class's path, followed once.
		 */
		const FPath& SolvedPath(const EKind Kind)
		{
			static const FPath VerticalFogger = Follow(SmokeMachines::PersonalityOf(EKind::VerticalFogger));
			static const FPath FanGenerator = Follow(SmokeMachines::PersonalityOf(EKind::FanGenerator));
			static const FPath FogMachine = Follow(SmokeMachines::PersonalityOf(EKind::FogMachine));

			switch (Kind)
			{
				case EKind::FanGenerator:
					return FanGenerator;
				case EKind::FogMachine:
					return FogMachine;
				case EKind::VerticalFogger:
					break;
			}

			return VerticalFogger;
		}

		/**
		 * Where a path's smoke is at an age, between its two nearest stations: at the path's end from there on.
		 */
		FStation StationAt(const FPath& Path, const double AgeSeconds)
		{
			const TArray<FStation>& Stations = Path.Stations;
			const int32 After = Algo::LowerBoundBy(Stations, AgeSeconds, &FStation::AgeSeconds);

			if (After <= 0 || After >= Stations.Num())
			{
				return After <= 0 ? Stations[0] : Stations.Last();
			}

			const FStation& First = Stations[After - 1];
			const FStation& Second = Stations[After];
			const double Share = (AgeSeconds - First.AgeSeconds) / (Second.AgeSeconds - First.AgeSeconds);

			return {
				.Metres = FMath::Lerp(First.Metres, Second.Metres, Share),
				.AgeSeconds = AgeSeconds,
				.Ahead = FMath::Lerp(First.Ahead, Second.Ahead, Share),
				.Up = FMath::Lerp(First.Up, Second.Up, Share),
				.Speed = FMath::Lerp(First.Speed, Second.Speed, Share),
				.Radius = FMath::Lerp(First.Radius, Second.Radius, Share),
				.VolumeFlux = FMath::Lerp(First.VolumeFlux, Second.VolumeFlux, Share),
				.Rise = FMath::Lerp(First.Rise, Second.Rise, Share),
			};
		}

		/**
		 * A number in [0, 1) that is a machine's own, another for each thing asked of it.
		 */
		double ChanceOf(const int32 Place, const int32 Thing)
		{
			const uint32 Mixed = HashCombine(HashCombine(static_cast<uint32>(Place) + 1U, static_cast<uint32>(Thing) + 101U), 1009U);
			return (Mixed >> 8U) / static_cast<double>(1 << 24);
		}

		/**
		 * How far the hall's eddies have spread what floats in them after a time, a Gaussian's deviation, by Taylor's
		 * law: with their speed while they keep their way, and as the root of the time after that.
		 */
		double SpreadBy(const double Speed, const double Seconds)
		{
			return Speed * FMath::Sqrt(2.0 * EddySeconds * (Seconds - EddySeconds * (1.0 - FMath::Exp(-Seconds / EddySeconds))));
		}

		/**
		 * What a jet's own eddies do to the smoke that left at a moment.
		 */
		struct FWrithing
		{
			/**
			 * How far they have thrown it to the side, -1 to 1.
			 */
			double Side = 0.0;

			/**
			 * How far up.
			 */
			double Up = 0.0;

			/**
			 * How far they have swollen it, or pinched it below 0.
			 */
			double Swollen = 0.0;
		};

		/**
		 * What they do where they follow one another after so many seconds. The eddies of a jet grow with it, two of
		 * them rolling up into one on the way, so each size of them is a beat twice as slow as the one before, and the
		 * smoke goes over from beat to beat as it widens.
		 */
		FWrithing WrithingOf(const int32 Place, const double Into, const double Apart)
		{
			const double Size = FMath::Log2(FMath::Max(Apart / QuickestWrithing, 1.0));
			const int32 Smaller = FMath::FloorToInt32(Size);
			FWrithing Sum;

			for (const int32 Beat : {Smaller, Smaller + 1})
			{
				const double Weight = 1.0 - FMath::Abs(Size - Beat);
				const double Turned = UE_DOUBLE_TWO_PI * (Into / (QuickestWrithing * FMath::Pow(2.0, Beat)) + ChanceOf(Place, 8 + Beat));
				// No two eddies are alike, so none follows the last at quite the same distance.
				const double Phase = Turned + 0.9 * FMath::Sin(0.37 * Turned);
				Sum.Side += Weight * FMath::Sin(Phase);
				Sum.Up += Weight * FMath::Sin(0.71 * Phase + 1.0);
				Sum.Swollen += Weight * FMath::Sin(0.83 * Phase + 2.6);
			}

			return Sum;
		}

		/**
		 * One moment's smoke of a burst: where it is and how far it has spread.
		 */
		struct FParcel
		{
			/**
			 * Its middle, from the outlet.
			 */
			FVector Middle = FVector::ZeroVector;

			/**
			 * The way it flows, of unit length.
			 */
			FVector Way = FVector::UpVector;

			/**
			 * How fast it flows, metres a second.
			 */
			double Speed = 0.0;

			/**
			 * The deviation of its smoke on the level.
			 */
			double Across = 0.0;

			/**
			 * The deviation up and down.
			 */
			double Upright = 0.0;

			/**
			 * What its deviation on the level would be had its own eddies neither swollen nor pinched it.
			 */
			double Even = 0.0;

			/**
			 * How long the hall's eddies have had it.
			 */
			double HungSeconds = 0.0;
		};

		/**
		 * The smoke that left a machine some time ago, a while after its burst began and a while before the pump stops.
		 */
		FParcel ParcelAt(const FMachine& Machine, const int32 Place, const double AgeSeconds, const double Into, const double Left)
		{
			const FPath& Path = SolvedPath(Machine.Kind);
			const FVector Ahead = Machine.Ahead();

			// The head of a burst pushes through still air, so it is wider and slower than what follows it.
			const double Head = FMath::Exp(-FMath::Square(Into / (0.1 * (AgeSeconds + Into) + 0.02)));

			// The wave that follows the stopped pump runs up the jet at twice the jet's pace, and reaches this smoke at
			// four thirds of what was left of the burst. Behind it the smoke's speed falls as one over the time.
			const double Overtaken = 4.0 / 3.0 * Left;
			const double Behind = FMath::Max(AgeSeconds - Overtaken, 0.0);
			const double Slowing = FMath::Max(Overtaken, 0.05);
			const double Flown = (Behind > 0.0 ? Overtaken + Slowing * FMath::Loge(1.0 + Behind / Slowing) : AgeSeconds) * (1.0 - 0.2 * Head);
			const FStation Station = StationAt(Path, Flown);

			FParcel Parcel;
			Parcel.HungSeconds = FMath::Max(AgeSeconds - FMath::Min(Path.SlowSeconds, FMath::Max(Overtaken, 0.2)), 0.0);
			Parcel.Speed = FMath::Max(Station.Speed * Slowing / (Slowing + Behind), 0.05);

			// It takes in air three times as fast behind the wave.
			const double Jet = DeviationShare * Station.Radius;
			const double Swallowed = Behind > 0.0 ? 2.0 * FMath::Max(Jet - DeviationShare * StationAt(Path, Overtaken).Radius, 0.0) : 0.0;
			const double Apart = WrithingSpacing * Jet / Station.Speed;
			const double Old = FMath::SmoothStep(GrowsOld[0], GrowsOld[1], Station.Metres);
			const double RolledUp = FMath::SmoothStep(0.0, RollsUpBy, Station.Metres);
			const double Grown = FMath::SmoothStep(GrownUp[0], GrownUp[1], Station.Metres);
			const double Ridden = FMath::Lerp(FinerWrithing[0], FinerWrithing[1], Grown) * (1.0 - Old);
			const double Notched = FMath::Lerp(FinerSwelling[0], FinerSwelling[1], Grown) * (1.0 - Old);
			const FWrithing Finer = WrithingOf(Place, Into, 0.5 * Apart);
			FWrithing Writhing = WrithingOf(Place, Into, Apart);
			Writhing.Side = RolledUp * (Writhing.Side + Ridden * Finer.Side);
			Writhing.Up = RolledUp * (Writhing.Up + Ridden * Finer.Up);
			Writhing.Swollen = RolledUp * (Writhing.Swollen + Notched * Finer.Swollen);
			const double Even = (Jet + Swallowed) * (1.0 + 0.45 * Head);
			// A jet's own eddies die as it does.
			const double Own = Even * (1.0 + FMath::Lerp(WrithingSwell[0], WrithingSwell[1], Old) * Writhing.Swollen * FMath::Exp(-0.5 * Parcel.HungSeconds));
			Parcel.Even = FMath::Sqrt(FMath::Square(Even) + FMath::Square(SpreadBy(EddySpeed, Parcel.HungSeconds)));
			Parcel.Across = FMath::Sqrt(FMath::Square(Own) + FMath::Square(SpreadBy(EddySpeed, Parcel.HungSeconds)));
			Parcel.Upright = FMath::Sqrt(FMath::Square(Own) + FMath::Square(SpreadBy(UprightEddySpeed, Parcel.HungSeconds)));

			// What the wave leaves behind is still warm and goes on rising, as far as the air under the roof lets it.
			constexpr double Lift = 6.0;
			const double Lifted = Lift * (1.0 - FMath::Exp(-0.25 * (AgeSeconds - Flown) / Lift));
			const FVector Drifted = HallDrift * (Parcel.HungSeconds + 0.4 * (AgeSeconds - Parcel.HungSeconds));

			// A cloud goes with the eddy it hangs in.
			const double Turn = UE_DOUBLE_TWO_PI * ChanceOf(Place, 1) + 0.3 * Into;
			const FVector Side(Ahead.Z, 0.0, -Ahead.X);
			const FVector Upward = Station.Rise * -Ahead + FMath::Sqrt(FMath::Max(1.0 - FMath::Square(Station.Rise), 0.0)) * FVector::YAxisVector;
			const FVector Wandered = FMath::Lerp(WrithingAside[0], WrithingAside[1], Old) * Own * (Writhing.Side * Side + Writhing.Up * Upward);
			const FVector Eddied = 0.22 * Parcel.HungSeconds / (1.0 + Parcel.HungSeconds / 25.0) * FVector(FMath::Cos(Turn), 0.25 * FMath::Sin(1.7 * Turn), FMath::Sin(Turn));

			// The deck turns a jet back: none of it is thrown through the boards the machine stands on.
			const double Thrown = SmokeMachines::PersonalityOf(Machine.Kind).OutletHeightMetres + Station.Up + Wandered.Y - ClearOfTheDeck * Own;
			const double TurnedBack = FMath::Max(-Thrown, 0.0) * FMath::Exp(-0.5 * Parcel.HungSeconds);

			Parcel.Middle = Station.Ahead * Ahead + (Station.Up + Lifted + TurnedBack) * FVector::YAxisVector + Drifted + Wandered + Eddied;
			const FVector Flow = FMath::Sqrt(FMath::Max(1.0 - FMath::Square(Station.Rise), 0.0)) * Ahead + Station.Rise * FVector::YAxisVector;
			Parcel.Way = FMath::Lerp(Flow, FVector::YAxisVector, FMath::SmoothStep(1.0, 8.0, Parcel.HungSeconds)).GetSafeNormal(UE_SMALL_NUMBER, FVector::YAxisVector);

			return Parcel;
		}

		/**
		 * The level of puffs that fits smoke as wide and as fast as this, with its fraction: where the puffs of a level
		 * stand `Spacing` deviations apart.
		 */
		double LevelFor(const double Across, const double Speed)
		{
			return FMath::Clamp(FMath::Log2(Spacing * Across / (Speed * FinestSeconds)), 0.0, Levels - 1.0);
		}

		/**
		 * The age by which a path's smoke has outgrown a level of puffs.
		 */
		double OutgrownSeconds(const EKind Kind, const int32 Level)
		{
			/**
			 * The ages of a path, level by level.
			 */
			const auto Outgrown = [](const FPath& Path) {
				TStaticArray<double, Levels> Ages(InPlace, HangingSeconds);

				for (int32 Station = Path.Stations.Num() - 1; Station >= 0; --Station)
				{
					const FStation& At = Path.Stations[Station];

					for (int32 Fine = 0; Fine < Levels && LevelFor(DeviationShare * At.Radius, At.Speed) >= Fine + 1.0; ++Fine)
					{
						Ages[Fine] = At.AgeSeconds;
					}
				}

				return Ages;
			};
			static const TStaticArray<double, Levels> VerticalFogger = Outgrown(SolvedPath(EKind::VerticalFogger));
			static const TStaticArray<double, Levels> FanGenerator = Outgrown(SolvedPath(EKind::FanGenerator));
			static const TStaticArray<double, Levels> FogMachine = Outgrown(SolvedPath(EKind::FogMachine));

			switch (Kind)
			{
				case EKind::VerticalFogger:
					return VerticalFogger[Level];
				case EKind::FanGenerator:
					return FanGenerator[Level];
				default:
					return FogMachine[Level];
			}
		}

		/**
		 * The share of a burst's droplets that is still there at an age: the rest has dried, and the last of them go
		 * before the puff ends.
		 */
		double LeftAt(const FPersonality& Personality, const double AgeSeconds)
		{
			return FMath::Exp(-AgeSeconds / Personality.DryingSeconds) * (1.0 - FMath::SmoothStep(GoingSeconds, HangingSeconds, AgeSeconds));
		}

		/**
		 * The integral of a Gaussian of deviation one, from the middle out, over the whole of one side (Winitzki's form
		 * of the error function, within a ten-thousandth).
		 */
		double ErrorFunction(const double Value)
		{
			const double Squared = Value * Value;
			return FMath::Sign(Value) * FMath::Sqrt(1.0 - FMath::Exp(-Squared * (4.0 / UE_DOUBLE_PI + 0.147 * Squared) / (1.0 + 0.147 * Squared)));
		}

		/**
		 * A step as a puff measures it: in its deviations across and along its axis.
		 */
		FVector InPuff(const FPuff& Puff, const FVector& Step)
		{
			const double Along = Step | Puff.Axis;
			return (Step - Along * Puff.Axis) / Puff.Across + Along / Puff.Along * Puff.Axis;
		}
	}

	TConstArrayView<FStation> PathOf(const EKind Kind)
	{
		return SolvedPath(Kind).Stations;
	}

	double VisibleSeconds(const FDeviceShot& Shot)
	{
		return Shot.DurationSeconds + HangingSeconds;
	}

	TArray<FPuff> PuffsOf(const FMachine& Machine, const int32 Place, const FDeviceShot& Shot)
	{
		TArray<FPuff> Puffs;
		const FPersonality& Personality = SmokeMachines::PersonalityOf(Machine.Kind);
		const double Lasts = FMath::Min(Shot.DurationSeconds, Personality.LongestBurstSeconds);
		const double Since = Shot.SinceFiredSeconds;

		if (!Shot.bHasFired || Since <= 0.0 || Since >= Lasts + HangingSeconds)
		{
			return Puffs;
		}

		const FVector Outlet = Machine.Outlet();
		const double Blown = FMath::Min(Since, Lasts);
		const double BlockedASecond = Personality.FluidGramsPerSecond * StageHaze::SquareMetresPerGram;

		// The burst is cut into puffs by when their smoke left: level by level, each cut twice as coarse as the one
		// before. Smoke shows in the level that fits its width, and goes over into the next as it widens, so the puffs
		// always overlap and their number stays small however long a burst is.
		for (int32 Level = 0; Level < Levels; ++Level)
		{
			const double Slice = FinestSeconds * FMath::Pow(2.0, Level);
			const double Oldest = FMath::Min(Since, OutgrownSeconds(Machine.Kind, Level) + Slice);
			const int32 First = FMath::Max(FMath::FloorToInt32((Since - Oldest) / Slice), 0);

			for (int32 Index = First; Index * Slice < Blown; ++Index)
			{
				const double From = Index * Slice;
				const double To = FMath::Min(From + Slice, Blown);
				const double Into = 0.5 * (From + To);
				const double Age = Since - Into;

				if (Age >= HangingSeconds)
				{
					continue;
				}

				const FParcel Parcel = ParcelAt(Machine, Place, Age, Into, Lasts - Into);
				const double Fits = 1.0 - FMath::Abs(LevelFor(Parcel.Even, Parcel.Speed) - Level);

				if (Fits <= 0.0)
				{
					continue;
				}

				const double Hangs = FMath::SmoothStep(1.0, 8.0, Parcel.HungSeconds);
				const double Along = FMath::Max(FMath::Lerp(Parcel.Across, Parcel.Upright, Hangs), 0.75 * Parcel.Speed * (To - From) * (1.0 - Hangs));
				const double Volume = FMath::Pow(UE_DOUBLE_TWO_PI, 1.5) * FMath::Square(Parcel.Across) * Along;
				const double Extinction = Fits * BlockedASecond * (To - From) * LeftAt(Personality, Age) / Volume;

				if (Extinction >= LeastExtinction)
				{
					Puffs.Add({.Middle = Outlet + Parcel.Middle,
						.Across = Parcel.Across,
						.Axis = Parcel.Way,
						.Along = Along,
						.Extinction = Extinction,
						.AgeSeconds = Age,
						.Torn = FMath::SmoothStep(1.0, 16.0, Parcel.HungSeconds),
						.Pattern = ChanceOf(Place, Level - NozzleLevels),
						.Passed = -Spacing * Index});
				}
			}
		}

		return Puffs;
	}

	TArray<FPuff> SmokeIn(const FEffectDevicesState& Devices)
	{
		const TConstArrayView<FMachine> Machines = PropsLayout::SmokeMachines();
		TArray<FPuff> Smoke;

		for (int32 Place = 0; Place < Machines.Num() && Place < SmokeMachineCount; ++Place)
		{
			for (const FDeviceShot* const Shot : {&Devices.SmokeMachines[Place].Earlier, &Devices.SmokeMachines[Place].Shot})
			{
				Smoke.Append(PuffsOf(Machines[Place], Place, *Shot));
			}
		}

		return Smoke;
	}

	double ExtinctionAt(const TConstArrayView<FPuff> Puffs, const FVector& Point)
	{
		double Sum = 0.0;

		for (const FPuff& Puff : Puffs)
		{
			Sum += Puff.Extinction * FMath::Exp(-0.5 * InPuff(Puff, Point - Puff.Middle).SizeSquared());
		}

		return Sum;
	}

	double BlockedSquareMetres(const FPuff& Puff)
	{
		return Puff.Extinction * FMath::Pow(UE_DOUBLE_TWO_PI, 1.5) * FMath::Square(Puff.Across) * Puff.Along;
	}

	double DepthBetween(const TConstArrayView<FPuff> Puffs, const FVector& From, const FVector& To)
	{
		const double Length = FVector::Dist(From, To);
		double Depth = 0.0;

		for (const FPuff& Puff : Puffs)
		{
			const FVector Start = InPuff(Puff, From - Puff.Middle);
			const FVector Step = InPuff(Puff, To - From);
			const double Steps = FMath::Max(Step.Size(), UE_DOUBLE_SMALL_NUMBER);
			const double Nearest = -(Start | Step) / Steps;
			const double Off = FMath::Max(Start.SizeSquared() - FMath::Square(Nearest), 0.0);
			const double Crossed = ErrorFunction((Steps - Nearest) * UE_DOUBLE_INV_SQRT_2) - ErrorFunction(-Nearest * UE_DOUBLE_INV_SQRT_2);
			Depth += Puff.Extinction * Length / Steps * FMath::Sqrt(UE_DOUBLE_HALF_PI) * FMath::Exp(-0.5 * Off) * Crossed;
		}

		return Depth;
	}
}
