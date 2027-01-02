#include "Misc/AutomationTest.h"

#include "Flash.h"
#include "PixelLines.h"
#include "Score.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenUses.h"
#include "Stage/Desk.h"
#include "StrobeField.h"
#include "Tests/ScoreExamples.h"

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
 * The moments the room of a desk flashed at over a time of the world, seconds: a
 * rise past half a system's light, which the weakest of the show's hits passes.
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

	double Light = Shown.Picture.Mean().GetLuminance() * Shown.Show.Screens.WallLevel / WallLevelIndoors;

	for (int32 Line = 0; Line < PixelLineCount; ++Line)
	{
		Light += PixelLines::ShareOf(Shown, Line);
	}

	return Light;
}

/**
 * What some groups of LED panels give together in a frame, the brightest picture of the show as 1, as the limit has it.
 */
static double GroupsLightOf(const Perihelion::FShowFrame& Shown, const TConstArrayView<EPerihelionScreenSurfaces> Groups)
{
	using namespace Perihelion;

	constexpr double BrightestPicture = 1.39;
	double Light = 0.0;

	for (const EPerihelionScreenSurfaces Group : Groups)
	{
		Light += ScreenPictures::BrightnessOf(Shown.Picture.Groups[FPanelsLight::PlaceOf(Group)], Shown.Show.Screens.WallLevel) / BrightestPicture;
	}

	return Light;
}

/**
 * The moments a light flashed at that is read so many times a second, seconds: a rise by
 * a swing within the least time two flashes may stand apart, after a fall by as much.
 */
static TArray<double> FlashesIn(const TConstArrayView<double> Lights, const double ReadsASecond)
{
	using namespace Perihelion;

	TArray<double> Flashes;
	TArray<double> Recent;
	TOptional<double> Peak;
	const int32 Within = FMath::CeilToInt32(FlashLimits::LeastSeconds * ReadsASecond);

	for (int32 Read = 0; Read < Lights.Num(); ++Read)
	{
		const double Light = Lights[Read];

		if (Peak && Light <= *Peak - FFlashCount::Swing)
		{
			Peak.Reset();
			Recent.Reset();
		}

		Recent.Add(Light);
		Recent.RemoveAt(0, FMath::Max(Recent.Num() - Within, 0));

		if (Peak)
		{
			Peak = FMath::Max(*Peak, Light);
		}
		else if (Light - FMath::Min(Recent) >= FFlashCount::Swing)
		{
			Flashes.Add(Read / ReadsASecond);
			Peak = Light;
		}
	}

	return Flashes;
}

/**
 * The moments the pictures' light flashed at as a desk's frames show it at so many a second, seconds.
 */
static TArray<double> FlashesDrawn(Perihelion::FDesk& Desk, const double FramesASecond, const double WorldSeconds)
{
	TArray<double> Lights;

	for (int32 Drawn = 0; Drawn < WorldSeconds * FramesASecond; ++Drawn)
	{
		Desk.Advance(1.0 / FramesASecond);
		Lights.Add(PicturesLightOf(Desk.Frame()));
	}

	return FlashesIn(Lights, FramesASecond);
}

/**
 * A use of one layer in one colour on some of the LED panels, which moves a round in so many beats.
 */
static FPerihelionScreenUse Showing(const EPerihelionScreenSurfaces Surfaces, const EPerihelionScreenGenerator Generator, const double Beats, const FLinearColor& Color, const double Level = 1.0)
{
	FPerihelionScreenUse Use;
	Use.Surfaces = Surfaces;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Fast");
	Layer.Generator = Generator;
	Layer.Beats = Beats;
	Layer.Palette = {FPerihelionColor::Hard(Color)};
	Layer.Level = FPerihelionNumbers::Hard(Level);

	return Use;
}

/**
 * The level at which the panels beside the wall give together as much
 * light as the wall at full, both with the picture of `Blinking`.
 */
static constexpr double BesideTheWall = 0.45;

/**
 * A use that has some of the LED panels lit for one half of each tenth of a second, the first or the second.
 */
static FPerihelionScreenUse Blinking(const EPerihelionScreenSurfaces Surfaces, const double Level, const bool bIsFirstHalf)
{
	FPerihelionScreenUse Use = Showing(Surfaces, EPerihelionScreenGenerator::Gradient, 0.0, FLinearColor::White);
	FPerihelionNumbers& On = Use.Layers[0].Level;
	On.Values.Reset();
	On.Phaser.Beats = Perihelion::Score::Tempo / 60.0 / 10.0;
	On.Phaser.Phases = {bIsFirstHalf ? 0.0 : 180.0};
	On.Phaser.Steps.SetNum(2);
	On.Phaser.Steps[0].Value = Level;
	On.Phaser.Steps[0].Transition = 0.0;
	On.Phaser.Steps[1].Transition = 0.0;

	return Use;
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

		if (InOneSecond > Perihelion::FlashLimits::MostASecond || InFiveSeconds > Perihelion::FlashLimits::MostInFiveSeconds)
		{
			AddError(FString::Printf(TEXT("%s: %d flashes in a second and %d in five from %.2f s on"), What, InOneSecond, InFiveSeconds, Flashes[First]));
			return;
		}
	}
}

/**
 * The strobe field's light in a frame, at full as 1.
 */
static double StrobesLightOf(const Perihelion::FShowFrame& Shown)
{
	double Light = 0.0;

	for (const Perihelion::FStrobeState& Strobe : Shown.Strobes)
	{
		Light += Perihelion::StrobeField::ShareOf(Perihelion::StrobeField::ShownOf(Strobe));
	}

	return Light;
}

/**
 * A Lane whose Clips have some strobes each, `{}` for the whole field, flash once without a tail: the first at a
 * beat, the others so many beats after each other. Each Clip is as short as its flash unless it is given a length.
 */
static FString HitsOf(const TArray<FString>& Targets, const double Beat, const double Apart, const double Intensity = 1.0, const double Length = 0.1)
{
	using namespace Perihelion;

	TArray<FString> Clips;

	for (int32 Index = 0; Index < Targets.Num(); ++Index)
	{
		const FString Target = Targets[Index].LeftChop(1) + (Targets[Index].Len() > 2 ? TEXT(",") : TEXT(""));
		Clips.Add(ScoreExamples::ClipOf(*FString::Printf(TEXT("hit-%d-%d"), FMath::RoundToInt32(Length * 100.0), Index), Beat + Index * Apart, Length, 0.0, 0.0,
			FString::Printf(TEXT(R"("Entries":[%s"Parameters":{"Intensity":{"Intensity":%f},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05}}}])"), *Target, Intensity)));
	}

	return ScoreExamples::LaneOf(TEXT("\"Strobes\""), *FString::Printf(TEXT("hits-%d"), FMath::RoundToInt32(Length * 100.0)), Clips);
}

END_DEFINE_SPEC(FRoomLightsSpec)

void FRoomLightsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The limit on flicker"), [this]() {
		It(TEXT("plays three flashes at most in a second and eleven in five of 498 heads that are asked for 20 a second in step, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(20.0)) == EPerihelionFlashForecast::SomeHeldBack);
			TestLimited(TEXT("Held"), FlashesOf(Desk, 12.0));
			TestTrue(TEXT("The state counts what was left out"), Desk.State().FlashesHeldBack > 100);
		});

		It(TEXT("holds a phaser that snaps every head's shutter open and shut eight times a second, and says so"), [this]() {
			FPerihelionFixtures Command;

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				FPerihelionFixture& Row = Command.Fixtures.AddDefaulted_GetRef();
				Row.Group = static_cast<EPerihelionFixtureGroup>(Group);
				Row.Parameters.Dimmer = FPerihelionNumbers::Hard(1.0);
				Row.Parameters.ShutterMode = EPerihelionShutterMode::Steady;
				Row.Parameters.Shutter.Phaser.Beats = Score::Tempo / 60.0 / 8.0;
				Row.Parameters.Shutter.Phaser.Steps.SetNum(2);
				Row.Parameters.Shutter.Phaser.Steps[0].Value = 1.0;
				Row.Parameters.Shutter.Phaser.Steps[0].Transition = 0.0;
				Row.Parameters.Shutter.Phaser.Steps[1].Transition = 0.0;
			}

			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, true));

			TestTrue(TEXT("The answer"), Desk.SetFixtures(Command) == EPerihelionFlashForecast::SomeHeldBack);
			TestLimited(TEXT("What is left of it"), FlashesOf(Desk, 10.0));
			TestTrue(TEXT("The state counts what was left out"), Desk.State().FlashesHeldBack > 30);
		});

		It(TEXT("lets heads that flash at moments of their own pass, and says so"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));

			TestTrue(TEXT("The answer"), Desk.SetFixtures(HeadsStrobing(1.0, EPerihelionShutterMode::RandomStrobe)) == EPerihelionFlashForecast::NoneHeldBack);
			Desk.Advance(Frame);
			TestEqual(TEXT("Nothing left out"), Desk.State().FlashesHeldBack, 0);
		});

		It(TEXT("holds a strobe field asked for three a second to eleven in five seconds, and says so"), [this]() {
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
			TArray<double> Lights;

			for (int32 Step = 0; Step < 600; ++Step)
			{
				FPerihelionShowParameters Command;
				Command.Screens.Look = EPerihelionScreenLook::Chevron;
				Command.Screens.WallLevel = Step % 6 < 3 ? 0.0 : WallLevelIndoors;
				Desk.SetShow(Command);
				Desk.Advance(Frame);
				Lights.Add(GroupsLightOf(Desk.Frame(), {EPerihelionScreenSurfaces::Wall, EPerihelionScreenSurfaces::Wings, EPerihelionScreenSurfaces::Booth, EPerihelionScreenSurfaces::Rails, EPerihelionScreenSurfaces::Battens}));
			}

			TestLimited(TEXT("The screens"), FlashesIn(Lights, 1.0 / Frame));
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

		It(TEXT("says so of a wave on the pixel lines alone whose light rises and falls over the whole roof more than eleven times in five seconds"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			FPerihelionPixelLineParameters Parameters;
			Parameters.Level = 1.0;
			Parameters.Color = FPerihelionColor::Hard(FLinearColor::White);
			Parameters.SecondColor = FPerihelionColor::Hard(FLinearColor::Black);
			Parameters.Source = EPerihelionPixelLineSource::Wave;
			// A length the roof does not hold a whole number of, so that the light of all of it rises and falls.
			Parameters.Length = 24.0;
			Parameters.Speed = 6.0;
			TestTrue(TEXT("At a quarter of a crest a second"), Desk.SetPixelLines(Drawing(Parameters)) == EPerihelionFlashForecast::NoneHeldBack);
			Desk.Advance(1.0);
			Parameters.Speed = 60.0;
			TestTrue(TEXT("At 2.5 crests a second"), Desk.SetPixelLines(Drawing(Parameters)) == EPerihelionFlashForecast::SomeHeldBack);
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

		It(TEXT("holds the wall and all other LED panels where they flash against each other ten times a second, and says so"), [this]() {
			using enum EPerihelionScreenSurfaces;

			constexpr double ReadsASecond = 60.0;
			const EPerihelionScreenSurfaces Everywhere[] = {Wall, Wings, Booth, Rails, Battens};
			const EPerihelionScreenSurfaces Others[] = {Wings, Booth, Rails, Battens};
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, true));
			Desk.Advance(Frame);
			Desk.SetScreens({{Blinking(All, BesideTheWall, false), Blinking(Wall, 1.0, true)}});
			Desk.AwaitForecast();
			TestTrue(TEXT("The forecast"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);
			TArray<double> Asked;
			TArray<double> OnWall;
			TArray<double> OnOthers;

			for (int32 Drawn = 0; Drawn < 12.0 * ReadsASecond; ++Drawn)
			{
				Desk.Advance(1.0 / ReadsASecond);
				const FShowFrame Shown = Desk.Frame();
				Asked.Add(GroupsLightOf(Desk.Targets(), Everywhere));
				OnWall.Add(GroupsLightOf(Shown, {Wall}));
				OnOthers.Add(GroupsLightOf(Shown, Others));
			}

			TestTrue(TEXT("All panels together are asked for a light that swings by less than a flash"), FMath::Max(Asked) - FMath::Min(Asked) < 0.5 * FFlashCount::Swing);
			TestLimited(TEXT("The wall"), FlashesIn(OnWall, ReadsASecond));
			TestLimited(TEXT("The others"), FlashesIn(OnOthers, ReadsASecond));
			TestTrue(TEXT("The state counts them"), Desk.State().FlashesHeldBack > 50);
			TestTrue(TEXT("It says the screens are held"), Desk.State().bAreScreensHeldBack);
		});

		It(TEXT("holds the LED panels that flash and leaves those that burn beside them as they are"), [this]() {
			using enum EPerihelionScreenSurfaces;

			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, true));
			Desk.SetScreens({{Showing(All, EPerihelionScreenGenerator::Gradient, 0.0, FLinearColor::White, 0.5), Blinking(Wall, 1.0, true)}});
			Desk.Advance(1.0);
			const double Steady = GroupsLightOf(Desk.Frame(), {Wings, Booth, Rails, Battens});
			int32 Held = 0;

			for (int32 Drawn = 0; Drawn < 240; ++Drawn)
			{
				Desk.Advance(Frame);
				const FShowFrame Shown = Desk.Frame();
				Held += Shown.PanelsPassed[FPanelsLight::PlaceOf(Wall)] < 1.0 ? 1 : 0;
				TestEqual(FString::Printf(TEXT("Beside the wall in frame %d"), Drawn), GroupsLightOf(Shown, {Wings, Booth, Rails, Battens}), Steady, 1e-6);
			}

			TestTrue(FString::Printf(TEXT("%d frames hold the wall"), Held), Held > 40);
		});

		It(TEXT("looks no further ahead once it is told to end early"), [this]() {
			const FRoomLights Lights;
			int32 Asked = 0;
			Lights.WouldHoldBack({}, {.DeviceSeconds = FDeviceSeconds(0.0), .WorldSeconds = 1.0 / 44.0}, [&Asked](const double /*Ahead*/, FShowFrame& /*Frame*/) {
				constexpr int32 EndsAt = 3;

				return ++Asked < EndsAt;
			});
			TestEqual(TEXT("How many steps it asks for"), Asked, 3);
		});

		It(TEXT("says that the LED panels are held by what the whole frame shows of them, however its picture dims from step to step"), [this]() {
			using enum EPerihelionScreenSurfaces;

			FRoomLights Lights;
			double Clock = 0.0;
			/**
			 * Plays a step of so many seconds that asks each group of
			 * the panels for a light, the brightest picture's as 1.
			 */
			const auto Play = [&Lights, &Clock](const double Light, const double Seconds) {
				FShowFrame Asked;

				for (const EPerihelionScreenSurfaces Group : {Wall, Wings, Booth, Rails, Battens})
				{
					FLinearColor& Color = Asked.Picture.Groups[FPanelsLight::PlaceOf(Group)];
					Color = FLinearColor::White;
					Color *= static_cast<float>(Light / GroupsLightOf(Asked, {Group}));
				}

				Clock += Seconds;
				Lights.Play(Asked, {.DeviceSeconds = FDeviceSeconds(Clock), .WorldSeconds = Seconds});
			};

			// All the flashes five seconds may have, as close as they may follow each other.
			for (int32 Flash = 0; Flash < FlashLimits::MostInFiveSeconds; ++Flash)
			{
				Play(0.0, 0.17);
				Play(1.0, 0.17);
			}

			// From a light that stands, softened, the groups swell, which together would be a flash more.
			Lights.Soften(true);
			Play(0.3, 0.1);

			for (int32 Step = 0; Step < 8; ++Step)
			{
				Lights.StartFrame();
				Play(1.0, 0.1);
			}

			TestTrue(TEXT("In its swell"), Lights.AreScreensHeldBack());

			Lights.StartFrame();
			Play(1.0, 0.1);
			Play(0.45, 0.1);
			TestTrue(TEXT("Dimmed by the last step, and held below that still"), Lights.AreScreensHeldBack());

			Lights.StartFrame();
			Play(1.0, 0.1);
			Play(0.0, 0.02);
			Play(1.0, 0.8);
			TestTrue(TEXT("Dark for a step, after which it swells to less than the frame shows"), Lights.AreScreensHeldBack());

			Lights.StartFrame();
			Play(1.0, 0.02);
			Play(0.0, 0.02);
			TestFalse(TEXT("Dark in the last step, where there is nothing to hold"), Lights.AreScreensHeldBack());
		});

		It(TEXT("holds nothing back of what runs fast over a part of the room: chases, runners, sparkles and flashes that go round the wings"), [this]() {
			using enum EPerihelionScreenSurfaces;

			const FLinearColor Magenta(1.0f, 0.05f, 0.45f);
			/**
			 * A chase that lights each of the 39 panels for a sixteenth.
			 */
			const auto Chasing = [](const FLinearColor& Color, const double Level, const double First) {
				FPerihelionScreenUse Use = Showing(All, EPerihelionScreenGenerator::PanelChase, 39.0 / 4.0, Color, Level);
				Use.Layers[0].First = FPerihelionNumbers::Hard(First);
				Use.Layers[0].Second = FPerihelionNumbers::Hard(0.3);
				Use.Layers[0].Width = FPerihelionNumbers::Hard(0.0);

				return Use;
			};
			FPerihelionScreenUse Round = Showing(Wings, EPerihelionScreenGenerator::Flash, 1.0, Magenta);
			Round.PhaseAcross = 360.0;
			const TPair<const TCHAR*, FPerihelionScreenUse> OnPanels[] = {
				{TEXT("A chase of one white panel at half, across the stage"), Chasing(FLinearColor::White, 0.5, 0.0)},
				{TEXT("The same, by chance"), Chasing(FLinearColor::White, 0.5, 1.0)},
				{TEXT("A chase of one magenta panel at full"), Chasing(Magenta, 1.0, 0.0)},
				{TEXT("Columns, a round to a sixteenth"), Showing(All, EPerihelionScreenGenerator::Columns, 0.25, FLinearColor::White, 0.5)},
				{TEXT("A scanner, a round to a sixteenth"), Showing(All, EPerihelionScreenGenerator::Scanner, 0.25, FLinearColor::White, 0.5)},
				{TEXT("A field of stars at full, a round to a sixteenth"), Showing(All, EPerihelionScreenGenerator::Starfield, 0.25, FLinearColor::White)},
				{TEXT("Flashes round the wings, a round to a beat"), Round},
			};

			/**
			 * Plays what a desk was given and tests that all of it passes.
			 */
			const auto TestPasses = [this](FDesk& Desk, const TCHAR* const What) {
				Desk.AwaitForecast();
				TestTrue(FString::Printf(TEXT("%s: the forecast"), What), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);

				for (int32 Drawn = 0; Drawn < 720; ++Drawn)
				{
					Desk.Advance(Frame);
				}

				TestEqual(FString::Printf(TEXT("%s: left out"), What), Desk.State().FlashesHeldBack, 0);
			};

			for (const auto& [What, Use] : OnPanels)
			{
				FDesk Desk;
				Desk.SetTransport(At(QuietSeconds, true));
				Desk.SetScreens({{Use}});
				TestPasses(Desk, What);
			}

			FDesk Running;
			Running.SetTransport(At(QuietSeconds, false));
			FPerihelionPixelLineParameters Runner;
			Runner.Level = 1.0;
			Runner.Color = FPerihelionColor::Hard(FLinearColor::White);
			Runner.SecondColor = FPerihelionColor::Hard(FLinearColor::Black);
			Runner.Source = EPerihelionPixelLineSource::Runner;
			Runner.Length = 2.0;
			Runner.Spacing = 10.0;
			Runner.Speed = 60.0;
			Running.SetPixelLines(Drawing(Runner));
			TestPasses(Running, TEXT("Runners at 60 m/s"));

			FDesk Sparkling;
			Sparkling.SetTransport(At(QuietSeconds, false));
			FPerihelionStrobeParameters Sparkle;
			Sparkle.Intensity = 1.0;
			Sparkle.Mode = EPerihelionStrobeMode::Sparkle;
			Sparkle.Density = 0.05;
			Sparkling.SetStrobes(Strobing(Sparkle));
			TestPasses(Sparkling, TEXT("A sparkle of the strobes"));
		});

		It(TEXT("holds the pixel lines that show the wall's picture where the wall flashes against the other panels"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, true));
			Desk.Advance(Frame);
			FPerihelionPixelLineParameters Parameters;
			Parameters.Level = 1.0;
			Parameters.Source = EPerihelionPixelLineSource::Screens;
			Desk.SetPixelLines(Drawing(Parameters));
			FPerihelionShowParameters Panels;
			Panels.Screens.WallLevel = 0.0;
			Desk.SetShow(Panels);
			Desk.SetScreens({{Blinking(EPerihelionScreenSurfaces::All, BesideTheWall, false), Blinking(EPerihelionScreenSurfaces::Wall, 1.0, true)}});
			TestLimited(TEXT("The lines"), FlashesDrawn(Desk, 1.0 / Frame, 12.0));
		});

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
				TestTrue(FString::Printf(TEXT("Frame %d"), Drawn), ScreenUses::LightOver(State, Shown.ScreenUses, State.Clock.Beat).Mean().Equals(Shown.Picture.Mean(), 1e-5f));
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

		It(TEXT("without a tail stays lit until a picture has shown it, at ten pictures a second too, and no longer than its time where they come fast"), [this]() {
			/**
			 * A hit of a Score.
			 */
			struct FHit
			{
				/**
				 * What it is.
				 */
				const TCHAR* Name;

				/**
				 * The Score it is in; none for the built-in one.
				 */
				TSharedPtr<const FLoadedScore> Score;

				/**
				 * When it begins, seconds.
				 */
				double Seconds;

				/**
				 * The least light it gives, the field's at full as 1.
				 */
				double Light;
			};

			const TSharedRef<const FLoadedScore> Loaded = ScoreExamples::LoadLanes({HitsOf({TEXT("{}")}, 8.0, 0.0)});
			TArray<FHit> Hits;
			Hits.Add({TEXT("the hit of a loaded Score"), Loaded, Loaded->Music().SecondsAt(8.0), 1.0});

			// The drop's hits without a tail, and what the softest gives of the field.
			for (const double Beat : {97.0, 98.0, 104.0, 120.0})
			{
				Hits.Add({TEXT("a hit of the built-in Score"), nullptr, Beat * 60.0 / Score::Tempo, 0.5});
			}

			for (const FHit& Hit : Hits)
			{
				for (const double PicturesASecond : {10.0, 60.0})
				{
					// Where the pictures fall about the hit is the machine's.
					for (int32 Offset = 0; Offset < 10; ++Offset)
					{
						const double Picture = 1.0 / PicturesASecond;
						TUniquePtr<FDesk> Desk = Hit.Score ? MakeUnique<FDesk>(Hit.Score.ToSharedRef()) : MakeUnique<FDesk>();
						// Far enough before it that the light a jump lands in leaves room for another flash.
						Desk->SetTransport(At(Hit.Seconds - 1.5 + Picture * Offset / 10.0, true));
						int32 Lit = 0;

						while (Desk->Seconds() < Hit.Seconds + 0.3)
						{
							Desk->Advance(Picture);
							Lit += Desk->Seconds() > Hit.Seconds - 0.05 && StrobesLightOf(Desk->Frame()) >= 0.5 * Hit.Light ? 1 : 0;
						}

						const int32 Most = FMath::CeilToInt32((0.05 + 2.0 * FDesk::MechanicsStepSeconds) * PicturesASecond) + 1;

						if (Lit < 1 || Lit > Most)
						{
							AddError(FString::Printf(TEXT("%s at %.2f s lights %d pictures at %.0f a second, offset %d"), Hit.Name, Hit.Seconds, Lit, PicturesASecond, Offset));
						}
					}
				}
			}
		});

		It(TEXT("that stays lit for its picture makes no flash of several that the limit has seen one after the other"), [this]() {
			// Row after row, a tenth of a second apart and each too faint for a flash: no two are ever lit at
			// once, and a picture a fifth of a second long sees two of them, which would be one together.
			constexpr double Intensity = 0.7;
			TArray<FString> Rows[2];

			for (int32 Row = 0; Row < StrobeRowCount; ++Row)
			{
				Rows[Row % 2].Add(FString::Printf(TEXT(R"({"Row":{"Row":%d}})"), Row));
			}

			// Every other Clip plays on after its flash, and asks for its light still.
			const TSharedRef<const FLoadedScore> Chase = ScoreExamples::LoadLanes({HitsOf(Rows[0], 8.0, 0.4, Intensity, 0.39), HitsOf(Rows[1], 8.2, 0.4, Intensity)});
			const double From = Chase->Music().SecondsAt(8.0) - 0.25;

			/**
			 * The most light a picture shows of the chase at so many a second.
			 */
			const auto MostAt = [&Chase, From](const double PicturesASecond) {
				FDesk Desk(Chase);
				Desk.SetTransport(At(From, true));
				double Most = 0.0;

				while (Desk.Seconds() < From + 1.5)
				{
					Desk.Advance(1.0 / PicturesASecond);
					Most = FMath::Max(Most, StrobesLightOf(Desk.Frame()));
				}

				return Most;
			};

			const double AtOnce = MostAt(44.0);
			const double Slowly = MostAt(5.0);
			TestTrue(FString::Printf(TEXT("A row is lit, at %.3f, and two would flash"), AtOnce), AtOnce > FFlashCount::Swing / 2.0 && AtOnce < FFlashCount::Swing);
			TestTrue(FString::Printf(TEXT("A slow picture shows them, at %.3f, and is no flash"), Slowly), Slowly >= AtOnce - 1e-4 && Slowly < FFlashCount::Swing);
		});

		It(TEXT("that takes the place of other light for a moment adds nothing to a picture that shows that light too"), [this]() {
			// The wall, which gives as much as the field at full, is dark for as long as that is lit, so
			// the room is as bright in every step and the limit sees no flash.
			constexpr const TCHAR* White = TEXT(R"("Crossing":"Cut","Entries":[{"Surfaces":"Wall","Frame":"Panel","Layers":[{"Name":"White","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":1,"G":1,"B":1}],"Contrast":{"Values":[0.25]}}]}])");
			const FString Wall = ScoreExamples::LaneOf(TEXT(R"("Screens","Surfaces":"Wall")"), TEXT("wall"), {ScoreExamples::ClipOf(TEXT("before"), 0.0, 8.0, 0.0, 0.0, White), ScoreExamples::ClipOf(TEXT("after"), 8.1, 4.0, 0.0, 0.0, White)});
			FDesk Before(ScoreExamples::LoadLanes({Wall}));
			Before.SetTransport(At(3.0, false));
			const double Given = GroupsLightOf(Before.Frame(), {EPerihelionScreenSurfaces::Wall});
			const TSharedRef<const FLoadedScore> Swap = ScoreExamples::LoadLanes({Wall, HitsOf({TEXT("{}")}, 8.0, 0.0)});
			const double Seconds = Swap->Music().SecondsAt(8.0);

			/**
			 * The most light the field gives in a picture at so many a second.
			 */
			const auto MostAt = [&Swap, Seconds](const double PicturesASecond) {
				FDesk Desk(Swap);
				Desk.SetTransport(At(Seconds - 0.5, true));
				double Most = 0.0;

				while (Desk.Seconds() < Seconds + 0.5)
				{
					Desk.Advance(1.0 / PicturesASecond);
					Most = FMath::Max(Most, StrobesLightOf(Desk.Frame()));
				}

				return Most;
			};

			const double AtOnce = MostAt(44.0);
			const double Slowly = MostAt(4.0 / 0.9);
			TestTrue(FString::Printf(TEXT("The field is lit by %.3f, as much as the wall by %.3f"), AtOnce, Given), AtOnce > FFlashCount::Swing && FMath::IsNearlyEqual(AtOnce, Given, 0.5 * FFlashCount::Swing));
			TestTrue(FString::Printf(TEXT("A slow picture shows the wall, and of the field %.3f"), Slowly), Slowly < FFlashCount::Swing);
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
