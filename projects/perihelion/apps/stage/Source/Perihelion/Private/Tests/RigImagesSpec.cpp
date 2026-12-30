#include "Misc/AutomationTest.h"

#include "Engine/Engine.h"
#include "Engine/World.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "Light/RigLightsPart.h"
#include "PerihelionStage.h"
#include "RigLights.h"
#include "Score.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A beat at which every row that takes a breakup has it in, so a client that takes the heads' light keeps them all.
	 */
	constexpr double BreakupsIn = 50.0;

	/**
	 * A phaser that swings between two values, one pass spread over the heads of a group.
	 */
	FPerihelionNumberPhaser Between(const double Low, const double High)
	{
		FPerihelionNumberPhaser Phaser;
		Phaser.Steps.SetNum(2);
		Phaser.Steps[0].Value = Low;
		Phaser.Steps[1].Value = High;
		Phaser.Beats = 8.0;
		Phaser.Phases = {0.0, 360.0};

		return Phaser;
	}

	/**
	 * Phasers of the tilt and the colour.
	 */
	FPerihelionFixtureParameters Moving()
	{
		FPerihelionFixtureParameters Parameters;
		Parameters.Tilt.Phaser = Between(10.0, 60.0);
		Parameters.Color.Phaser.Steps.SetNum(2);
		Parameters.Color.Phaser.Steps[0].Value = FPerihelionColor::Hard(FLinearColor(1.0f, 0.1f, 0.0f));
		Parameters.Color.Phaser.Steps[1].Value = FPerihelionColor::Hard(FLinearColor(0.0f, 0.2f, 1.0f));
		Parameters.Color.Phaser.Phases = {0.0, 360.0};

		return Parameters;
	}

	/**
	 * A command that sets the same parameters on every group.
	 */
	FPerihelionFixtures OnEveryGroup(const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixtures Command;

		for (int32 Group = 0; Group < Perihelion::FixtureGroupCount; ++Group)
		{
			FPerihelionFixture& Entry = Command.Fixtures.AddDefaulted_GetRef();
			Entry.Group = static_cast<EPerihelionFixtureGroup>(Group);
			Entry.Parameters = Parameters;
		}

		return Command;
	}

	/**
	 * A command that lights the apron and the rear truss alone through one gobo, turned from head to head by an angle,
	 * degrees, the truss's heads half a step past the apron's: with an angle of a few degrees no two show one image.
	 */
	FPerihelionFixtures TurnedBy(const double Degrees)
	{
		FPerihelionFixtureParameters Dark;
		Dark.Dimmer = FPerihelionNumbers::Hard(0.0);
		FPerihelionFixtures Command = OnEveryGroup(Dark);

		for (const EPerihelionFixtureGroup Group : {EPerihelionFixtureGroup::Apron, EPerihelionFixtureGroup::RearTruss})
		{
			const bool bIsApron = Group == EPerihelionFixtureGroup::Apron;
			const double First = bIsApron ? 0.0 : Degrees / 2.0;
			const int32 Steps = Perihelion::FixtureGroupSizes[static_cast<int32>(Group)] - 1;

			FPerihelionFixture& Entry = Command.Fixtures.AddDefaulted_GetRef();
			Entry.Group = Group;
			Entry.Parameters.Dimmer = FPerihelionNumbers::Hard(1.0);
			Entry.Parameters.Shutter = FPerihelionNumbers::Hard(1.0);
			Entry.Parameters.Prism = EPerihelionPrism::None;
			Entry.Parameters.RotatingGobo = FPerihelionCounts::Hard(1);
			Entry.Parameters.RotatingGoboSpeed = FPerihelionNumbers::Hard(0.0);
			Entry.Parameters.RotatingGoboAngle.Values = {First, First + Degrees * Steps};
		}

		return Command;
	}
}

/**
 * The images the rig's heads throw, while more is asked of them than the built-in show does: that each lit head shows
 * its own, and what the stage tells where the images' atlas holds too few.
 */
BEGIN_DEFINE_SPEC(FRigImagesSpec, "Perihelion.RigImages", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * Plays the show between two beats on a desk that holds a command, and tests
 * at every frame that no lit head stands without the image its channels make.
 */
void TestImagesShow(const FPerihelionFixtures& Command, double FromBeat, double ToBeat);

/**
 * How many heads the stage's state says go without an image, a while after a command.
 */
int32 WithoutImageAfter(const FPerihelionFixtures& Command);

/**
 * The most heads the stage's state says go without an image over the next two seconds, in which the heads settle.
 */
int32 MostWithoutImage();

END_DEFINE_SPEC(FRigImagesSpec)

void FRigImagesSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("RigImagesSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("show on every head while phasers run on the dimmer, the tilt and the colour of all of them"), [this]() {
		FPerihelionFixtureParameters Parameters = Moving();
		Parameters.Dimmer.Phaser = Between(0.5, 1.0);

		TestImagesShow(OnEveryGroup(Parameters), BreakupsIn, 74.0);
	});

	It(TEXT("show on every head while phasers run on the tilt and the colour under the show's own gobos"), [this]() {
		TestImagesShow(OnEveryGroup(Moving()), 20.0, 74.0);
	});

	It(TEXT("show on every head while phasers run on their zoom too, which spreads each head's frost otherwise"), [this]() {
		FPerihelionFixtureParameters Parameters = Moving();
		Parameters.Dimmer.Phaser = Between(0.5, 1.0);
		Parameters.Zoom.Phaser = Between(8.0, 30.0);

		TestImagesShow(OnEveryGroup(Parameters), BreakupsIn, 74.0);
	});

	It(TEXT("are counted in the state where the rig holds too few, with a warning each time it runs over"), [this]() {
		constexpr int32 Lit = FixtureGroupSizes[static_cast<int32>(EFixtureGroup::Apron)] + FixtureGroupSizes[static_cast<int32>(EFixtureGroup::RearTruss)];
		constexpr double Apart = 5.0;
		AddExpectedMessagePlain(TEXT("different images at once"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);
		FPerihelionTransport Transport;
		Transport.bIsPlaying = false;
		Stage->SetTransport(Transport);

		TestEqual(TEXT("Before a command"), Stage->GetState().HeadsWithoutImage, 0);
		TestEqual(TEXT("With every head's gobo turned otherwise"), WithoutImageAfter(TurnedBy(Apart)), Lit - FixtureOptics::ImageCount);
		TestEqual(TEXT("With all turned alike"), WithoutImageAfter(TurnedBy(0.0)), 0);
		TestEqual(TEXT("With every head's turned otherwise again"), WithoutImageAfter(TurnedBy(Apart)), Lit - FixtureOptics::ImageCount);
	});

	It(TEXT("are counted as none missing at the moments and commands of the session docs/remote-control-sessions.md records"), [this]() {
		FPerihelionTransport Transport;
		Transport.Seconds = 2.8;
		Stage->SetTransport(Transport);
		TestEqual(TEXT("At the first state, 2.9 s into the show"), MostWithoutImage(), 0);

		Transport.Seconds = 16.25;
		Transport.bIsPlaying = false;
		Stage->SetTransport(Transport);
		FPerihelionShowParameters Finale;
		Finale.Clock.Act = 4;
		Stage->SetShow(Finale);
		FPerihelionFixtures Fixtures;
		FPerihelionFixture& Head = Fixtures.Fixtures.AddDefaulted_GetRef();
		Head.Group = EPerihelionFixtureGroup::Rails;
		Head.Index = 3;
		Head.Parameters.Pan = FPerihelionNumbers::Hard(30.0);
		Head.Parameters.Tilt = FPerihelionNumbers::Hard(45.0);
		Head.Parameters.Dimmer = FPerihelionNumbers::Hard(1.0);
		Stage->SetFixtures(Fixtures);
		FPerihelionTrusses Trusses;
		FPerihelionTruss& Rail = Trusses.Rails.AddDefaulted_GetRef();
		Rail.Index = 3;
		Rail.Parameters.Height = 12.0;
		Rail.Parameters.Tilt = 10.0;
		Stage->SetTrusses(Trusses);
		TestEqual(TEXT("At the second, with every channel programmed"), MostWithoutImage(), 0);

		Stage->Release({});
		TestEqual(TEXT("At the third, with the heads released"), MostWithoutImage(), 0);

		Stage->NextAct({});
		TestEqual(TEXT("At the push, 31.25 s into the show"), Stage->GetState().Seconds, 31.25);
		TestEqual(TEXT("At the push"), MostWithoutImage(), 0);
	});

	It(TEXT("come to the heads that went without as soon as others go dark, though those heads stand still"), [this]() {
		constexpr int32 FirstOfTruss = FixtureGroupSizes[static_cast<int32>(EFixtureGroup::Apron)];
		constexpr int32 TrussHeads = FixtureGroupSizes[static_cast<int32>(EFixtureGroup::RearTruss)];
		AddExpectedMessagePlain(TEXT("different images at once"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		FPerihelionTransport Transport;
		Transport.bIsPlaying = false;
		Stage->SetTransport(Transport);
		const UPerihelionRigLightsPart* const Rig = Stage->FindComponentByClass<UPerihelionRigLightsPart>();

		if (!TestNotNull(TEXT("The rig"), Rig))
		{
			return;
		}

		WithoutImageAfter(TurnedBy(5.0));
		FPerihelionFixtures Apron;
		FPerihelionFixture& Entry = Apron.Fixtures.AddDefaulted_GetRef();
		Entry.Group = EPerihelionFixtureGroup::Apron;
		Entry.Parameters.Dimmer = FPerihelionNumbers::Hard(0.0);
		const int32 Without = WithoutImageAfter(Apron);
		int32 Plain = 0;

		for (int32 Head = FirstOfTruss; Head < FirstOfTruss + TrussHeads; ++Head)
		{
			Plain += Rig->ShownImage(Head).Tile == INDEX_NONE ? 1 : 0;
		}

		TestEqual(TEXT("Heads of the truss past the atlas"), Without, TrussHeads - FixtureOptics::ImageCount);
		TestEqual(TEXT("Heads of the truss shown as plain discs"), Plain, Without);
	});
}

void FRigImagesSpec::TestImagesShow(const FPerihelionFixtures& Command, const double FromBeat, const double ToBeat)
{
	using namespace Perihelion;

	constexpr double FramesASecond = 30.0;
	UPerihelionRigLightsPart* const Rig = Stage->FindComponentByClass<UPerihelionRigLightsPart>();

	if (!TestNotNull(TEXT("The rig"), Rig))
	{
		return;
	}

	FDesk Desk;
	FPerihelionTransport Transport;
	Transport.Seconds = FromBeat * 60.0 / Score::Tempo;
	Desk.SetTransport(Transport);
	Desk.SetFixtures(Command);
	int32 Most = 0;
	int32 Shaped = 0;
	double MostAt = 0.0;

	while (Desk.Seconds() * Score::Tempo / 60.0 < ToBeat)
	{
		Desk.Advance(1.0 / FramesASecond);
		const FShowFrame Frame = Desk.Frame();
		Rig->ShowFrame(Frame);
		int32 Without = 0;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			const FFixtureState& State = Frame.Fixtures[Head];

			if (RigLights::Output(State) >= RigLights::DarkOutput && FixtureOptics::ImageFor(State, Personalities::Profile).bIsShaped)
			{
				++Shaped;
				Without += Rig->ShownImage(Head).Tile == INDEX_NONE ? 1 : 0;
			}
		}

		if (Without > Most)
		{
			Most = Without;
			MostAt = Desk.Seconds() * Score::Tempo / 60.0;
		}
	}

	TestTrue(TEXT("Heads show images"), Shaped > 0);
	TestEqual(FString::Printf(TEXT("Heads without theirs from beat %.0f on, the most at beat %.1f"), FromBeat, MostAt), Most, 0);
}

int32 FRigImagesSpec::WithoutImageAfter(const FPerihelionFixtures& Command)
{
	constexpr float FramesASecond = 30.0f;
	// Long enough for a wheel to change its slot and its gobo to turn half round.
	constexpr int32 Frames = 300;
	Stage->SetFixtures(Command);

	for (int32 Frame = 0; Frame < Frames; ++Frame)
	{
		Stage->Tick(1.0f / FramesASecond);
	}

	return Stage->GetState().HeadsWithoutImage;
}

int32 FRigImagesSpec::MostWithoutImage()
{
	constexpr int32 FramesASecond = 30;
	int32 Most = 0;

	for (int32 Frame = 0; Frame < 2 * FramesASecond; ++Frame)
	{
		Stage->Tick(1.0f / FramesASecond);
		Most = FMath::Max(Most, Stage->GetState().HeadsWithoutImage);
	}

	return Most;
}

#endif
