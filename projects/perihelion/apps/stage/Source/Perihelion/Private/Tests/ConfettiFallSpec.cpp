#include "Misc/AutomationTest.h"

#include "ConfettiCannons.h"
#include "ConfettiFall.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How a piece of confetti flies, falls and lies, by the text the graphics card runs for every piece, held to what the
 * research has of real ones (`projects/perihelion/docs/research/confetti.md`).
 */
BEGIN_DEFINE_SPEC(FConfettiFallSpec, "Perihelion.ConfettiFall", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many pieces a case follows, of the half million a shot throws: every one falls by its own number, so the first
 * few thousand stand for all.
 */
static constexpr int32 Followed = 2400;

/**
 * What a barrel throws of the show's shot.
 */
static double ShowLoad()
{
	return Perihelion::ConfettiFall::LoadOf(500000);
}

/**
 * The step a moment falls on.
 */
static int32 StepAt(const double Seconds)
{
	return FMath::RoundToInt32(Seconds / Perihelion::ConfettiFall::StepSeconds());
}

/**
 * A level floor.
 */
static double Floor(double /*X*/, double /*Z*/)
{
	return 0.0;
}

/**
 * Lets the followed pieces fall, asking after every step whether to go on.
 */
static void Follow(const double Load, const TFunctionRef<double(double, double)>& Ground, const TFunctionRef<bool(int32 Step, const TArray<Perihelion::ConfettiFall::FPiece>& Pieces)>& See)
{
	using namespace Perihelion;

	TArray<ConfettiFall::FPiece> Pieces;

	for (int32 Index = 0; Index < Followed; ++Index)
	{
		Pieces.Add(ConfettiFall::Loaded(Index));
	}

	for (int32 Step = 0; See(Step, Pieces); ++Step)
	{
		for (int32 Index = 0; Index < Followed; ++Index)
		{
			Pieces[Index] = ConfettiFall::Stepped(Index, Pieces[Index], Step, Load, Ground);
		}
	}
}

/**
 * How many pieces lie.
 */
static int32 Lying(const TArray<Perihelion::ConfettiFall::FPiece>& Pieces)
{
	int32 Count = 0;

	for (const Perihelion::ConfettiFall::FPiece& Piece : Pieces)
	{
		Count += Piece.Landed > 0 ? 1 : 0;
	}

	return Count;
}

/**
 * How far a slip bends from one end to the other, in degrees: along the flatter of its long sides, since a corner that
 * is up bends one and leaves the other as the slip itself is.
 */
static double BendOf(const int32 Index, const Perihelion::ConfettiFall::FPose& Pose)
{
	using namespace Perihelion;

	double Turned = 180.0;

	for (const double Across : {-0.4, 0.4})
	{
		const double Alike = ConfettiFall::FaceOf(Index, Pose, -0.45, Across) | ConfettiFall::FaceOf(Index, Pose, 0.45, Across);
		Turned = FMath::Min(Turned, FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Alike, -1.0, 1.0))));
	}

	return Turned;
}

/**
 * How far apart the two corners of an end stand at most, in metres: as far as the slip is wide where both lie in its
 * face, and further where one of them is up.
 */
static double WidestEndOf(const int32 Index, const Perihelion::ConfettiFall::FPose& Pose)
{
	using namespace Perihelion;

	double Widest = 0.0;

	for (const double Along : {-0.5, 0.5})
	{
		Widest = FMath::Max(Widest, FVector::Dist(ConfettiFall::PointOf(Index, Pose, Along, -0.5), ConfettiFall::PointOf(Index, Pose, Along, 0.5)));
	}

	return Widest;
}

END_DEFINE_SPEC(FConfettiFallSpec)

void FConfettiFallSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The shot"), [this]() {
		It(TEXT("is one slug that crosses four metres in under half a second and is spent within ten"), [this]() {
			TestTrue(FString::Printf(TEXT("Its first four metres, %.2f m after 0.4 s"), ConfettiFall::WayAt(0.4, ShowLoad())), ConfettiFall::WayAt(0.4, ShowLoad()) > 4.0);
			TestTrue(TEXT("It leaves at tens of metres a second"), ConfettiFall::WayAt(0.05, ShowLoad()) > 1.2);
			TestTrue(FString::Printf(TEXT("Two seconds on, %.1f m"), ConfettiFall::WayAt(2.0, ShowLoad())), ConfettiFall::WayAt(2.0, ShowLoad()) < 9.0);
			// The slug the research works through: 2 kg, 10 m after 1.7 s, 12 m after 3.3 s.
			TestEqual(TEXT("Two kilograms after 1.7 s, m"), ConfettiFall::WayAt(1.7, 2.0), 10.0, 0.7);
		});

		It(TEXT("throws no piece further than its slug goes, and lets them fall out of it as it is spent"), [this]() {
			double Furthest = 0.0;
			double Nearest = UE_DOUBLE_BIG_NUMBER;

			Follow(ShowLoad(), &Floor, [&](const int32 Step, const TArray<ConfettiFall::FPiece>& Pieces) {
				if (Step < StepAt(2.0))
				{
					return true;
				}

				for (int32 Index = 0; Index < Followed; ++Index)
				{
					const double Way = FVector::Dist(Pieces[Index].Place, ConfettiCannons::Barrels()[Index % ConfettiCannons::Barrels().Num()].Muzzle);
					Furthest = FMath::Max(Furthest, Way);
					Nearest = FMath::Min(Nearest, Way);
				}

				return false;
			});

			TestTrue(FString::Printf(TEXT("The furthest piece after two seconds, %.1f m"), Furthest), Furthest < 13.0 && Furthest > 6.0);
			TestTrue(FString::Printf(TEXT("The nearest, %.1f m"), Nearest), Nearest > 1.5);
		});

		It(TEXT("comes apart stack by stack: the cloud is thick here and thin there, and evens out as it falls"), [this]() {
			/**
			 * How much thicker the cloud of one barrel is about its own pieces than it would be were it even over three
			 * metres: the pairs that share a cube of a metre over those that share one of three, for the room in it.
			 */
			const auto ThicknessAt = [](const double Seconds) {
				constexpr int32 Thrown = 3000;
				TMap<FIntVector, int32> Narrow;
				TMap<FIntVector, int32> Wide;

				for (int32 Number = 0; Number < Thrown; ++Number)
				{
					const int32 Index = Number * ConfettiCannons::Barrels().Num();
					ConfettiFall::FPiece Piece = ConfettiFall::Loaded(Index);

					for (int32 Step = 0; Step < StepAt(Seconds); ++Step)
					{
						Piece = ConfettiFall::Stepped(Index, Piece, Step, ShowLoad(), &Floor);
					}

					++Narrow.FindOrAdd(FIntVector(FMath::FloorToInt32(Piece.Place.X), FMath::FloorToInt32(Piece.Place.Y), FMath::FloorToInt32(Piece.Place.Z)));
					++Wide.FindOrAdd(FIntVector(FMath::FloorToInt32(Piece.Place.X / 3.0), FMath::FloorToInt32(Piece.Place.Y / 3.0), FMath::FloorToInt32(Piece.Place.Z / 3.0)));
				}

				/**
				 * The pairs that share a cube.
				 */
				const auto Pairs = [](const TMap<FIntVector, int32>& Cubes) {
					double Sum = 0.0;

					for (const TPair<FIntVector, int32>& Cube : Cubes)
					{
						Sum += static_cast<double>(Cube.Value) * (Cube.Value - 1);
					}

					return Sum;
				};

				return 27.0 * Pairs(Narrow) / FMath::Max(Pairs(Wide), 1.0);
			};

			const double Early = ThicknessAt(4.0);
			const double Late = ThicknessAt(30.0);
			TestTrue(FString::Printf(TEXT("Four seconds on, %.1f times an even cloud's"), Early), Early > 3.0);
			TestTrue(FString::Printf(TEXT("Thirty seconds on, %.1f times"), Late), Late < 0.6 * Early);
		});
	});

	Describe(TEXT("The fall"), [this]() {
		It(TEXT("takes a minute for half of the pieces from the roof, and leaves a few up for longer than the show runs on"), [this]() {
			double HalfDown = 0.0;
			int32 AfterHundred = 0;

			Follow(ShowLoad(), &Floor, [&](const int32 Step, const TArray<ConfettiFall::FPiece>& Pieces) {
				const double Seconds = Step * ConfettiFall::StepSeconds();
				HalfDown = HalfDown == 0.0 && Lying(Pieces) >= Followed / 2 ? Seconds : HalfDown;
				AfterHundred = Lying(Pieces);
				return Seconds < 100.0;
			});

			TestTrue(FString::Printf(TEXT("Half are down after %.0f s"), HalfDown), HalfDown > 40.0 && HalfDown < 75.0);
			TestTrue(FString::Printf(TEXT("After a hundred seconds %d of %d lie"), AfterHundred, Followed), AfterHundred > 0.75 * Followed && AfterHundred < Followed);
		});

		It(TEXT("keeps every piece that was thrown: what lies is what was thrown less what is in the air, and nothing that lies moves"), [this]() {
			TArray<ConfettiFall::FPiece> Before;
			int32 LayBefore = 0;
			int32 Moved = 0;
			int32 Lost = 0;
			int32 InTheAir = 0;

			Follow(ShowLoad(), &Floor, [&](const int32 Step, const TArray<ConfettiFall::FPiece>& Pieces) {
				InTheAir = 0;

				for (int32 Index = 0; Index < Followed; ++Index)
				{
					const ConfettiFall::FPiece& Piece = Pieces[Index];
					InTheAir += Piece.Landed == 0 ? 1 : 0;
					Lost += Piece.Place.ContainsNaN() || (Piece.Landed > 0) != (Piece.Place.Y <= 0.0) ? 1 : 0;
					Moved += Before.IsValidIndex(Index) && Before[Index].Landed > 0 && Before[Index].Place != Piece.Place ? 1 : 0;
				}

				TestTrue(TEXT("no fewer lie than a step before"), Lying(Pieces) >= LayBefore);
				LayBefore = Lying(Pieces);
				Before = Pieces;
				return Step < StepAt(120.0);
			});

			TestEqual(TEXT("On the ground, as many as were thrown less those in the air"), LayBefore, Followed - InTheAir);
			TestTrue(TEXT("Most lie by then"), LayBefore > 0.85 * Followed);
			TestEqual(TEXT("Pieces that lie and moved"), Moved, 0);
			TestEqual(TEXT("Pieces that lie above the floor or fly under it"), Lost, 0);
		});

		It(TEXT("scatters them as far down the hall as they glide, with no two of one heading or one speed"), [this]() {
			FVector2D Mean = FVector2D::ZeroVector;
			double Spread = 0.0;

			Follow(ShowLoad(), &Floor, [&](const int32 Step, const TArray<ConfettiFall::FPiece>& Pieces) {
				if (Step < StepAt(110.0))
				{
					return true;
				}

				for (const ConfettiFall::FPiece& Piece : Pieces)
				{
					Mean += FVector2D(Piece.Place.X, Piece.Place.Z) / Followed;
				}

				for (const ConfettiFall::FPiece& Piece : Pieces)
				{
					Spread += FVector2D::DistSquared(FVector2D(Piece.Place.X, Piece.Place.Z), Mean) / Followed;
				}

				return false;
			});

			TestTrue(FString::Printf(TEXT("Their middle, (%.1f, %.1f)"), Mean.X, Mean.Y), FMath::Abs(Mean.X) < 6.0 && Mean.Y > 10.0 && Mean.Y < 34.0);
			TestTrue(FString::Printf(TEXT("How far they lie from it, %.1f m"), FMath::Sqrt(Spread)), FMath::Sqrt(Spread) > 14.0 && FMath::Sqrt(Spread) < 32.0);
		});

		It(TEXT("spins each piece about its long side, which lies level, some five times a second, and sways none"), [this]() {
			const double Load = ShowLoad();
			double Tilted = 0.0;
			double Turns = 0.0;
			int32 Seen = 0;

			for (int32 Index = 0; Index < 400; ++Index)
			{
				const ConfettiFall::FPiece Piece = {.Place = FVector(0.0, 12.0, 0.0)};
				constexpr double Moment = 0.02;
				ConfettiFall::FPose Before = ConfettiFall::PoseOf(Index, Piece, Load, 20.0);

				for (int32 Look = 1; Look <= 50; ++Look)
				{
					const ConfettiFall::FPose Pose = ConfettiFall::PoseOf(Index, Piece, Load, 20.0 + Look * Moment);
					Tilted = FMath::Max(Tilted, FMath::Abs(Pose.Lengthwise.Y));
					Turns += FMath::Acos(FMath::Clamp(Pose.Face | Before.Face, -1.0, 1.0)) / UE_DOUBLE_TWO_PI;
					Before = Pose;
				}

				++Seen;
			}

			TestTrue(FString::Printf(TEXT("The furthest a long side leans off level, %.2f"), Tilted), Tilted < 0.32);
			TestEqual(TEXT("Turns a second"), Turns / Seen, 5.4, 0.5);
		});
	});

	It(TEXT("rides air that moves as fast as it does, up in one place and down in another"), [this]() {
		double Squared = 0.0;
		double Fastest = 0.0;
		int32 Rising = 0;
		int32 Points = 0;

		for (double X = -30.0; X <= 30.0; X += 3.0)
		{
			for (double Z = 0.0; Z <= 60.0; Z += 3.0)
			{
				const FVector Air = ConfettiFall::AirAt(FVector(X, 12.0, Z), 25.0);
				Squared += Air.SizeSquared();
				Fastest = FMath::Max(Fastest, Air.Size());
				Rising += Air.Y > 0.35 ? 1 : 0;
				++Points;
			}
		}

		const double Mean = FMath::Sqrt(Squared / Points);
		TestTrue(FString::Printf(TEXT("How fast it moves, %.2f m/s"), Mean), Mean > 0.25 && Mean < 0.6);
		TestTrue(FString::Printf(TEXT("At most %.2f m/s"), Fastest), Fastest < 1.4);
		TestTrue(TEXT("In places it holds tissue up"), Rising > Points / 50 && Rising < Points / 3);
	});

	Describe(TEXT("A piece"), [this]() {
		It(TEXT("is no flat card: film keeps the curl of its roll, tissue bows a little and has here and there a corner up"), [this]() {
			const FVector High(0.0, 12.0, 0.0);
			int32 Film = 0;
			int32 Curled = 0;
			int32 Bowed = 0;
			int32 Cornered = 0;

			for (int32 Index = 0; Index < Followed; ++Index)
			{
				const ConfettiFall::FPose Pose = ConfettiFall::PoseOf(Index, {.Place = High}, ShowLoad(), 20.0);
				const double Turned = BendOf(Index, Pose);
				Film += Turned > 43.0 ? 1 : 0;
				Curled += Turned > 70.0 ? 1 : 0;
				Bowed += Turned > 14.0 ? 1 : 0;
				Cornered += WidestEndOf(Index, Pose) > 0.0175 ? 1 : 0;
			}

			TestTrue(FString::Printf(TEXT("%d of %d curl by near half a right angle and more, about as many as are film"), Film, Followed), Film > 0.2 * Followed && Film < 0.3 * Followed);
			TestTrue(FString::Printf(TEXT("%d by more than 70 degrees"), Curled), Curled > 0.08 * Followed);
			TestTrue(FString::Printf(TEXT("%d bend so far that an eye beside them sees it"), Bowed), Bowed > 0.95 * Followed);
			TestTrue(FString::Printf(TEXT("%d have a corner up"), Cornered), Cornered > 0.1 * Followed && Cornered < 0.5 * Followed);
		});

		It(TEXT("bends without stretching: along its middle it is as long as it was cut"), [this]() {
			const ConfettiFall::FPose Pose = {};

			for (int32 Index = 0; Index < 200; ++Index)
			{
				double Long = 0.0;

				for (int32 Part = 0; Part < 20; ++Part)
				{
					Long += FVector::Dist(ConfettiFall::PointOf(Index, Pose, 0.05 * Part - 0.5, 0.0), ConfettiFall::PointOf(Index, Pose, 0.05 * Part - 0.45, 0.0));
				}

				TestTrue(FString::Printf(TEXT("Piece %d, %.1f mm"), Index, 1000.0 * Long), Long > 0.0545 && Long < 0.0565);
			}
		});
	});

	Describe(TEXT("The ground"), [this]() {
		It(TEXT("takes a piece on a riser's top as on the floor beside it, and never inside the riser"), [this]() {
			/**
			 * A riser a metre high across half the hall.
			 */
			const auto Riser = [](const double X, double /*Z*/) {
				return X > 0.0 ? 1.0 : 0.0;
			};
			int32 OnTop = 0;
			int32 Beside = 0;
			int32 Inside = 0;
			int32 Leapt = 0;
			TArray<ConfettiFall::FPiece> Before;

			Follow(ShowLoad(), Riser, [&](const int32 Step, const TArray<ConfettiFall::FPiece>& Pieces) {
				for (int32 Index = 0; Index < Followed; ++Index)
				{
					const FVector& Place = Pieces[Index].Place;
					Inside += Place.X > 0.0 && Place.Y < 1.0 - 1e-3 ? 1 : 0;
					// The air lifts a piece by a hand's breadth in a step at most.
					Leapt += Before.IsValidIndex(Index) && Place.Y < 1.5 && Place.Y > Before[Index].Place.Y + 0.2 ? 1 : 0;
				}

				Before = Pieces;

				if (Step < StepAt(110.0))
				{
					return true;
				}

				for (const ConfettiFall::FPiece& Piece : Pieces)
				{
					OnTop += Piece.Landed > 0 && FMath::IsNearlyEqual(Piece.Place.Y, 1.0, 1e-3) ? 1 : 0;
					Beside += Piece.Landed > 0 && FMath::IsNearlyEqual(Piece.Place.Y, 0.0, 1e-3) ? 1 : 0;
				}

				return false;
			});

			TestTrue(FString::Printf(TEXT("%d on the riser, %d beside it"), OnTop, Beside), OnTop > Followed / 4 && Beside > Followed / 4);
			TestEqual(TEXT("Places inside the riser"), Inside, 0);
			TestEqual(TEXT("Pieces beside it that leapt onto its top"), Leapt, 0);
		});

		It(TEXT("lets no piece into a person: one that comes down on a head goes off over the shoulder and past the hips"), [this]() {
			const FVector Foot(3.0, 0.0, 20.0);
			constexpr double Height = 1.75;
			const FVector Sinking(0.0, -0.035, 0.0);
			int32 Hanging = 0;

			for (int32 Start = 0; Start < 24; ++Start)
			{
				const double Turn = UE_DOUBLE_TWO_PI * Start / 24.0;
				FVector Place = Foot + FVector(0.01 * Start * FMath::Cos(Turn), 1.9, 0.006 * Start * FMath::Sin(Turn));
				int32 Steps = 0;

				for (; Place.Y > 0.7 && Steps < 200; ++Steps)
				{
					Place = ConfettiFall::BesidePerson(Place, Place + Sinking, Foot, Height);
				}

				const double Off = FVector2D(Place.X - Foot.X, Place.Z - Foot.Z).Size();
				Hanging += Steps >= 120 ? 1 : 0;
				TestTrue(FString::Printf(TEXT("Beside the hips after %d steps, %.2f m off"), Steps, Off), Off > 0.1);
			}

			TestEqual(TEXT("Pieces still up there after twelve seconds"), Hanging, 0);
			const FVector Past = Foot + FVector(0.6, 1.5, 0.0);
			TestTrue(TEXT("One beside them falls as it would"), ConfettiFall::BesidePerson(Past, Past + Sinking, Foot, Height).Equals(Past + Sinking));
		});

		It(TEXT("has each piece lie flat within a few millimetres, either face up and at any heading, one in ten leaning"), [this]() {
			int32 Leaning = 0;
			int32 Lifted = 0;
			FVector2D Headings = FVector2D::ZeroVector;

			for (int32 Index = 0; Index < Followed; ++Index)
			{
				const ConfettiFall::FPose Pose = ConfettiFall::PoseOf(Index, {.Place = FVector(0.0, 1.0, 0.0), .Landed = 600}, ShowLoad(), 90.0);
				const double Lean = FMath::RadiansToDegrees(FMath::Acos(FMath::Min(FMath::Abs(Pose.Face.Y), 1.0)));
				Leaning += Lean > 6.0 ? 1 : 0;
				double Lowest = UE_DOUBLE_BIG_NUMBER;

				for (const double Along : {-0.5, -0.25, 0.0, 0.25, 0.5})
				{
					for (const double Across : {-0.5, 0.0, 0.5})
					{
						Lowest = FMath::Min(Lowest, ConfettiFall::PointOf(Index, Pose, Along, Across).Y);
					}
				}

				Lifted += Lowest < 1.0 || (Lean < 6.0 && Lowest > 1.006) ? 1 : 0;
				Headings += FVector2D(Pose.Lengthwise.X, Pose.Lengthwise.Z) / Followed;
			}

			TestTrue(FString::Printf(TEXT("%d of %d lean"), Leaning, Followed), Leaning > 0.07 * Followed && Leaning < 0.13 * Followed);
			TestEqual(TEXT("Pieces in the ground or over it"), Lifted, 0);
			TestTrue(TEXT("They point every way"), Headings.Size() < 0.05);
		});

		It(TEXT("says of a piece that it lies once it has settled, so nothing shines up through it from beneath"), [this]() {
			const ConfettiFall::FPiece Landed = {.Place = FVector(0.0, 1.0, 0.0), .Landed = 600};
			const double Down = Landed.Landed * ConfettiFall::StepSeconds();
			TestEqual(TEXT("In the air"), ConfettiFall::PoseOf(0, {.Place = FVector(0.0, 12.0, 0.0)}, ShowLoad(), Down).Rests, 0.0);
			TestEqual(TEXT("As it touches"), ConfettiFall::PoseOf(0, Landed, ShowLoad(), Down).Rests, 0.0, 1e-3);
			TestEqual(TEXT("A second later"), ConfettiFall::PoseOf(0, Landed, ShowLoad(), Down + 1.0).Rests, 1.0);
		});
	});
}

#endif
