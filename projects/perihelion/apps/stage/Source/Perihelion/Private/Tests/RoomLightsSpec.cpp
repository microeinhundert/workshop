#include "Misc/AutomationTest.h"

#include "HAL/IConsoleManager.h"

#include "PixelLines.h"
#include "Score.h"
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
 * The least light of the room at one of the show's own hits, a system at full as 1: a hit takes 45 % of the field.
 */
static constexpr double LitByAHit = 0.4;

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
		Head.Parameters.Dimmer = 1.0;
		Head.Parameters.Shutter = 1.0;
		Head.Parameters.ShutterMode = Mode;
		Head.Parameters.StrobeRate = Rate;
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
 * The moments the room of a desk flashed at over a time of the world, seconds: a rise past half a system's light, or
 * past another level.
 */
static TArray<double> FlashesOf(Perihelion::FDesk& Desk, const double WorldSeconds, const double Level = 0.5)
{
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

/**
 * Tests that the limit leaves out no flash of the score that plays on from a moment for a time, seconds.
 */
void TestNothingLeftOut(const double From, const double ForSeconds)
{
	Perihelion::FDesk Desk;
	Desk.SetTransport(At(From, true));

	for (int32 Step = 0; Step * Frame < ForSeconds; ++Step)
	{
		Desk.Advance(Frame);

		if (Desk.State().FlashesHeldBack > 0)
		{
			AddError(FString::Printf(TEXT("A flash was left out at %.2f s"), Desk.Seconds()));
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

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(20.0)));
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
			TestTrue(TEXT("The state counts what was left out"), Desk.State().FlashesHeldBack > 100);
		});

		It(TEXT("lets heads that flash at moments of their own pass, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestFalse(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(1.0, EPerihelionShutterMode::RandomStrobe)));
			Desk.Advance(Frame);
			TestEqual(TEXT("Nothing left out"), Desk.State().FlashesHeldBack, 0);
		});

		It(TEXT("holds a strobe field asked for three a second to five in five seconds, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetStrobes(Strobing(Flashing(3.0))));
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
		});

		It(TEXT("answers that one flash and a field that burns pass"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestFalse(TEXT("One flash"), Desk.SetStrobes(Strobing(Flashing(0.0))));
			TestEqual(TEXT("It is played"), FlashesOf(Desk, 1.0).Num(), 1);

			FPerihelionStrobeParameters Burning;
			Burning.Mode = EPerihelionStrobeMode::Steady;
			Burning.Intensity = 0.3;
			TestFalse(TEXT("A glow"), Desk.SetStrobes(Strobing(Burning)));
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

			const bool bIsLimited = Desk.SetFixtures(HeadsStrobing(2.5));

			TestTrue(TEXT("The answer"), bIsLimited);
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
		});

		It(TEXT("holds a client that switches the screens up and down ten times a second"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			TArray<double> Rises;
			double Before = 0.0;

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
					Parameters.Color = FLinearColor::White;
					Parameters.Source = EPerihelionPixelLineSource::Plain;
					bIsLimited |= Desk.SetPixelLines(Drawing(Parameters));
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
			Parameters.Color = FLinearColor::White;
			Parameters.SecondColor = FLinearColor::Black;
			Parameters.Source = EPerihelionPixelLineSource::Wave;
			Parameters.Length = 35.0;
			Parameters.Speed = 6.0;
			TestFalse(TEXT("At a sixth of a crest a second"), Desk.SetPixelLines(Drawing(Parameters)));
			Desk.Advance(1.0);
			Parameters.Speed = 60.0;
			TestTrue(TEXT("At 1.7 crests a second"), Desk.SetPixelLines(Drawing(Parameters)));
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
			TestLimited(TEXT("Fast"), FlashesOf(Fast, 20.0, LitByAHit));
		});

		It(TEXT("leaves out nothing of the score, which keeps to it by itself, over the loop and across its end"), [this]() {
			TestNothingLeftOut(0.0, 95.0);
		});

		It(TEXT("leaves out nothing of the build and the drop either where the strobe field's hits take all of its light"), [this]() {
			if (IConsoleVariable* const HitLight = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Strobes.HitLight")); TestNotNull(TEXT("The hits' variable"), HitLight))
			{
				const float Default = HitLight->GetFloat();
				HitLight->Set(1.0f, ECVF_SetByCode);
				TestNothingLeftOut(38.0, 24.0);
				HitLight->Set(Default, ECVF_SetByCode);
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
