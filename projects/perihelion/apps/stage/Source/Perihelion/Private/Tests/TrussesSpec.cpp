#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/ScoreSteps.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * What a variable-speed chain hoist of a touring show lifts a truss at: a CyberHoist II CH0500S by its product
	 * sheet (Ampco Flashlight), at most 0.467 m/s and 0.933 m/s².
	 */
	constexpr double HoistSpeed = 0.467;
	constexpr double HoistAcceleration = 0.933;

	/**
	 * Half the length of a rail and of a flown batten, metres: their hoists lift them at most this far out.
	 */
	constexpr double HalfLength = 4.5;

	/**
	 * The beats of the score's loop, and the step it is sampled at: a 44th of a second.
	 */
	constexpr double LoopBeats = 192.0;
	constexpr double StepSeconds = 1.0 / 44.0;
	constexpr int32 LoopSteps = 90 * 44;

	/**
	 * The fastest and the hardest a truss's two ends move over the loop, metres a second and a second squared, for its
	 * state by the beat.
	 */
	TPair<double, double> FastestEnd(const TFunctionRef<Perihelion::FTrussState(double)>& StateAt)
	{
		TPair<double, double> Fastest(0.0, 0.0);
		const auto EndAt = [&StateAt](const int32 Step, const double Side) {
			const Perihelion::FTrussState State = StateAt(FMath::Fmod(Step * StepSeconds * Perihelion::Score::Tempo / 60.0, LoopBeats));

			return State.Height + Side * HalfLength * FMath::Sin(FMath::DegreesToRadians(State.Tilt));
		};

		for (const double Side : {-1.0, 1.0})
		{
			double Before = EndAt(0, Side);
			double Now = EndAt(1, Side);

			for (int32 Step = 2; Step <= LoopSteps + 1; ++Step)
			{
				const double After = EndAt(Step, Side);
				Fastest.Key = FMath::Max(Fastest.Key, FMath::Abs(After - Now) / StepSeconds);
				Fastest.Value = FMath::Max(Fastest.Value, FMath::Abs(After - 2.0 * Now + Before) / FMath::Square(StepSeconds));
				Before = Now;
				Now = After;
			}
		}

		return Fastest;
	}
}

BEGIN_DEFINE_SPEC(FTrussesSpec, "Perihelion.Trusses", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Tests that a truss's ends stay within a hoist's speed and acceleration through the whole loop.
 */
void TestHoisted(const FString& What, const TPair<double, double>& Fastest)
{
	TestTrue(FString::Printf(TEXT("%s's ends move at %.3f m/s at most"), *What, Fastest.Key), Fastest.Key <= HoistSpeed);
	TestTrue(FString::Printf(TEXT("%s's ends start and stop at %.3f m/s² at most"), *What, Fastest.Value), Fastest.Value <= HoistAcceleration);
}

END_DEFINE_SPEC(FTrussesSpec)

void FTrussesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("flies every batten no faster than a chain hoist lifts, round the loop's end too"), [this]() {
		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			TestHoisted(FString::Printf(TEXT("Batten %d"), Batten.Index), FastestEnd([&Batten](const double Beat) {
				return Score::FlownAt(Beat, Batten);
			}));
		}
	});

	It(TEXT("raises, lowers and rocks every rail no faster than a chain hoist lifts, round the loop's end too"), [this]() {
		for (const FRail& Rail : RigLayout::Rails())
		{
			TestHoisted(FString::Printf(TEXT("Rail %d"), Rail.Index), FastestEnd([&Rail](const double Beat) {
				return Score::RailAt(Beat, Rail);
			}));
		}
	});

	It(TEXT("keeps every batten flown out through the opening"), [this]() {
		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			TestEqual(*FString::Printf(TEXT("Batten %d at the start"), Batten.Index), Score::FlownAt(0.0, Batten).Travel, 0.0);
			TestEqual(*FString::Printf(TEXT("Batten %d at beat 29"), Batten.Index), Score::FlownAt(29.0, Batten).Travel, 0.0);
		}
	});

	It(TEXT("brings the battens halfway down toward the audience by the end of the breakdown and up again by the end of the build, the rear bank before the front one"), [this]() {
		const TConstArrayView<FFlownBatten> Battens = RigLayout::FlownBattens();
		const FFlownBatten& Front = Battens[0];
		const FFlownBatten& Rear = Battens[19];

		TestTrue(TEXT("Rear bank ahead on the way down"), Score::FlownAt(46.0, Rear).Travel > Score::FlownAt(46.0, Front).Travel);
		TestEqual(TEXT("Rear bank down"), Score::FlownAt(61.0, Rear).Travel, 0.5, 1e-9);
		TestEqual(TEXT("Front bank down"), Score::FlownAt(64.0, Front).Travel, 0.5, 1e-9);
		TestEqual(TEXT("Rear bank up"), Score::FlownAt(94.0, Rear).Travel, 0.0, 1e-9);
		TestEqual(TEXT("Front bank up for the drop"), Score::FlownAt(96.0, Front).Travel, 0.0, 1e-9);
		TestTrue(TEXT("The front bank comes metres down"), Score::FlownAt(29.0, Front).Height - Score::FlownAt(64.0, Front).Height > 4.0);
	});

	It(TEXT("rocks the rails within 5.5°"), [this]() {
		for (int32 HalfBeat = 0; HalfBeat < 2 * static_cast<int32>(LoopBeats); ++HalfBeat)
		{
			const double Beat = HalfBeat * 0.5;

			for (const FRail& Rail : RigLayout::Rails())
			{
				const FTrussState State = Score::RailAt(Beat, Rail);

				if (FMath::Abs(State.Tilt) > 5.5 || State.Height < 16.1 || State.Height > 19.1)
				{
					AddError(FString::Printf(TEXT("Rail %d at beat %.1f: height %.3f m, tilt %.3f°."), Rail.Index, Beat, State.Height, State.Tilt));
					return;
				}
			}
		}
	});
}

#endif
