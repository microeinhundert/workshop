#include "Misc/AutomationTest.h"

#include "Containers/Set.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The share of its full light under which a head counts as dark.
	 */
	constexpr double Dark = 1.0 / 255.0;

	/**
	 * Whether anything stands in a head's beam that makes rays or facets of it.
	 */
	bool HasImage(const Perihelion::FFixtureState& Head)
	{
		return Head.RotatingGobo != 0 || Head.Prism != Perihelion::EPrism::None;
	}

	/**
	 * What a run of the whole show through the desk, a step of it at a time, finds of the heads' wheels as their
	 * mechanics have them.
	 */
	struct FWheelRun
	{
		/**
		 * The steps every head is lit for, summed.
		 */
		int32 LitSteps = 0;

		/**
		 * The steps of those a head has a gobo or a prism in.
		 */
		int32 ShapedSteps = 0;

		/**
		 * The brightest a head stands while its gobo wheel or its prism's arm is on its way, 0 to 1 of its full
		 * output.
		 */
		double BrightestChange = 0.0;

		/**
		 * The head that stands brightest while it changes.
		 */
		int32 ChangingHead = 0;

		/**
		 * The moment it does, seconds.
		 */
		double ChangingSeconds = 0.0;

		/**
		 * The heads that change a gobo or a prism over the show.
		 */
		TSet<int32> Changed;
	};

	/**
	 * Runs the show once round.
	 */
	FWheelRun RunShow()
	{
		using namespace Perihelion;

		FDesk Desk;
		FPerihelionTransport Transport;
		Transport.bIsPlaying = true;
		Desk.SetTransport(Transport);
		FWheelRun Run;

		for (int32 Step = 0; Step < 90 * 44; ++Step)
		{
			Desk.Advance(1.0 / 44.0);
			const FShowFrame Shown = Desk.Frame();
			const FShowFrame Asked = Desk.Targets();

			for (int32 Head = 0; Head < FixtureCount; ++Head)
			{
				const FFixtureState& State = Shown.Fixtures[Head];
				const double Light = RigLights::Output(State);
				const bool bIsOnItsWay = State.RotatingGobo != Asked.Fixtures[Head].RotatingGobo || (State.PrismInsertion > 0.0 && State.PrismInsertion < 1.0);
				Run.LitSteps += Light > Dark ? 1 : 0;
				Run.ShapedSteps += Light > Dark && HasImage(State) ? 1 : 0;

				if (bIsOnItsWay)
				{
					Run.Changed.Add(Head);
				}

				if (bIsOnItsWay && Light > Run.BrightestChange)
				{
					Run.BrightestChange = Light;
					Run.ChangingHead = Head;
					Run.ChangingSeconds = Desk.Seconds();
				}
			}
		}

		return Run;
	}

	/**
	 * The most light the score's dimmers ask of a head, a share of its full output.
	 */
	struct FHighestDimmers
	{
		/**
		 * The highest of a head with an image in its beam, 0 to 1.
		 */
		double Shaped = 0.0;

		/**
		 * The highest of an open head, 0 to 1.
		 */
		double Open = 0.0;
	};

	/**
	 * Finds the highest dimmers over the whole score, sixty frames a second.
	 */
	FHighestDimmers HighestDimmers()
	{
		using namespace Perihelion;

		FHighestDimmers Highest;

		for (int32 Moment = 0; Moment < 90 * 60; ++Moment)
		{
			const FShowFrame Frame = Score::FrameAt(Moment / 60.0, false);

			for (const FFixtureState& Head : Frame.Fixtures)
			{
				double& Most = HasImage(Head) ? Highest.Shaped : Highest.Open;
				Most = FMath::Max(Most, RigLights::Output(Head));
			}
		}

		return Highest;
	}

	/**
	 * How many different images the lit heads of a frame show: each takes a tile of the images' atlas.
	 */
	int32 ImagesOf(const Perihelion::FShowFrame& Frame)
	{
		using namespace Perihelion;

		TArray<FixtureOptics::FImageVectors> Images;

		for (const FFixtureState& Head : Frame.Fixtures)
		{
			if (RigLights::Output(Head) > Dark && HasImage(Head))
			{
				Images.AddUnique(FixtureOptics::ImageVectors(FixtureOptics::ImageFor(Head, Personalities::Profile)));
			}
		}

		return Images.Num();
	}

	/**
	 * How the score uses the heads' gobos and prisms over the show: how much of its light goes through one, that a
	 * wheel turns in the dark, and what the images cost in light and in tiles.
	 */
	BEGIN_DEFINE_SPEC(FWheelsSpec, "Perihelion.Wheels", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
	END_DEFINE_SPEC(FWheelsSpec)

	void FWheelsSpec::Define()
	{
		using namespace Perihelion;

		It(TEXT("puts a gobo or a prism into a quarter to a half of the light the heads give over the show, and changes each with its head dark"), [this]() {
			const FWheelRun Run = RunShow();
			const double Share = static_cast<double>(Run.ShapedSteps) / Run.LitSteps;

			TestTrue(FString::Printf(TEXT("%.1f%% of the lit time with an image in"), 100.0 * Share), Share >= 0.25 && Share <= 0.5);
			TestTrue(FString::Printf(TEXT("%d heads change"), Run.Changed.Num()), Run.Changed.Num() > FixtureCount / 3);
			TestTrue(FString::Printf(TEXT("Brightest while changing: %.4f, head %d at %.2f s"), Run.BrightestChange, Run.ChangingHead, Run.ChangingSeconds), Run.BrightestChange <= Dark);
		});

		It(TEXT("keeps the opens and the blade, the irises and the hits open and hard"), [this]() {
			// The first six beats are three into each of those cues, the last four just after the drop's hits; only
			// the drop's cross holds its prism over two of those.
			for (const double Beat : {11.0, 75.0, 91.0, 123.0, 171.0, 187.0, 96.02, 104.02, 112.02, 120.02})
			{
				const FShowFrame Frame = Score::FrameAt(Beat * 60.0 / Score::Tempo, false);

				for (int32 Head = 0; Head < FixtureCount; ++Head)
				{
					const bool bIsOfTheCross = RigLayout::Fixtures()[Head].Group == EFixtureGroup::RearTruss && Beat > 100.0 && Beat < 121.0;
					const bool bIsHard = !HasImage(Frame.Fixtures[Head]) || bIsOfTheCross || RigLights::Output(Frame.Fixtures[Head]) < 0.1;
					TestTrue(FString::Printf(TEXT("Head %d open at beat %.0f"), Head, Beat), bIsHard);
				}
			}
		});

		It(TEXT("makes up for an image below a head's full output: no dimmer reaches it at any frame of the show"), [this]() {
			// The score clamps a dimmer to full, so one that stood there would hide a head asked for more than it has.
			const FHighestDimmers Highest = HighestDimmers();
			TestTrue(FString::Printf(TEXT("%.3f at most behind an image"), Highest.Shaped), Highest.Shaped > 0.0 && Highest.Shaped < 0.6);
			TestTrue(FString::Printf(TEXT("%.3f at most in an open head"), Highest.Open), Highest.Open < 1.0);
		});

		It(TEXT("shows a level above full as a full dimmer in a colour that costs light too, where full itself stays below it"), [this]() {
			const FLinearColor Red = ScoreColors::FromHex(ScoreColors::Secondary[3]);
			TestEqual(TEXT("1.2 of full in act 3's red"), Score::DimmerFor(1.2, Red), 1.0);
			TestTrue(TEXT("Full in act 3's red stays below a full dimmer"), Score::DimmerFor(1.0, Red) < 1.0);
		});

		It(TEXT("shows at most half as many images at once as the heads' atlas holds"), [this]() {
			int32 Most = 0;

			for (int32 Second = 0; Second < 90; ++Second)
			{
				Most = FMath::Max(Most, ImagesOf(Score::FrameAt(Second, false)));
			}

			TestTrue(FString::Printf(TEXT("%d images at most"), Most), Most > 0 && Most <= FixtureOptics::ImageCount / 2);
		});
	}
}

#endif
