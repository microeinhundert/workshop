#include "Misc/AutomationTest.h"

#include "Stage/Desk.h"
#include "ViewExposure.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The frames these specs draw the stage in, seconds: a 60p picture's.
	 */
	constexpr double FrameSeconds = 1.0 / 60.0;

	/**
	 * The fastest a camera's exposure moves on air, stops a second: half, which reads as the light changing.
	 */
	constexpr double HandSpeed = 0.5;

	/**
	 * The fastest an eye closes for more light, stops a second.
	 */
	constexpr double EyeSpeedToLight = 1.0;

	/**
	 * The fastest it opens for less, stops a second.
	 */
	constexpr double EyeSpeedToDark = 0.25;

	/**
	 * How much faster two frames may lie apart, stops a second: a frame between two steps of the desk is drawn on its
	 * way to what the last one asked, which the next asks a little otherwise.
	 */
	constexpr double SpeedRounding = 0.005;

	/**
	 * The beat of a moment of the show, seconds, at the score's tempo.
	 */
	double BeatAt(const double Seconds)
	{
		return Seconds * Perihelion::Score::Tempo / 60.0;
	}

	/**
	 * The moment of a beat of the show, seconds.
	 */
	double SecondsAt(const double Beat)
	{
		return Beat * 60.0 / Perihelion::Score::Tempo;
	}

	/**
	 * A transport at a moment, playing or held.
	 */
	FPerihelionTransport At(const double Seconds, const bool bIsPlaying)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = bIsPlaying;

		return Transport;
	}

	/**
	 * A View's place among the frame's exposures.
	 */
	int32 IndexOf(const EPerihelionView View)
	{
		return static_cast<int32>(View);
	}

	/**
	 * How far open a View stands at a moment jumped to, stops.
	 */
	double OpenAt(const EPerihelionView View, const double Seconds)
	{
		Perihelion::FDesk Desk;
		Desk.SetTransport(At(Seconds, false));

		return Desk.Frame().OpenStops[IndexOf(View)];
	}

	/**
	 * The command that has every LED panel show one still colour.
	 */
	FPerihelionScreens Plain(const FLinearColor& Color)
	{
		FPerihelionScreenUse Use;
		FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
		Layer.Name = TEXT("Plain");
		Layer.Generator = EPerihelionScreenGenerator::Gradient;
		Layer.Beats = 0.0;
		Layer.Palette = {FPerihelionColor::Hard(Color)};

		return {{Use}};
	}

	/**
	 * The cameras of the show, every View that stands for no person.
	 */
	TArray<EPerihelionView> Cameras()
	{
		TArray<EPerihelionView> Views;

		for (int32 View = 0; View < Perihelion::ViewCount; ++View)
		{
			if (!Perihelion::ViewExposure::IsPerson(static_cast<EPerihelionView>(View)))
			{
				Views.Add(static_cast<EPerihelionView>(View));
			}
		}

		return Views;
	}

	/**
	 * The fastest any View of a desk opened and closed over a run of frames, stops a second, cameras and people apart.
	 */
	struct FFastest
	{
		/**
		 * A camera, either way.
		 */
		double Hand = 0.0;

		/**
		 * An eye opening for less light.
		 */
		double EyeToDark = 0.0;

		/**
		 * An eye closing for more.
		 */
		double EyeToLight = 0.0;

		/**
		 * The least exposure value any View came to, EV100.
		 */
		double LeastEv100 = 100.0;
	};

	/**
	 * Plays a desk on for a span and watches every View's exposure from frame to frame.
	 */
	FFastest Watch(Perihelion::FDesk& Desk, const double Seconds)
	{
		using namespace Perihelion;

		FFastest Fastest;
		TStaticArray<double, ViewCount> Last = Desk.Frame().OpenStops;

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds / FrameSeconds); ++Frame)
		{
			Desk.Advance(FrameSeconds);
			const TStaticArray<double, ViewCount> Now = Desk.Frame().OpenStops;

			for (int32 Index = 0; Index < ViewCount; ++Index)
			{
				const EPerihelionView View = static_cast<EPerihelionView>(Index);
				const double Speed = (Now[Index] - Last[Index]) / FrameSeconds;
				Fastest.LeastEv100 = FMath::Min(Fastest.LeastEv100, ViewExposure::Opened(View, Now[Index]).Ev100());

				if (!ViewExposure::IsPerson(View))
				{
					Fastest.Hand = FMath::Max(Fastest.Hand, FMath::Abs(Speed));
					continue;
				}

				Fastest.EyeToDark = FMath::Max(Fastest.EyeToDark, Speed);
				Fastest.EyeToLight = FMath::Max(Fastest.EyeToLight, -Speed);
			}

			Last = Now;
		}

		return Fastest;
	}
}

/**
 * How the Views' exposures move, watched through the desk: with the acts, with what the Director programs, and at a
 * jump.
 */
BEGIN_DEFINE_SPEC(FExposureRidesSpec, "Perihelion.ExposureRides", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Tests that no View moved faster than a hand or an eye, and none further open than the engine's picture holds.
 */
void TestEased(const TCHAR* const When, const FFastest& Fastest)
{
	TestTrue(FString::Printf(TEXT("%s, a camera at %.3f stops a second at most"), When, Fastest.Hand), Fastest.Hand <= HandSpeed + SpeedRounding);
	TestTrue(FString::Printf(TEXT("%s, an eye opening at %.3f"), When, Fastest.EyeToDark), Fastest.EyeToDark <= EyeSpeedToDark + SpeedRounding);
	TestTrue(FString::Printf(TEXT("%s, an eye closing at %.3f"), When, Fastest.EyeToLight), Fastest.EyeToLight <= EyeSpeedToLight + SpeedRounding);
	TestTrue(FString::Printf(TEXT("%s, EV100 %.2f at least"), When, Fastest.LeastEv100), Fastest.LeastEv100 >= Perihelion::ViewExposure::LeastEv100);
}

/**
 * Tests that a View stands so far open through a span of whole bars given in beats, stops.
 */
void TestHeld(const EPerihelionView View, const double FromBeat, const double ToBeat, const double Stops)
{
	using namespace Perihelion;

	for (int32 Bar = 0; Bar <= FMath::RoundToInt32((ToBeat - FromBeat) / Score::BeatsPerBar); ++Bar)
	{
		const double Beat = FromBeat + Score::BeatsPerBar * Bar;
		TestEqual(FString::Printf(TEXT("View %d at beat %.0f"), IndexOf(View), Beat), OpenAt(View, SecondsAt(Beat)), Stops, 0.02);
	}
}

END_DEFINE_SPEC(FExposureRidesSpec)

void FExposureRidesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("the cameras"), [this]() {
		It(TEXT("stand at their line-ups through the acts that light the stage, by the first beat of each"), [this]() {
			for (const EPerihelionView View : Cameras())
			{
				TestHeld(View, 0.0, 32.0, 0.0);
				TestHeld(View, 64.0, 128.0, 0.0);
			}
		});

		It(TEXT("open a stop for the breakdown and the show's last act within its first eight beats, once the light has gone"), [this]() {
			for (const EPerihelionView View : Cameras())
			{
				TestHeld(View, 40.0, 56.0, 1.0);
				TestHeld(View, 168.0, 184.0, 1.0);
			}
		});

		It(TEXT("open for act 4 by half a stop where they look at the wall, which is as bright as before, and by a whole one where they do not"), [this]() {
			TestHeld(EPerihelionView::Floor, 136.0, 160.0, 0.5);
			TestHeld(EPerihelionView::Crane, 136.0, 160.0, 0.5);
			TestHeld(EPerihelionView::Booth, 136.0, 160.0, 1.0);
			TestHeld(EPerihelionView::Stage, 136.0, 160.0, 1.0);
			TestHeld(EPerihelionView::Hall, 136.0, 160.0, 1.0);
		});
	});

	Describe(TEXT("a person's eye"), [this]() {
		It(TEXT("opens for the breakdown and closes again for the drop, by a stop at most and half a stop at least"), [this]() {
			for (const EPerihelionView View : {EPerihelionView::InCrowd, EPerihelionView::FrontRow})
			{
				const double Dark = OpenAt(View, SecondsAt(41.0));
				const double Bright = OpenAt(View, SecondsAt(102.0));

				TestTrue(FString::Printf(TEXT("View %d %.2f stops open in the breakdown"), IndexOf(View), Dark), Dark >= 0.5 && Dark <= 1.0);
				TestTrue(FString::Printf(TEXT("View %d %.2f stops open in the drop"), IndexOf(View), Bright), Bright >= -0.5 && Bright <= 0.0);
			}
		});

		It(TEXT("is dazzled by the drop's first beat and used to it within two bars"), [this]() {
			const double Struck = OpenAt(EPerihelionView::InCrowd, SecondsAt(96.0));
			const double Settled = OpenAt(EPerihelionView::InCrowd, SecondsAt(104.0));

			TestTrue(FString::Printf(TEXT("%.2f stops open on the beat, %.2f two bars on"), Struck, Settled), Struck > Settled + 0.1);
		});

		It(TEXT("stays where it is through a hit"), [this]() {
			const double Before = OpenAt(EPerihelionView::InCrowd, SecondsAt(103.9));
			const double After = OpenAt(EPerihelionView::InCrowd, SecondsAt(105.6));

			TestEqual(TEXT("Over the hit on beat 104"), After, Before, 0.15);
		});
	});

	Describe(TEXT("a picture programmed on the panels"), [this]() {
		It(TEXT("closes a person's eye where it is bright and opens it where it is dark, and leaves the cameras to the acts"), [this]() {
			constexpr double Settled = 15.0;
			const int32 Person = IndexOf(EPerihelionView::InCrowd);
			FDesk Desk;
			Desk.SetTransport(At(SecondsAt(41.0), false));
			const TStaticArray<double, ViewCount> Show = Desk.Frame().OpenStops;

			Desk.SetScreens(Plain(FLinearColor::White));
			TestEased(TEXT("Into the light"), Watch(Desk, Settled));
			const TStaticArray<double, ViewCount> Bright = Desk.Frame().OpenStops;

			Desk.SetScreens(Plain(FLinearColor::Black));
			TestEased(TEXT("Into the dark"), Watch(Desk, Settled));
			const TStaticArray<double, ViewCount> Dark = Desk.Frame().OpenStops;

			Desk.Release({{EPerihelionChannel::Screens}});
			Watch(Desk, Settled);

			TestTrue(FString::Printf(TEXT("%.2f stops open before the show's own picture, %.2f before a white one"), Show[Person], Bright[Person]), Bright[Person] < Show[Person] - 0.5);
			TestTrue(FString::Printf(TEXT("%.2f stops open before a black one"), Dark[Person]), Dark[Person] > Bright[Person] + 0.5);
			TestEqual(TEXT("The show's own again"), Desk.Frame().OpenStops[Person], Show[Person], 0.05);

			for (const EPerihelionView View : Cameras())
			{
				TestEqual(FString::Printf(TEXT("Camera %d before white"), IndexOf(View)), Bright[IndexOf(View)], Show[IndexOf(View)], 1e-6);
				TestEqual(FString::Printf(TEXT("Camera %d before black"), IndexOf(View)), Dark[IndexOf(View)], Show[IndexOf(View)], 1e-6);
			}
		});
	});

	Describe(TEXT("every View"), [this]() {
		It(TEXT("is eased through the whole show and round its loop, within what the engine's picture holds"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(0.0, true));

			TestEased(TEXT("Over the loop"), Watch(Desk, Score::LoopSeconds + 8.0));
		});

		It(TEXT("is eased where the Director programs another act, and gets there"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(5.0, true));
			FPerihelionShowParameters Command;
			Command.Clock.Act = 1;
			Desk.SetShow(Command);

			TestEased(TEXT("Into a programmed breakdown"), Watch(Desk, 5.0));
			TestEqual(TEXT("The Hall a stop open"), Desk.Frame().OpenStops[IndexOf(EPerihelionView::Hall)], 1.0, 0.01);
		});

		It(TEXT("is eased where the Director blacks the rig out and lights it to full"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(46.0, true));
			FPerihelionShowParameters Dark;
			Dark.Screens.WallLevel = 0.0;
			Desk.SetShow(Dark);
			TestEased(TEXT("Into the dark"), Watch(Desk, 6.0));

			FPerihelionShowParameters Bright;
			Bright.Screens.WallLevel = 1.0;
			Desk.SetShow(Bright);
			TestEased(TEXT("Into the wall's full light"), Watch(Desk, 6.0));
		});

		It(TEXT("lands at a jump where playing up to the moment has it"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(0.0, true));
			double Seconds = 0.0;

			for (const double Moment : {18.0, 31.0, 45.1, 47.5, 58.0, 63.0, 78.0})
			{
				Watch(Desk, Moment - Seconds);
				Seconds = Moment;

				for (int32 View = 0; View < ViewCount; ++View)
				{
					TestEqual(FString::Printf(TEXT("View %d at %.1f s, beat %.1f"), View, Moment, BeatAt(Moment)), OpenAt(static_cast<EPerihelionView>(View), Moment), Desk.Frame().OpenStops[View], 0.05);
				}
			}
		});

		It(TEXT("stands still under a capture's hold"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(SecondsAt(34.0), true));
			Desk.Freeze();
			const TStaticArray<double, ViewCount> Before = Desk.Frame().OpenStops;
			Desk.Advance(0.4);

			for (int32 View = 0; View < ViewCount; ++View)
			{
				TestEqual(FString::Printf(TEXT("View %d"), View), Desk.Frame().OpenStops[View], Before[View]);
			}
		});
	});

	Describe(TEXT("the hall's working light"), [this]() {
		It(TEXT("opens every View to where the hall reads, EV100 3.5 to 4, at its full light, eased where it is switched on in a show"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(46.0, true));
			Desk.SetWorkingLight(1.0);

			TestEased(TEXT("As it is switched on"), Watch(Desk, 14.0));

			for (int32 Index = 0; Index < ViewCount; ++Index)
			{
				const EPerihelionView View = static_cast<EPerihelionView>(Index);
				const double Ev100 = ViewExposure::Opened(View, Desk.Frame().OpenStops[Index]).Ev100();
				TestTrue(FString::Printf(TEXT("View %d at EV100 %.2f"), Index, Ev100), Ev100 >= 3.5 && Ev100 <= 4.0);
			}
		});
	});
}

#endif
