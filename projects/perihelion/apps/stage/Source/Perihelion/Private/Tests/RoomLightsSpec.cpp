#include "Misc/AutomationTest.h"

#include "PixelLines.h"
#include "Score.h"
#include "Screens/ScreenUses.h"
#include "Stage/Desk.h"
#include "StrobeField.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the desk lets every light of the room show together, whoever asks for it: the one limit on flicker behind the
 * heads, the strobe field, the pixel lines and the screens, and the flash that is shorter than a frame.
 */
BEGIN_DEFINE_SPEC(FRoomLightsSpec, "Perihelion.RoomLights", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A frame of these specs, seconds.
 */
static constexpr double Frame = 1.0 / 60.0;

/**
 * A quiet moment of the show, seconds: the breakdown, whose strobe field is dark.
 */
static constexpr double QuietSeconds = 20.0;

/**
 * The least light of the room at the drop's first hit, a system at full as 1: it takes all of the field as that is
 * trimmed, nine tenths of what its bars would give untrimmed.
 */
static constexpr double LitByAHit = 0.85;

/**
 * A transport at a moment that holds or plays.
 */
static FPerihelionTransport At(const double Seconds, const bool bIsPlaying, const double Rate = 1.0)
{
	FPerihelionTransport Transport;
	Transport.Seconds = Seconds;
	Transport.bIsPlaying = bIsPlaying;
	Transport.Rate = Rate;

	return Transport;
}

/**
 * A command that programs the strobes of a row alike, or the whole field where none is named.
 */
static FPerihelionStrobes Strobing(const FPerihelionStrobeParameters& Parameters, const TOptional<int32> Row = {})
{
	FPerihelionStrobe Entry;
	Entry.Row = Row;
	Entry.Parameters = Parameters;
	FPerihelionStrobes Command;
	Command.Strobes = {Entry};

	return Command;
}

/**
 * Strobes at full that flash at a rate, 0 for once.
 */
static FPerihelionStrobeParameters Flashing(const double Rate)
{
	FPerihelionStrobeParameters Parameters;
	Parameters.Intensity = 1.0;
	Parameters.Mode = EPerihelionStrobeMode::Flash;
	Parameters.Rate = Rate;

	return Parameters;
}

/**
 * A command that opens every head at full and flashes its shutter at a rate, in step unless it names another mode.
 */
static FPerihelionFixtures HeadsStrobing(const double Rate, const EPerihelionShutterMode Mode = EPerihelionShutterMode::Strobe)
{
	FPerihelionFixtures Command;

	for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
	{
		FPerihelionFixture& Head = Command.Fixtures.AddDefaulted_GetRef();
		Head.Id = Id;
		Head.Parameters.Dimmer = FPerihelionNumbers::Hard(1.0);
		Head.Parameters.Shutter = FPerihelionNumbers::Hard(1.0);
		Head.Parameters.ShutterMode = Mode;
		Head.Parameters.StrobeRate = FPerihelionNumbers::Hard(Rate);
	}

	return Command;
}

/**
 * A command that programs a stretch of every pixel line, or all of them whole.
 */
static FPerihelionPixelLines Drawing(const FPerihelionPixelLineParameters& Parameters, const TOptional<double> From = {}, const TOptional<double> To = {})
{
	FPerihelionPixelLine Entry;
	Entry.From = From;
	Entry.To = To;
	Entry.Parameters = Parameters;
	FPerihelionPixelLines Command;
	Command.Lines = {Entry};

	return Command;
}

/**
 * The room's light in a frame, each system's at full as 1.
 */
static double LightOf(const Perihelion::FShowFrame& Shown)
{
	double Light = 0.0;

	for (const Perihelion::FFixtureState& Head : Shown.Fixtures)
	{
		Light += FMath::Square(Head.Dimmer) * Head.Shutter * Head.Flashed / Perihelion::FixtureCount;
	}

	for (const Perihelion::FStrobeState& Strobe : Shown.Strobes)
	{
		Light += Perihelion::StrobeField::ShareOf(Perihelion::StrobeField::ShownOf(Strobe));
	}

	return Light;
}

/**
 * The moments the room of a desk flashed at over a time of the world, seconds: a rise past half a system's light, which
 * the weakest of the show's hits passes.
 */
static TArray<double> FlashesOf(Perihelion::FDesk& Desk, const double WorldSeconds)
{
	constexpr double Level = 0.5;
	TArray<double> Flashes;
	double Before = LightOf(Desk.Frame());

	for (int32 Step = 0; Step * Frame < WorldSeconds; ++Step)
	{
		Desk.Advance(Frame);
		const double Now = LightOf(Desk.Frame());

		if (Before < Level && Now >= Level)
		{
			Flashes.Add(Step * Frame);
		}

		Before = Now;
	}

	return Flashes;
}

/**
 * The command that has one still white layer on every LED panel go dark for a part of each of its phaser's rounds.
 */
static FPerihelionScreens DarkFor(const double Percent, const double Beats)
{
	FPerihelionScreenUse Use;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("White");
	Layer.Generator = EPerihelionScreenGenerator::Gradient;
	Layer.Beats = 0.0;
	Layer.Palette = {FPerihelionColor::Hard(FLinearColor::White)};
	Layer.Level.Phaser.Beats = Beats;
	Layer.Level.Phaser.Steps.SetNum(2);
	Layer.Level.Phaser.Steps[0].Value = 1.0;
	Layer.Level.Phaser.Steps[0].Width = 100.0 - Percent;
	Layer.Level.Phaser.Steps[0].Transition = 0.0;
	Layer.Level.Phaser.Steps[1].Width = Percent;
	Layer.Level.Phaser.Steps[1].Transition = 0.0;

	return {{Use}};
}

/**
 * What the pictures give in a frame on the panels and on the pixel lines that show them, each system's at full as 1.
 */
static double PicturesLightOf(const Perihelion::FShowFrame& Shown)
{
	using namespace Perihelion;

	double Light = Shown.Picture.GetLuminance() * Shown.Show.Screens.WallLevel / WallLevelIndoors;

	for (int32 Line = 0; Line < PixelLineCount; ++Line)
	{
		Light += PixelLines::ShareOf(Shown.PixelTubes, Line, Shown.Picture) * Shown.PixelTubes[PixelLines::PlaceIn(Line, 0)].Passed;
	}

	return Light;
}

/**
 * The moments the pictures' light flashed at as a desk's frames show it at so many a second, seconds: a rise by a swing
 * within the least time two flashes may stand apart, after a fall by as much.
 */
static TArray<double> FlashesDrawn(Perihelion::FDesk& Desk, const double FramesASecond, const double WorldSeconds)
{
	using namespace Perihelion;

	TArray<double> Flashes;
	TArray<double> Lights;
	TOptional<double> Peak;
	const int32 Within = FMath::CeilToInt32(FlashLimits::LeastSeconds * FramesASecond);

	for (int32 Drawn = 0; Drawn < WorldSeconds * FramesASecond; ++Drawn)
	{
		Desk.Advance(1.0 / FramesASecond);
		const double Light = PicturesLightOf(Desk.Frame());

		if (Peak && Light <= *Peak - FFlickerLimit::Swing)
		{
			Peak.Reset();
			Lights.Reset();
		}

		Lights.Add(Light);
		Lights.RemoveAt(0, FMath::Max(Lights.Num() - Within, 0));

		if (Peak)
		{
			Peak = FMath::Max(*Peak, Light);
		}
		else if (Light - FMath::Min(Lights) >= FFlickerLimit::Swing)
		{
			Flashes.Add(Drawn / FramesASecond);
			Peak = Light;
		}
	}

	return Flashes;
}

/**
 * The most flashes that begin within so many seconds, read as closely as a frame is long.
 */
static int32 MostWithin(const TConstArrayView<double> Flashes, const double Seconds, const double FrameSeconds)
{
	int32 Most = 0;

	for (int32 First = 0; First < Flashes.Num(); ++First)
	{
		int32 Last = First;

		while (Flashes.IsValidIndex(Last + 1) && Flashes[Last + 1] - Flashes[First] < Seconds - 2.0 * FrameSeconds)
		{
			++Last;
		}

		Most = FMath::Max(Most, Last - First + 1);
	}

	return Most;
}

/**
 * Tests that flashes keep to the limit, and that there are any.
 */
void TestLimited(const TCHAR* const What, const TConstArrayView<double> Flashes)
{
	TestTrue(FString::Printf(TEXT("%s: it still flashes, %d times"), What, Flashes.Num()), Flashes.Num() >= 3);

	for (int32 First = 0; First < Flashes.Num(); ++First)
	{
		int32 InOneSecond = 0;
		int32 InFiveSeconds = 0;

		for (int32 Next = First; Next < Flashes.Num(); ++Next)
		{
			// A frame's length is as closely as a moment is read here.
			InOneSecond += Flashes[Next] - Flashes[First] < 1.0 - Frame ? 1 : 0;
			InFiveSeconds += Flashes[Next] - Flashes[First] < 5.0 - 2.0 * Frame ? 1 : 0;
		}

		if (InOneSecond > 3 || InFiveSeconds > 5)
		{
			AddError(FString::Printf(TEXT("%s: %d flashes in a second and %d in five from %.2f s on"), What, InOneSecond, InFiveSeconds, Flashes[First]));
			return;
		}
	}
}

END_DEFINE_SPEC(FRoomLightsSpec)

void FRoomLightsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The limit on flicker"), [this]() {
		It(TEXT("plays three flashes at most in a second and five in five of 498 heads that are asked for 20 a second in step, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(20.0)) == EPerihelionFlashForecast::SomeHeldBack);
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
			TestTrue(TEXT("The state counts what was left out"), Desk.State().FlashesHeldBack > 100);
		});

		It(TEXT("lets heads that flash at moments of their own pass, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(1.0, EPerihelionShutterMode::RandomStrobe)) == EPerihelionFlashForecast::NoneHeldBack);
			Desk.Advance(Frame);
			TestEqual(TEXT("Nothing left out"), Desk.State().FlashesHeldBack, 0);
		});

		It(TEXT("holds a strobe field asked for three a second to five in five seconds, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetStrobes(Strobing(Flashing(3.0))) == EPerihelionFlashForecast::SomeHeldBack);
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
		});

		It(TEXT("answers that one flash and a field that burns pass"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("One flash"), Desk.SetStrobes(Strobing(Flashing(0.0))) == EPerihelionFlashForecast::NoneHeldBack);
			TestEqual(TEXT("It is played"), FlashesOf(Desk, 1.0).Num(), 1);

			FPerihelionStrobeParameters Burning;
			Burning.Mode = EPerihelionStrobeMode::Steady;
			Burning.Intensity = 0.3;
			TestTrue(TEXT("A glow"), Desk.SetStrobes(Strobing(Burning)) == EPerihelionFlashForecast::NoneHeldBack);
		});

		It(TEXT("counts two halves of the field that flash in turn, and the heads beside them, as one room"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			for (int32 Row = 0; Row < StrobeRowCount; Row += 2)
			{
				Desk.SetStrobes(Strobing(Flashing(1.0), Row));
			}

			FlashesOf(Desk, 0.5);

			for (int32 Row = 1; Row < StrobeRowCount; Row += 2)
			{
				Desk.SetStrobes(Strobing(Flashing(1.0), Row));
			}

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(2.5)) == EPerihelionFlashForecast::SomeHeldBack);
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
		});

		It(TEXT("holds a client that switches the screens up and down ten times a second"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			TArray<double> Rises;
			double Before = Desk.Frame().Show.Screens.WallLevel;

			for (int32 Step = 0; Step < 600; ++Step)
			{
				FPerihelionShowParameters Command;
				Command.Screens.Look = EPerihelionScreenLook::Chevron;
				Command.Screens.WallLevel = Step % 6 < 3 ? 0.0 : WallLevelIndoors;
				Desk.SetShow(Command);
				Desk.Advance(Frame);
				const double Level = Desk.Frame().Show.Screens.WallLevel;

				if (Before < WallLevelIndoors / 2.0 && Level >= WallLevelIndoors / 2.0)
				{
					Rises.Add(Step * Frame);
				}

				Before = Level;
			}

			TestLimited(TEXT("The screens"), Rises);
		});

		It(TEXT("holds a client that switches the pixel lines on and off ten times a second, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			TArray<double> Rises;
			double Before = 0.0;
			bool bIsLimited = false;

			for (int32 Step = 0; Step < 600; ++Step)
			{
				if (Step % 3 == 0)
				{
					FPerihelionPixelLineParameters Parameters;
					Parameters.Level = Step % 6 == 0 ? 1.0 : 0.0;
					Parameters.Color = FPerihelionColor::Hard(FLinearColor::White);
					Parameters.Source = EPerihelionPixelLineSource::Plain;
					bIsLimited |= Desk.SetPixelLines(Drawing(Parameters)) == EPerihelionFlashForecast::SomeHeldBack;
				}

				Desk.Advance(Frame);
				const FPixelTubeState& Tube = Desk.Frame().PixelTubes[0];
				const double Level = Tube.Level * Tube.Passed;

				if (Before < 0.5 && Level >= 0.5)
				{
					Rises.Add(Step * Frame);
				}

				Before = Level;
			}

			TestTrue(TEXT("An answer"), bIsLimited);
			TestLimited(TEXT("The lines"), Rises);
		});

		It(TEXT("says so of a wave on the pixel lines alone whose light rises and falls over the whole roof more than five times in five seconds"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			FPerihelionPixelLineParameters Parameters;
			Parameters.Level = 1.0;
			Parameters.Color = FPerihelionColor::Hard(FLinearColor::White);
			Parameters.SecondColor = FPerihelionColor::Hard(FLinearColor::Black);
			Parameters.Source = EPerihelionPixelLineSource::Wave;
			Parameters.Length = 35.0;
			Parameters.Speed = 6.0;
			TestTrue(TEXT("At a sixth of a crest a second"), Desk.SetPixelLines(Drawing(Parameters)) == EPerihelionFlashForecast::NoneHeldBack);
			Desk.Advance(1.0);
			Parameters.Speed = 60.0;
			TestTrue(TEXT("At 1.7 crests a second"), Desk.SetPixelLines(Drawing(Parameters)) == EPerihelionFlashForecast::SomeHeldBack);
		});

		for (const double FramesASecond : {24.0, 30.0, 60.0, 120.0})
		{
			It(FString::Printf(TEXT("holds pictures that go dark between two of the desk's steps, on the panels and on the pixel lines, at %.0f frames a second"), FramesASecond), [this, FramesASecond]() {
				// Five of the desk's steps to a round, and a dark part shorter than one of them.
				constexpr double BetweenSteps = 0.242424;
				constexpr double WorldSeconds = 20.0;

				for (const double Beats : {BetweenSteps, 0.25})
				{
					for (const bool bIsOnLines : {false, true})
					{
						FDesk Desk;
						Desk.SetTransport(At(QuietSeconds, true));

						if (bIsOnLines)
						{
							// The lines show the picture at their own level, whatever the panels' is.
							FPerihelionPixelLineParameters Parameters;
							Parameters.Level = 1.0;
							Parameters.Source = EPerihelionPixelLineSource::Screens;
							Desk.SetPixelLines(Drawing(Parameters));
							FPerihelionShowParameters Panels;
							Panels.Screens.WallLevel = 0.0;
							Desk.SetShow(Panels);
						}

						Desk.SetScreens(DarkFor(15.0, Beats));
						Desk.AwaitForecast();
						const EPerihelionFlashForecast Forecast = Desk.State().FlashForecast;
						const TArray<double> Flashes = FlashesDrawn(Desk, FramesASecond, WorldSeconds);
						const int32 InOneSecond = MostWithin(Flashes, 1.0, 1.0 / FramesASecond);
						const int32 InFiveSeconds = MostWithin(Flashes, 5.0, 1.0 / FramesASecond);
						const FString What = FString::Printf(TEXT("Every %.6f beats on the %s: %d flashes, %d in a second, %d in five"), Beats, bIsOnLines ? TEXT("lines") : TEXT("panels"), Flashes.Num(), InOneSecond, InFiveSeconds);
						TestTrue(What, InOneSecond <= FlashLimits::MostASecond && InFiveSeconds <= FlashLimits::MostInFiveSeconds);
						TestTrue(What + TEXT(", as forecast"), Forecast == (Desk.State().FlashesHeldBack > 0 ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack));
					}
				}
			});
		}

		It(TEXT("has a frame that holds the pictures give the light it says, and lets those of the score run on in all but one in a thousand"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, true));
			Desk.SetScreens(DarkFor(15.0, 0.242424));
			int32 Held = 0;

			for (int32 Drawn = 0; Drawn < 60; ++Drawn)
			{
				Desk.Advance(Frame);
				const FShowFrame Shown = Desk.Frame();
				FShowState State = Shown.Show;
				State.Clock = Shown.PictureClock();
				Held += Shown.HeldPictureClock ? 1 : 0;
				TestTrue(FString::Printf(TEXT("Frame %d"), Drawn), ScreenUses::MeanOver(State, Shown.ScreenUses, State.Clock.Beat).Equals(Shown.Picture, 1e-5f));
			}

			TestTrue(FString::Printf(TEXT("%d frames hold them"), Held), Held > 5 && Held < 30);

			FDesk Score;
			Score.SetTransport(At(0.0, true));
			int32 HeldOfScore = 0;

			while (Score.Seconds() < 89.0)
			{
				Score.Advance(Frame);
				HeldOfScore += Score.Frame().HeldPictureClock ? 1 : 0;
			}

			TestTrue(FString::Printf(TEXT("Of the score, %d"), HeldOfScore), HeldOfScore <= 5);
		});

		It(TEXT("is not lifted by jumps of the transport or by a show that runs eight times as fast"), [this]() {
			FDesk Desk;
			TArray<double> Flashes;

			for (int32 Jump = 0; Jump < 60; ++Jump)
			{
				// Each jump lands on the drop's first hit.
				Desk.SetTransport(At(45.0, true));
				const double Now = LightOf(Desk.Frame());

				for (int32 Step = 0; Step < 12; ++Step)
				{
					Desk.Advance(Frame);
				}

				if (Now >= LitByAHit)
				{
					Flashes.Add(Jump * 12 * Frame);
				}
			}

			TestLimited(TEXT("Jumps"), Flashes);

			FDesk Fast;
			Fast.SetTransport(At(40.0, true, 8.0));
			TestLimited(TEXT("Fast"), FlashesOf(Fast, 20.0));
		});

		It(TEXT("leaves out nothing of the score, which keeps to it by itself, over the loop and across its end"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(0.0, true));

			for (int32 Step = 0; Step * Frame < 95.0; ++Step)
			{
				Desk.Advance(Frame);

				if (Desk.State().FlashesHeldBack > 0)
				{
					AddError(FString::Printf(TEXT("A flash was left out at %.2f s"), Desk.Seconds()));
					return;
				}
			}
		});
	});

	Describe(TEXT("A flash"), [this]() {
		It(TEXT("shows in the frame it falls into, however slowly the frames come"), [this]() {
			for (const double Slow : {0.064, 0.077, 0.2})
			{
				FDesk Desk;
				Desk.SetTransport(At(44.0, true));
				double Brightest = 0.0;

				while (Desk.Seconds() < 45.4)
				{
					Desk.Advance(Slow);
					Brightest = FMath::Max(Brightest, LightOf(Desk.Frame()));
				}

				TestTrue(FString::Printf(TEXT("At %.0f ms a frame the drop gives %.2f of the field"), Slow * 1000.0, Brightest), Brightest >= LitByAHit);
			}
		});

		It(TEXT("goes out by itself where the desk holds on it, and burns where a capture holds the moment"), [this]() {
			FDesk Held;
			Held.SetTransport(At(45.0, false));
			TestTrue(TEXT("Lit on the beat"), LightOf(Held.Frame()) >= LitByAHit);
			Held.Advance(0.4);
			Held.Advance(0.1);
			TestTrue(TEXT("Dark half a second later"), LightOf(Held.Frame()) < 0.2);

			FDesk Captured;
			Captured.SetTransport(At(45.02, false));
			Captured.Freeze();
			Captured.Advance(0.4);
			TestTrue(TEXT("Lit in the capture"), LightOf(Captured.Frame()) >= LitByAHit);
		});

		It(TEXT("starts with the command that programs it, runs on across a jump, and lets the field go back to the score with its channel"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			Desk.SetStrobes(Strobing(Flashing(1.0)));
			Desk.Advance(0.2);
			TestEqual(TEXT("Lit in the frame the command falls into"), Desk.Frame().Strobes[0].Flashed, 1.0);
			Desk.Advance(0.2);
			TestEqual(TEXT("Dark between its flashes"), Desk.Frame().Strobes[0].Flashed, 0.0);
			Desk.SetTransport(At(QuietSeconds + 5.25, false));
			TestEqual(TEXT("Dark right after a jump"), Desk.Frame().Strobes[0].Flashed, 0.0);
			Desk.Advance(0.4);
			Desk.Advance(0.24);
			TestEqual(TEXT("Lit a second after it began"), Desk.Frame().Strobes[0].Flashed, 1.0);
			TestTrue(TEXT("The state says who plays it"), Desk.State().StrobesSource == EPerihelionControlSource::Programmer);

			FPerihelionRelease Release;
			Release.Channels = {EPerihelionChannel::Strobes};
			Desk.Release(Release);
			Desk.Advance(Frame * 2.0);
			TestEqual(TEXT("The score's dark field"), Desk.Frame().Strobes[0].Intensity, 0.0);
			TestTrue(TEXT("The state says so"), Desk.State().StrobesSource == EPerihelionControlSource::Playback);
		});
	});

	Describe(TEXT("The pixel lines"), [this]() {
		It(TEXT("take a command on the tubes whose middles lie in its stretch, keep what it leaves out, and go back to the score with their channel"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			FPerihelionPixelLineParameters Parameters;
			Parameters.Level = 0.5;
			Desk.SetPixelLines(Drawing(Parameters, 20.0, 30.4));
			Desk.Advance(Frame * 2.0);
			const FShowFrame& Shown = Desk.Frame();

			for (const int32 Line : {0, PixelLineCount - 1})
			{
				TestEqual(TEXT("The stretch's first tube"), Shown.PixelTubes[PixelLines::PlaceIn(Line, 20)].Level, 0.5);
				TestEqual(TEXT("Its last"), Shown.PixelTubes[PixelLines::PlaceIn(Line, 29)].Level, 0.5);
				TestTrue(TEXT("The one before it"), Shown.PixelTubes[PixelLines::PlaceIn(Line, 19)].Level < 0.1);
				TestTrue(TEXT("The one after it, whose middle lies past its end"), Shown.PixelTubes[PixelLines::PlaceIn(Line, 30)].Level < 0.1);
			}

			TestTrue(TEXT("The score's runner goes on in the stretch"), Shown.PixelTubes[25].Source == EPixelLineSource::Runner);
			TestTrue(TEXT("The state says who plays them"), Desk.State().PixelLinesSource == EPerihelionControlSource::Programmer);

			FPerihelionRelease Release;
			Release.Channels = {EPerihelionChannel::PixelLines};
			Desk.Release(Release);
			Desk.Advance(Frame * 2.0);
			TestTrue(TEXT("The score's level"), Desk.Frame().PixelTubes[25].Level < 0.1);
			TestTrue(TEXT("The state says so"), Desk.State().PixelLinesSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("send a runner off with the command that programs it, on while the transport holds and across a jump, and another with the next"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			FPerihelionPixelLineParameters Parameters;
			Parameters.Source = EPerihelionPixelLineSource::Runner;
			Desk.SetPixelLines(Drawing(Parameters));
			Desk.Advance(0.5);
			TestEqual(TEXT("Half a second on its way"), Desk.Frame().PixelTubes[0].SinceStart, 0.5, 0.03);
			Desk.SetTransport(At(QuietSeconds + 5.0, false));
			Desk.Advance(0.5);
			TestEqual(TEXT("A second after a jump"), Desk.Frame().PixelTubes[0].SinceStart, 1.0, 0.03);
			Desk.SetPixelLines(Drawing(Parameters));
			Desk.Advance(0.1);
			TestEqual(TEXT("Sent again"), Desk.Frame().PixelTubes[0].SinceStart, 0.1, 0.03);
		});
	});
}

#endif
