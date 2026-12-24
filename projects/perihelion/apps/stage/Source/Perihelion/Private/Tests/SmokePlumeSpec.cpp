#include "Misc/AutomationTest.h"

#include "PropsLayout.h"
#include "Score.h"
#include "ShowFrame.h"
#include "SmokePlume.h"
#include "StageHaze.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A smoke machine's smoke against what the research has of a warm jet of fog droplets
 * (`projects/perihelion/docs/research/smoke-machines.md`). Lengths are metres, times seconds.
 */
BEGIN_DEFINE_SPEC(FSmokePlumeSpec, "Perihelion.SmokePlume", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How much light a gram of the droplets stops, square metres.
 */
static constexpr double SquareMetresPerGram = 4.9;

/**
 * A machine of a class whose outlet is at the plan's origin, its front toward the audience.
 */
static Perihelion::SmokeMachines::FMachine MachineOf(const Perihelion::SmokeMachines::EKind Kind)
{
	Perihelion::SmokeMachines::FMachine Machine = {.Kind = Kind};
	Machine.Foot = -Machine.Outlet();
	return Machine;
}

/**
 * A burst that began some seconds ago and lasts a while.
 */
static Perihelion::FDeviceShot BurstOf(const double Ago, const double Lasts)
{
	return Perihelion::FDeviceShot{.bHasFired = true, .SinceFiredSeconds = Ago, .DurationSeconds = Lasts};
}

/**
 * The smoke of the vertical fogger's burst.
 */
static TArray<Perihelion::SmokePlume::FPuff> ColumnOf(const double Ago, const double Lasts)
{
	return Perihelion::SmokePlume::PuffsOf(MachineOf(Perihelion::SmokeMachines::EKind::VerticalFogger), 0, BurstOf(Ago, Lasts));
}

/**
 * The station of a class's path nearest a distance from the outlet.
 */
static Perihelion::SmokePlume::FStation StationAt(const Perihelion::SmokeMachines::EKind Kind, const double Metres)
{
	Perihelion::SmokePlume::FStation Nearest;

	for (const Perihelion::SmokePlume::FStation& Station : Perihelion::SmokePlume::PathOf(Kind))
	{
		Nearest = FMath::Abs(Station.Metres - Metres) < FMath::Abs(Nearest.Metres - Metres) ? Station : Nearest;
	}

	return Nearest;
}

/**
 * The densest of a level slice through a column at a height, and how far from it the smoke has thinned to e⁻² of that.
 */
static TPair<double, double> SliceAt(const TConstArrayView<Perihelion::SmokePlume::FPuff> Puffs, const double Height)
{
	FVector Middle(0.0, Height, 0.0);
	double Densest = 0.0;

	for (int32 Across = -20; Across <= 20; ++Across)
	{
		for (int32 Along = -20; Along <= 20; ++Along)
		{
			const FVector Point = FVector(Across, 0.0, Along) * 0.005 * FMath::Max(Height, 1.0) * 2.0 + FVector(0.0, Height, 0.0);

			if (const double Extinction = Perihelion::SmokePlume::ExtinctionAt(Puffs, Point); Extinction > Densest)
			{
				Densest = Extinction;
				Middle = Point;
			}
		}
	}

	double Radius = 0.0;

	while (Radius < 10.0 && Perihelion::SmokePlume::ExtinctionAt(Puffs, Middle + FVector(Radius, 0.0, 0.0)) > Densest * FMath::Exp(-2.0))
	{
		Radius += 0.01;
	}

	return {Densest, Radius};
}

/**
 * How far a class's young jet, from half a metre to three, departs from a straight-sided cone: the root mean square of
 * how far its edge lies from the straight line nearest it, as a share of the jet's own width there, over its upper side
 * or its lower one.
 */
static double UnevennessOf(const Perihelion::SmokeMachines::EKind Kind, const double Side)
{
	using namespace Perihelion;
	const SmokeMachines::FMachine Machine = MachineOf(Kind);
	const TArray<SmokePlume::FPuff> Puffs = SmokePlume::PuffsOf(Machine, 0, BurstOf(3.0, 8.0));
	TArray<FVector2D> Edge;

	for (int32 Place = 0; Place <= 50; ++Place)
	{
		const double Metres = 0.5 + 0.05 * Place;
		const SmokePlume::FStation Station = StationAt(Kind, Metres);
		const FVector Middle = Station.Ahead * Machine.Ahead() + Station.Up * FVector::YAxisVector;
		const FVector Out = Side * (FMath::Sqrt(1.0 - FMath::Square(Station.Rise)) * FVector::YAxisVector - Station.Rise * Machine.Ahead());
		double Densest = 0.0;

		for (int32 Aside = -40; Aside <= 40; ++Aside)
		{
			Densest = FMath::Max(Densest, SmokePlume::ExtinctionAt(Puffs, Middle + 0.05 * Aside * Station.Radius * Out));
		}

		double Reach = 4.0 * Station.Radius;

		while (Reach > -Station.Radius && SmokePlume::ExtinctionAt(Puffs, Middle + Reach * Out) < Densest * FMath::Exp(-2.0))
		{
			Reach -= 0.01 * Station.Radius;
		}

		Edge.Add(FVector2D(Metres, Reach));
	}

	FVector2D Mean = FVector2D::ZeroVector;

	for (const FVector2D& Point : Edge)
	{
		Mean += Point / Edge.Num();
	}

	double Along = 0.0;
	double Both = 0.0;

	for (const FVector2D& Point : Edge)
	{
		Along += FMath::Square(Point.X - Mean.X);
		Both += (Point.X - Mean.X) * (Point.Y - Mean.Y);
	}

	double Squares = 0.0;

	for (const FVector2D& Point : Edge)
	{
		const double Straight = Mean.Y + Both / Along * (Point.X - Mean.X);
		Squares += FMath::Square((Point.Y - Straight) / Straight) / Edge.Num();
	}

	return FMath::Sqrt(Squares);
}

/**
 * How far from a class's path the outline an eye beside it sees lies, over it or under it: where a look across the jet
 * loses two thirds of its light. Each place is as far along as the jet has gone in its own widths, between two
 * distances from its nozzle, and the outline is in half widths, so a cone's is a straight line.
 */
static TArray<FVector2D> OutlineOf(const Perihelion::SmokeMachines::EKind Kind, const double Side, const double Ago, const double From, const double To)
{
	using namespace Perihelion;
	const SmokeMachines::FMachine Machine = MachineOf(Kind);
	const TArray<SmokePlume::FPuff> Puffs = SmokePlume::PuffsOf(Machine, 0, BurstOf(Ago, 8.0));
	const FVector Look(Machine.Ahead().Z, 0.0, -Machine.Ahead().X);
	TArray<FVector2D> Outline;
	double Widths = 0.0;

	for (double Metres = From; Metres < To;)
	{
		const SmokePlume::FStation Station = StationAt(Kind, Metres);
		const double Half = 1.45 * Station.Radius;
		const FVector Middle = Station.Ahead * Machine.Ahead() + Station.Up * FVector::YAxisVector;
		const FVector Out = Side * (FMath::Sqrt(1.0 - FMath::Square(Station.Rise)) * FVector::YAxisVector - Station.Rise * Machine.Ahead());
		double Reach = 4.0 * Half;

		while (Reach > -Half && SmokePlume::DepthBetween(Puffs, Middle + Reach * Out - 6.0 * Half * Look, Middle + Reach * Out + 6.0 * Half * Look) < 1.0)
		{
			Reach -= 0.02 * Half;
		}

		Outline.Add(FVector2D(Widths, Reach / Half));
		Widths += 0.125;
		Metres += 0.25 * Half;
	}

	return Outline;
}

/**
 * The longest stretch of an outline, in the jet's own widths, that runs as straight as a ruler: whose places all lie
 * within a twelfth of a half width of the line between its ends.
 */
static double StraightestOf(const TArray<FVector2D>& Outline)
{
	double Longest = 0.0;

	for (int32 First = 0; First < Outline.Num(); ++First)
	{
		for (int32 Last = First + 1; Last < Outline.Num(); ++Last)
		{
			bool bIsStraight = true;

			for (int32 Between = First + 1; Between < Last && bIsStraight; ++Between)
			{
				const double Share = (Outline[Between].X - Outline[First].X) / (Outline[Last].X - Outline[First].X);
				bIsStraight = FMath::Abs(Outline[Between].Y - FMath::Lerp(Outline[First].Y, Outline[Last].Y, Share)) < 1.0 / 12.0;
			}

			Longest = bIsStraight ? FMath::Max(Longest, Outline[Last].X - Outline[First].X) : Longest;
		}
	}

	return Longest;
}

/**
 * How far an outline swings in and out of the line that fits it best, the root of the mean square, in half widths.
 */
static double SwingOf(const TArray<FVector2D>& Outline)
{
	FVector2D Mean = FVector2D::ZeroVector;

	for (const FVector2D& Place : Outline)
	{
		Mean += Place / Outline.Num();
	}

	double Leaning = 0.0;
	double Spread = 0.0;

	for (const FVector2D& Place : Outline)
	{
		Leaning += (Place.X - Mean.X) * (Place.Y - Mean.Y);
		Spread += FMath::Square(Place.X - Mean.X);
	}

	double Squares = 0.0;

	for (const FVector2D& Place : Outline)
	{
		Squares += FMath::Square(Place.Y - Mean.Y - Leaning / Spread * (Place.X - Mean.X));
	}

	return FMath::Sqrt(Squares / Outline.Num());
}

/**
 * The extinction of the densest puff.
 */
static double DensestOf(const TConstArrayView<Perihelion::SmokePlume::FPuff> Puffs)
{
	double Densest = 0.0;

	for (const Perihelion::SmokePlume::FPuff& Puff : Puffs)
	{
		Densest = FMath::Max(Densest, Perihelion::SmokePlume::ExtinctionAt(Puffs, Puff.Middle));
	}

	return Densest;
}

/**
 * The area the droplets in the air block in all, square metres.
 */
static double BlockedBy(const TConstArrayView<Perihelion::SmokePlume::FPuff> Puffs)
{
	double Sum = 0.0;

	for (const Perihelion::SmokePlume::FPuff& Puff : Puffs)
	{
		Sum += Perihelion::SmokePlume::BlockedSquareMetres(Puff);
	}

	return Sum;
}

END_DEFINE_SPEC(FSmokePlumeSpec)

void FSmokePlumeSpec::Define()
{
	using namespace Perihelion;
	using SmokeMachines::EKind;

	Describe(TEXT("A column"), [this]() {
		It(TEXT("holds 32, 11, 6.5 and 3.2 a metre of extinction on the mean at 1, 3, 5 and 10 m, and up to twice that in its middle"), [this]() {
			const TArray<SmokePlume::FPuff> Puffs = ColumnOf(14.0, 15.0);
			const double Fluid = SmokeMachines::PersonalityOf(EKind::VerticalFogger).FluidGramsPerSecond * SquareMetresPerGram;

			for (const auto& [Metres, Expected] : {TPair<double, double>(1.0, 32.0), TPair<double, double>(3.0, 11.0), TPair<double, double>(5.0, 6.5), TPair<double, double>(10.0, 3.2)})
			{
				const SmokePlume::FStation Station = StationAt(EKind::VerticalFogger, Metres);
				TestEqual(FString::Printf(TEXT("Over its width at %.0f m"), Metres), Fluid / FMath::Max(Station.VolumeFlux, 1e-6), Expected, 0.15 * Expected);

				// The last metres of a column hold what has dried on the way up as well.
				const double Dried = FMath::Exp(-Station.AgeSeconds / SmokeMachines::PersonalityOf(EKind::VerticalFogger).DryingSeconds);
				const double Densest = SliceAt(Puffs, Metres).Key;
				TestTrue(FString::Printf(TEXT("In its middle at %.0f m, %.1f a metre"), Metres, Densest), Densest > 0.8 * Expected * Dried && Densest < 2.2 * Expected);
			}
		});

		It(TEXT("widens by a fifth of the way each side, as a round jet does"), [this]() {
			const TArray<SmokePlume::FPuff> Puffs = ColumnOf(14.0, 15.0);

			for (const double Metres : {2.0, 4.0, 6.0})
			{
				TestEqual(FString::Printf(TEXT("Its radius %.0f m up"), Metres), SliceAt(Puffs, Metres).Value, Metres / 5.0, 0.25 * Metres / 5.0);
			}
		});

		It(TEXT("writhes: its own eddies throw it to and fro and swell and pinch it every width or two, so no side of it is straight"), [this]() {
			TArray<SmokePlume::FPuff> Puffs = ColumnOf(14.0, 15.0).FilterByPredicate([](const SmokePlume::FPuff& Puff) {
				return Puff.Middle.Y > 0.5 && Puff.Middle.Y < 6.0;
			});
			Puffs.Sort([](const SmokePlume::FPuff& First, const SmokePlume::FPuff& Second) {
				return First.Middle.Y < Second.Middle.Y;
			});
			double Furthest = 0.0;
			double Widest = 0.0;
			double Narrowest = UE_DOUBLE_BIG_NUMBER;
			int32 Turns = 0;
			double Side = 0.0;

			for (const SmokePlume::FPuff& Puff : Puffs)
			{
				const double Off = Puff.Middle.X / Puff.Across;
				const double Wide = Puff.Across / Puff.Middle.Y;
				Furthest = FMath::Max(Furthest, FMath::Abs(Off));
				Widest = FMath::Max(Widest, Wide);
				Narrowest = FMath::Min(Narrowest, Wide);

				if (FMath::Abs(Off) > 0.15 && Off * Side <= 0.0)
				{
					++Turns;
					Side = Off;
				}
			}

			TestTrue(FString::Printf(TEXT("From half a metre up to six it swings over %d times"), Turns), Turns >= 5);
			TestTrue(FString::Printf(TEXT("by %.2f of its deviation"), Furthest), Furthest > 0.25 && Furthest < 1.6);
			TestTrue(FString::Printf(TEXT("and is %.2f times as wide in one place as in another"), Widest / Narrowest), Widest > 1.3 * Narrowest);
		});

		It(TEXT("rises at a pace an eye follows and ends where the makers have it, 5 to 12 m up"), [this]() {
			const SmokePlume::FStation AtThree = StationAt(EKind::VerticalFogger, 3.0);
			TestTrue(FString::Printf(TEXT("Three metres after %.2f s, ten times a CO2 jet's"), AtThree.AgeSeconds), AtThree.AgeSeconds > 0.7 && AtThree.AgeSeconds < 1.6);

			const TConstArrayView<SmokePlume::FStation> Path = SmokePlume::PathOf(EKind::VerticalFogger);

			if (TestTrue(TEXT("It has a path"), !Path.IsEmpty()))
			{
				TestTrue(FString::Printf(TEXT("Its top, %.1f m up"), Path.Last().Up), Path.Last().Up > 9.0 && Path.Last().Up < 12.0);
			}
		});

		It(TEXT("holds all the droplets the machine has made, less what has dried"), [this]() {
			const SmokeMachines::FPersonality& Fogger = SmokeMachines::PersonalityOf(EKind::VerticalFogger);
			const double Made = 4.0 * Fogger.FluidGramsPerSecond * SquareMetresPerGram;
			const double Dried = Fogger.DryingSeconds / 4.0 * (1.0 - FMath::Exp(-4.0 / Fogger.DryingSeconds));
			TestEqual(TEXT("Four seconds into a burst, m²"), BlockedBy(ColumnOf(4.0, 8.0)), Made * Dried, 0.04 * Made);
		});

		It(TEXT("thins from the machine up once the pump stops, and does not fade as one"), [this]() {
			const TArray<SmokePlume::FPuff> Before = ColumnOf(10.0, 10.0);
			const TArray<SmokePlume::FPuff> After = ColumnOf(11.0, 10.0);
			const double Low = SliceAt(After, 0.5).Key / FMath::Max(SliceAt(Before, 0.5).Key, 1e-6);
			const double High = SliceAt(After, 7.0).Key / FMath::Max(SliceAt(Before, 7.0).Key, 1e-6);
			TestTrue(TEXT("There was a column"), SliceAt(Before, 7.0).Key > 1.0);
			TestTrue(FString::Printf(TEXT("A second on, half a metre up holds %.0f %% of its smoke"), 100.0 * Low), Low < 0.25);
			TestTrue(FString::Printf(TEXT("and seven metres up %.0f %%"), 100.0 * High), High > 0.7);
		});

		It(TEXT("outlives its cue: a cloud ten times the haze ten seconds on, haze itself within a minute"), [this]() {
			const double TenOn = DensestOf(ColumnOf(18.0, 8.0));
			const double ThirtyOn = DensestOf(ColumnOf(38.0, 8.0));
			TestTrue(FString::Printf(TEXT("Ten seconds after the pump stopped, %.3f a metre"), TenOn), TenOn > 0.1);
			TestTrue(FString::Printf(TEXT("Thirty seconds after, %.4f a metre"), ThirtyOn), ThirtyOn > 0.001 && ThirtyOn < 0.05);
			TestTrue(TEXT("and none once it has hung its time"), ColumnOf(8.0 + SmokePlume::HangingSeconds, 8.0).IsEmpty());
			TestTrue(TEXT("nor before the pump has run"), SmokePlume::PuffsOf(MachineOf(EKind::VerticalFogger), 0, FDeviceShot()).IsEmpty());
		});

		It(TEXT("drifts off toward the audience as the hall's air does, and tears as it goes"), [this]() {
			/**
			 * Where the smoke is on the mean.
			 */
			const auto MeanOf = [](const TConstArrayView<SmokePlume::FPuff> Puffs) {
				FVector Sum = FVector::ZeroVector;
				double Weight = 0.0;

				for (const SmokePlume::FPuff& Puff : Puffs)
				{
					const double Blocked = SmokePlume::BlockedSquareMetres(Puff);
					Sum += Blocked * Puff.Middle;
					Weight += Blocked;
				}

				return Weight > 0.0 ? Sum / Weight : FVector::ZeroVector;
			};
			const double Drifted = MeanOf(ColumnOf(28.0, 8.0)).Z - MeanOf(ColumnOf(18.0, 8.0)).Z;
			TestTrue(FString::Printf(TEXT("In ten seconds, %.1f m"), Drifted), Drifted > 1.5 && Drifted < 5.0);

			for (const SmokePlume::FPuff& Puff : ColumnOf(30.0, 8.0))
			{
				TestTrue(TEXT("An old puff is torn"), Puff.Torn > 0.6);
			}
		});
	});

	Describe(TEXT("A young jet"), [this]() {
		It(TEXT("shows no ruled edge from fifteen centimetres off its nozzle on: nowhere does its outline run straight for longer than it is wide and a half"), [this]() {
			for (const auto& [Kind, Name] : {TPair<EKind, const TCHAR*>(EKind::FogMachine, TEXT("The wing's machine")), TPair<EKind, const TCHAR*>(EKind::VerticalFogger, TEXT("The column"))})
			{
				for (const double Side : {1.0, -1.0})
				{
					for (const double Ago : {2.0, 2.7, 3.4, 4.1})
					{
						const double Straight = StraightestOf(OutlineOf(Kind, Side, Ago, 0.15, 3.0));
						TestTrue(FString::Printf(TEXT("%s, one side %.0f, %.1f s on: straight for %.2f widths"), Name, Side, Ago, Straight), Straight <= 1.5);
					}
				}
			}
		});
	});

	Describe(TEXT("A jet at its nozzle"), [this]() {
		It(TEXT("is torn within its first half metre: its outline there swings in and out by more than three twentieths of its half width"), [this]() {
			for (const auto& [Kind, Name] : {TPair<EKind, const TCHAR*>(EKind::FogMachine, TEXT("The wing's machine")), TPair<EKind, const TCHAR*>(EKind::VerticalFogger, TEXT("The column"))})
			{
				double Sum = 0.0;

				for (const double Side : {1.0, -1.0})
				{
					for (const double Ago : {2.0, 2.7, 3.4, 4.1})
					{
						Sum += SwingOf(OutlineOf(Kind, Side, Ago, 0.05, 0.5));
					}
				}

				TestTrue(FString::Printf(TEXT("%s swings by %.3f"), Name, Sum / 8.0), Sum / 8.0 > 0.155);
			}
		});
	});

	Describe(TEXT("A jet along the deck"), [this]() {
		It(TEXT("is never thrown through it: none of its first five metres' smoke lies under the boards"), [this]() {
			const SmokeMachines::FMachine Machine = MachineOf(EKind::FogMachine);
			double Deepest = 0.0;
			double Furthest = 0.0;

			for (const double Ago : {2.0, 2.7, 3.4, 4.1})
			{
				for (const SmokePlume::FPuff& Puff : SmokePlume::PuffsOf(Machine, 0, BurstOf(Ago, 8.0)))
				{
					// Where a look across the puff's underside is still held up.
					const double Under = Machine.Foot.Y - (Puff.Middle.Y - 2.0 * Puff.Across);

					if (Puff.Middle.Z < 5.0 && Under > Deepest)
					{
						Deepest = Under;
						Furthest = Puff.Middle.Z;
					}
				}
			}

			TestTrue(FString::Printf(TEXT("Its underside lies %.0f cm under the deck %.1f m on"), 100.0 * Deepest, Furthest), Deepest < 0.02);
		});
	});

	Describe(TEXT("The bed"), [this]() {
		It(TEXT("leaves the machine rolled up on every side: its edge swings in and out by a seventh of its width and more"), [this]() {
			for (const double Side : {1.0, -1.0})
			{
				const double Unevenness = UnevennessOf(EKind::FogMachine, Side);
				TestTrue(FString::Printf(TEXT("%s, %.0f %%"), Side > 0.0 ? TEXT("Over it") : TEXT("Under it"), 100.0 * Unevenness), Unevenness > 0.14 && Unevenness < 0.4);
			}
		});

		It(TEXT("runs across the stage before its warmth lifts it: the fan's twelve metres and more, the plain machine's eight"), [this]() {
			for (const auto& [Kind, Least] : {TPair<EKind, double>(EKind::FanGenerator, 12.0), TPair<EKind, double>(EKind::FogMachine, 8.0)})
			{
				const TConstArrayView<SmokePlume::FStation> Path = SmokePlume::PathOf(Kind);

				if (TestTrue(TEXT("It has a path"), !Path.IsEmpty()))
				{
					const SmokePlume::FStation Station = StationAt(Kind, Least);
					TestTrue(FString::Printf(TEXT("After %.0f m it is %.1f m ahead and %.1f m up"), Least, Station.Ahead, Station.Up), Station.Ahead > 0.9 * Least && Station.Up > 0.5 && Station.Up < 4.0);
				}
			}
		});
	});

	Describe(TEXT("The show's smoke"), [this]() {
		It(TEXT("thickens the stage's air for as long as it takes the hall to swallow it, and is gone before the show starts over"), [this]() {
			/**
			 * The middle of the air over the deck, where the bed has spread.
			 */
			const auto MeanOverDeck = [](const double Seconds) {
				const TArray<SmokePlume::FPuff> Smoke = SmokePlume::SmokeIn(Score::FrameAt(Seconds).Show.Effects.Devices);
				double Sum = 0.0;
				int32 Count = 0;

				for (double X = -30.0; X <= 30.0; X += 4.0)
				{
					for (double Y = 2.0; Y <= 10.0; Y += 2.0)
					{
						for (double Z = -8.0; Z <= 6.0; Z += 2.0)
						{
							Sum += SmokePlume::ExtinctionAt(Smoke, FVector(X, Y, Z));
							++Count;
						}
					}
				}

				return Sum / Count;
			};

			TestEqual(TEXT("Before the build, a metre"), MeanOverDeck(29.0), 0.0);
			TestTrue(FString::Printf(TEXT("Twenty seconds after the bed's burst, %.4f a metre, more than the haze at the floor"), MeanOverDeck(62.0)), MeanOverDeck(62.0) > StageHaze::HallExtinction);
			TestTrue(FString::Printf(TEXT("As the show starts over, %.5f a metre"), MeanOverDeck(89.9)), MeanOverDeck(89.9) < 0.05 * StageHaze::HallExtinction);
		});

		It(TEXT("never puts the performer in more of it than people may stand in, a fifth of the light lost in a metre"), [this]() {
			for (double Seconds = 30.0; Seconds < 90.0; Seconds += 1.0)
			{
				const double Extinction = SmokePlume::ExtinctionAt(SmokePlume::SmokeIn(Score::FrameAt(Seconds).Show.Effects.Devices), PropsLayout::PerformerHead());
				TestTrue(FString::Printf(TEXT("At %.0f s, %.3f a metre"), Seconds, Extinction), Extinction < 0.2);
			}
		});
	});
}

#endif
