#include "Misc/AutomationTest.h"
#include "UObject/Class.h"

#include "ShowFrame.h"
#include "StageSpace.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A millimetre in centimetres, Unreal's unit: how close a camera's place must be.
	 */
	constexpr double Millimetre = 0.1;

	/**
	 * A tenth of a degree: how close an angle must be.
	 */
	constexpr double TenthOfDegree = 0.1;

	/**
	 * The vertical field of view a lens shows on a sensor, degrees.
	 */
	double VerticalFieldOfView(const Perihelion::FViewLens& Lens)
	{
		return FMath::RadiansToDegrees(2.0 * FMath::Atan(Lens.SensorHeight / 2.0 / Lens.FocalLength));
	}

	/**
	 * How near its mark a held crane stands, metres: what the hand on its arm lets it wander, 0.3° from the stage.
	 */
	constexpr double MarkTolerance = 0.25;

	/**
	 * How near its framing a held crane looks, degrees: what the hand on its head lets it wander.
	 */
	constexpr double FramingTolerance = 0.3;

	/**
	 * The frame the crane is followed in, seconds: a 60p picture's.
	 */
	constexpr double CraneStep = 1.0 / 60.0;

	/**
	 * One of the crane's holds as the design sheet has them (`projects/perihelion/docs/design-sheet/views.md`).
	 */
	struct FCraneMark
	{
		/**
		 * A moment in the middle of the hold, seconds of the show.
		 */
		double Seconds = 0.0;

		/**
		 * Where the camera stands across the stage, metres.
		 */
		double Across = 0.0;

		/**
		 * How high it stands, metres.
		 */
		double Up = 0.0;
	};

	/**
	 * The holds, in the show's order.
	 */
	constexpr FCraneMark CraneMarks[] = {{14.4, 6.5, 12.4}, {30.4, 11.5, 6.4}, {45.4, -3.0, 10.4}, {56.6, -12.0, 12.8}, {70.6, -1.0, 8.2}, {82.2, -8.5, 11.4}, {89.6, -9.5, 9.0}};

	/**
	 * The crane's camera at a moment of the show, seconds.
	 */
	Perihelion::FViewPose CraneAt(const double Seconds)
	{
		return Perihelion::Views::At(EPerihelionView::Crane, Seconds < 60.0 ? 0 : 4, Seconds, 1.0, 0.0, 0.0);
	}

	/**
	 * How the crane goes through a show.
	 */
	struct FCraneRun
	{
		/**
		 * How often it comes to a hold: slower than a slow walk's fifth, 0.2 m a second, for two seconds and more.
		 */
		int32 Holds = 0;

		/**
		 * The share of the show it travels for, 0 to 1.
		 */
		double TravelShare = 0.0;

		/**
		 * The fastest it goes, metres a second.
		 */
		double Fastest = 0.0;

		/**
		 * The hardest it starts, stops or turns, metres a second squared.
		 */
		double Hardest = 0.0;
	};

	/**
	 * Follows the crane through a show, frame by frame, and on into the
	 * next until its first move, which the hold over the end belongs to.
	 */
	FCraneRun RunCrane()
	{
		constexpr int32 Frames = 90 * 60;
		FCraneRun Run;
		FVector Before = CraneAt(-CraneStep + 90.0).Position;
		FVector Here = CraneAt(0.0).Position;
		int32 HeldFrames = 0;
		int32 TravelFrames = 0;

		for (int32 Frame = 1; Frame <= Frames + 180; ++Frame)
		{
			const FVector Next = CraneAt(FMath::Fmod(Frame * CraneStep, 90.0)).Position;
			const double Speed = FVector::Distance(Here, Next) / CraneStep;
			Run.Fastest = FMath::Max(Run.Fastest, Speed);
			Run.Hardest = FMath::Max(Run.Hardest, (Next - 2.0 * Here + Before).Size() / FMath::Square(CraneStep));
			HeldFrames = Speed < 0.2 ? HeldFrames + 1 : 0;
			// Two seconds held, counted once a hold: the one the show opens on is the last one's.
			Run.Holds += HeldFrames == 120 && Frame > 240 ? 1 : 0;
			TravelFrames += Speed >= 0.2 && Frame <= Frames ? 1 : 0;
			Before = Here;
			Here = Next;
		}

		Run.TravelShare = static_cast<double>(TravelFrames) / Frames;

		return Run;
	}
}

/**
 * Where each View's camera stands, what it looks at and through
 * which lens, over the show and under the watcher's turn and zoom.
 */
BEGIN_DEFINE_SPEC(FViewsSpec, "Perihelion.Views", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FViewsSpec)

void FViewsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The Views"), [this]() {
		It(TEXT("are the design sheet's seven, in its order"), [this]() {
			const UEnum* const Enum = StaticEnum<EPerihelionView>();
			TArray<FString> Names;

			// The last enumerator is the `_MAX` the header adds.
			for (int32 Index = 0; Index < Enum->NumEnums() - 1; ++Index)
			{
				Names.Add(Enum->GetNameStringByIndex(Index));
			}

			TestEqual(TEXT("Views"), FString::Join(Names, TEXT(", ")), FString(TEXT("Floor, InCrowd, Crane, Booth, Stage, Hall, FrontRow")));
			TestEqual(TEXT("Count"), ViewCount, 7);
		});
	});

	Describe(TEXT("Placement"), [this]() {
		It(TEXT("stands the Floor camera 34 m in front of the stage at 2.58 m, looking upstage and slightly up"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0));

			TestTrue(TEXT("Location"), Placement.GetLocation().Equals(FVector(-3400.0, 0.0, 258.0), Millimetre));
			TestEqual(TEXT("Yaw"), Placement.Rotator().Yaw, 0.0, TenthOfDegree);
			TestEqual(TEXT("Pitch"), Placement.Rotator().Pitch, 11.75, TenthOfDegree);
			TestEqual(TEXT("Roll"), Placement.Rotator().Roll, 0.0, TenthOfDegree);
		});

		It(TEXT("turns the Booth camera around to face the crowd"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 0.0, 0.0));

			TestTrue(TEXT("Location"), Placement.GetLocation().Equals(FVector(584.0, 0.0, 499.5), Millimetre));
			TestTrue(TEXT("Looks toward the audience"), Placement.GetRotation().GetForwardVector().X < -0.95);
		});

		It(TEXT("turns a positive yaw to the watcher's left"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 90.0, 0.0));

			const FVector Forward = Placement.GetRotation().GetForwardVector();

			TestEqual(TEXT("Toward the audience"), Forward.X, 0.0, 0.002);
			TestTrue(TEXT("To the left"), Forward.Y < -0.95);
		});
	});

	Describe(TEXT("At"), [this]() {
		It(TEXT("moves the Floor view off to the right and widens it in the open acts"), [this]() {
			const FViewPose Closed = Views::At(EPerihelionView::Floor, 3, 0.0, 1.0, 0.0, 0.0);
			const FViewPose Open = Views::At(EPerihelionView::Floor, 4, 0.0, 1.0, 0.0, 0.0);

			TestTrue(TEXT("Closed position"), Closed.Position.Equals(FVector(0.0, 2.58, 34.0), 0.001));
			TestTrue(TEXT("Open position"), Open.Position.Equals(FVector(17.3, 2.25, 32.0), 0.001));
			TestEqual(TEXT("Open yaw"), Open.Yaw, 43.2, TenthOfDegree);
			TestEqual(TEXT("Closed field of view"), Closed.VerticalFieldOfView, 54.0, TenthOfDegree);
			TestEqual(TEXT("Open field of view"), Open.VerticalFieldOfView, 65.0, TenthOfDegree);
		});

		It(TEXT("frames a loaded Score, whatever act of its own plays, as the closed acts"), [this]() {
			FShowState State;
			State.Clock.Act = 4;
			TestEqual(TEXT("The built-in show's fifth act"), Views::ActFraming(State), 4);
			State.bHasOwnActs = true;
			TestEqual(TEXT("A loaded Score's fifth"), Views::ActFraming(State), 0);
		});

		It(TEXT("drops the Booth view toward the performer as it zooms in"), [this]() {
			const FViewPose Wide = Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 0.0, 0.0);
			const FViewPose Close = Views::At(EPerihelionView::Booth, 0, 0.0, 2.0, 0.0, 0.0);

			TestEqual(TEXT("Wide"), Wide.Pitch, -9.68, TenthOfDegree);
			TestEqual(TEXT("Close"), Close.Pitch, -17.85, TenthOfDegree);
		});

		It(TEXT("adds the watcher's turn and tilt to the view's own"), [this]() {
			const FViewPose Pose = Views::At(EPerihelionView::Hall, 0, 0.0, 1.0, -20.0, 5.0);

			TestEqual(TEXT("Yaw, within a half turn"), Pose.Yaw, -170.21, TenthOfDegree);
			TestEqual(TEXT("Pitch"), Pose.Pitch, -1.53, TenthOfDegree);
		});

		It(TEXT("stops the watcher's tilt short of straight up and straight down"), [this]() {
			TestEqual(TEXT("Up"), Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 300.0).Pitch, 89.0, TenthOfDegree);
			TestEqual(TEXT("Down"), Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, -300.0).Pitch, -89.0, TenthOfDegree);
		});
	});

	Describe(TEXT("The Crane"), [this]() {
		It(TEXT("stands on the design's mark in each of its holds, level and looking at the stage's centre"), [this]() {
			for (const FCraneMark& Mark : CraneMarks)
			{
				const FViewPose Pose = CraneAt(Mark.Seconds);
				const double ToCentre = FMath::RadiansToDegrees(FMath::Atan2(Pose.Position.X, Pose.Position.Z));

				TestTrue(FString::Printf(TEXT("At %.1f s it stands at %s"), Mark.Seconds, *Pose.Position.ToCompactString()), Pose.Position.Equals(FVector(Mark.Across, Mark.Up, 42.0), MarkTolerance));
				TestEqual(FString::Printf(TEXT("At %.1f s its turn"), Mark.Seconds), Pose.Yaw, ToCentre, FramingTolerance);
				TestEqual(FString::Printf(TEXT("At %.1f s its tilt"), Mark.Seconds), Pose.Pitch, 0.29, FramingTolerance);
				TestEqual(FString::Printf(TEXT("At %.1f s its roll"), Mark.Seconds), Views::Placement(Pose).Rotator().Roll, 0.0, TenthOfDegree);
			}
		});

		It(TEXT("is flown in moves that begin, travel, land and hold: seven a show, each held for two seconds and more, and it travels for most of the time"), [this]() {
			const FCraneRun Run = RunCrane();

			TestEqual(TEXT("Holds in a show"), Run.Holds, 7);
			TestTrue(FString::Printf(TEXT("It travels for %.0f%% of the show"), 100.0 * Run.TravelShare), Run.TravelShare >= 0.6);
		});

		It(TEXT("starts and stops as a hand moves a counterweighted arm: at most 2.2 m a second, and a tenth of its weight to push it"), [this]() {
			const FCraneRun Run = RunCrane();

			TestTrue(FString::Printf(TEXT("%.2f m/s at most"), Run.Fastest), Run.Fastest <= 2.2);
			TestTrue(FString::Printf(TEXT("%.2f m/s² at most"), Run.Hardest), Run.Hardest <= 1.2);
		});

		It(TEXT("is never still as a tripod is while it holds, and never shaken: the picture wanders by a pixel or two of a thousand lines"), [this]() {
			for (const FCraneMark& Mark : CraneMarks)
			{
				double Least = TNumericLimits<double>::Max();
				double Most = -TNumericLimits<double>::Max();

				for (int32 Frame = -60; Frame <= 60; ++Frame)
				{
					const FViewPose Pose = CraneAt(Mark.Seconds + CraneStep * Frame);
					const double Turn = Pose.Yaw - FMath::RadiansToDegrees(FMath::Atan2(Pose.Position.X, Pose.Position.Z));
					Least = FMath::Min(Least, Turn);
					Most = FMath::Max(Most, Turn);
				}

				// A degree is 20 of a thousand lines.
				TestTrue(FString::Printf(TEXT("At %.1f s it wanders by %.3f degrees"), Mark.Seconds, Most - Least), FMath::IsWithinInclusive(Most - Least, 0.02, 0.3));
			}
		});

		It(TEXT("stands where it started when the show starts over"), [this]() {
			const FViewPose End = CraneAt(90.0 - 1e-6);
			const FViewPose Start = CraneAt(0.0);

			TestTrue(TEXT("Position"), End.Position.Equals(Start.Position, 0.001));
			TestEqual(TEXT("Turn"), End.Yaw, Start.Yaw, 0.001);
			TestEqual(TEXT("Tilt"), End.Pitch, Start.Pitch, 0.001);
		});
	});

	Describe(TEXT("IsCut"), [this]() {
		It(TEXT("cuts from every View to every other, in the closed and the open acts"), [this]() {
			for (const int32 Act : {0, 4})
			{
				for (int32 From = 0; From < ViewCount; ++From)
				{
					for (int32 To = 0; To < ViewCount; ++To)
					{
						const FViewPose Before = Views::At(static_cast<EPerihelionView>(From), Act, 10.0, 1.0, 0.0, 0.0);
						const FViewPose After = Views::At(static_cast<EPerihelionView>(To), Act, 10.0, 1.0, 0.0, 0.0);
						TestEqual(FString::Printf(TEXT("From View %d to View %d in act %d"), From, To, Act), Views::IsCut(Before, After), From != To);
					}
				}
			}
		});

		It(TEXT("cuts where the finale takes the Floor off to the right and widens the crowd's view"), [this]() {
			for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::InCrowd, EPerihelionView::Crane})
			{
				TestTrue(TEXT("Into act 4"), Views::IsCut(Views::At(View, 3, 59.99, 1.0, 0.0, 0.0), Views::At(View, 4, 60.0, 1.0, 0.0, 0.0)));
			}
		});

		It(TEXT("does not cut where the crane is flown, however long a frame takes, nor where the watcher turns, tilts or zooms"), [this]() {
			for (int32 HalfSecond = 0; HalfSecond < 80; ++HalfSecond)
			{
				const double Seconds = 0.5 * HalfSecond;
				TestFalse(FString::Printf(TEXT("The crane from %.1f s"), Seconds), Views::IsCut(Views::At(EPerihelionView::Crane, 0, Seconds, 1.0, 0.0, 0.0), Views::At(EPerihelionView::Crane, 0, Seconds + 0.5, 1.0, 0.0, 0.0)));
			}

			const FViewPose Still = Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 0.0, 0.0);
			TestFalse(TEXT("Turned"), Views::IsCut(Still, Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 5.0, 0.0)));
			TestFalse(TEXT("Zoomed"), Views::IsCut(Still, Views::At(EPerihelionView::Booth, 0, 0.0, 2.0, 0.0, 0.0)));
		});
	});

	Describe(TEXT("Lens"), [this]() {
		It(TEXT("shows the Floor view 54 degrees high on a 16:9 screen"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 16.0 / 9.0);

			TestEqual(TEXT("Sensor aspect"), Lens.SensorWidth / Lens.SensorHeight, 16.0 / 9.0, 0.001);
			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 54.0, TenthOfDegree);
		});

		It(TEXT("halves the height of the view at zoom 2"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 2.0, 0.0, 0.0), 16.0 / 9.0);

			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 28.59, TenthOfDegree);
		});

		It(TEXT("opens the view on a narrow screen so the stage's width stays in the frame"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 1.0);

			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 85.0, TenthOfDegree);
		});

		It(TEXT("focuses the Floor view on the booth's worktop"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 16.0 / 9.0);

			TestTrue(TEXT("Focus distance"), Lens.FocusDistance > 3300.0 && Lens.FocusDistance < 3400.0);
		});
	});

	Describe(TEXT("FromName"), [this]() {
		It(TEXT("names a view by its name or in kebab case, ignoring case"), [this]() {
			TestTrue(TEXT("InCrowd"), Views::FromName(TEXT("InCrowd")) == EPerihelionView::InCrowd);
			TestTrue(TEXT("in-crowd"), Views::FromName(TEXT("in-crowd")) == EPerihelionView::InCrowd);
			TestTrue(TEXT("front-row"), Views::FromName(TEXT("FRONT-ROW")) == EPerihelionView::FrontRow);
		});

		It(TEXT("names no view for an unknown or empty name"), [this]() {
			TestFalse(TEXT("balcony"), Views::FromName(TEXT("balcony")).IsSet());
			TestFalse(TEXT("empty"), Views::FromName(TEXT("")).IsSet());
		});
	});
}

#endif
