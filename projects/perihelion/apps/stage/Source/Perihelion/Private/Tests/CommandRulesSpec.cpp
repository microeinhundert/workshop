#include "Misc/AutomationTest.h"

#include <limits>

#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#include "PerihelionStage.h"
#include "Stage/CommandRules.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/StoredPresets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the desk takes of a command and what it refuses, asked with the commands themselves; and that Remote Control's
 * guard, which asks the same rules as it goes through a request, answers the same command as JSON with the same words.
 */
BEGIN_DEFINE_SPEC(FCommandRulesSpec, "Perihelion.CommandRules", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The colour presets the desk holds: one named House.
 */
Perihelion::FColorPresets Colors;

/**
 * The screen presets it holds: none.
 */
Perihelion::FScreenPresets Screens;

/**
 * The uses of the screens it holds: none.
 */
TArray<FPerihelionScreenUse> ScreenUses;

/**
 * The drawings it holds: none.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * The drawings that are being built: none.
 */
TArray<FString> DrawingsToCome;

/**
 * What the rules know of the desk.
 */
Perihelion::FStoredPresets Held() const
{
	return {.Colors = Colors, .Screens = Screens, .ScreenUses = ScreenUses, .Drawings = Drawings, .DrawingsToCome = DrawingsToCome};
}

/**
 * A command of one entry on the heads.
 */
static FPerihelionFixtures Heads(const FPerihelionFixture& Entry)
{
	FPerihelionFixtures Command;
	Command.Fixtures = {Entry};

	return Command;
}

/**
 * A command that sets the dimmer of every head.
 */
static FPerihelionFixtures Dimming(const FPerihelionNumbers& Dimmer)
{
	FPerihelionFixture Entry;
	Entry.Parameters.Dimmer = Dimmer;

	return Heads(Entry);
}

/**
 * A command of one entry on the laser projectors.
 */
static FPerihelionLasers Projectors(const FPerihelionLaser& Entry)
{
	FPerihelionLasers Command;
	Command.Lasers = {Entry};

	return Command;
}

/**
 * A command of one entry on the strobes.
 */
static FPerihelionStrobes Strobes(const FPerihelionStrobe& Entry)
{
	FPerihelionStrobes Command;
	Command.Strobes = {Entry};

	return Command;
}

/**
 * A command of one entry on the pixel lines.
 */
static FPerihelionPixelLines Lines(const FPerihelionPixelLine& Entry)
{
	FPerihelionPixelLines Command;
	Command.Lines = {Entry};

	return Command;
}

/**
 * A command that gives the palette's first colour.
 */
static FPerihelionShowParameters Palette(const FPerihelionColor& Primary)
{
	FPerihelionShowParameters Command;
	Command.Palette.Primary = Primary;

	return Command;
}

/**
 * A phaser of so many steps and phases.
 */
static FPerihelionNumberPhaser Phaser(const int32 Steps, const int32 Phases)
{
	FPerihelionNumberPhaser Phaser;
	Phaser.Steps.SetNum(Steps);
	Phaser.Phases.SetNumZeroed(Phases);

	return Phaser;
}

/**
 * Tests that a command is taken.
 */
template <typename CommandType> void TestTaken(const TCHAR* const What, const CommandType& Command)
{
	const TOptional<Perihelion::FRefusal> Refusal = Perihelion::CommandRules::RefusalOf(Command, Held());
	TestFalse(FString::Printf(TEXT("%s is taken, refused: %s"), What, Refusal ? *Refusal->Message : TEXT("")), Refusal.IsSet());
}

/**
 * Tests that a refusal names a field and says why after its path.
 */
void TestRefusal(const TOptional<Perihelion::FRefusal>& Refusal, const FString& Field, const FString& Why)
{
	if (TestTrue(FString::Printf(TEXT("%s is refused"), *Field), Refusal.IsSet()))
	{
		TestEqual(TEXT("The field"), Refusal->Field.Get(TEXT("none")), Field);
		TestEqual(TEXT("The answer"), Refusal->Message, Field + Why);
	}
}

/**
 * Tests that a command is refused.
 */
template <typename CommandType> void TestRefused(const CommandType& Command, const FString& Field, const FString& Why)
{
	TestRefusal(Perihelion::CommandRules::RefusalOf(Command, Held()), Field, Why);
}

/**
 * Tests that the guard refuses a function's command, as JSON, as the rules refuse the command.
 */
template <typename CommandType> void TestSameRefusal(const TCHAR* const Function, const CommandType& Command, const TCHAR* const Json)
{
	TSharedPtr<FJsonObject> Parameters;
	FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(FString::Printf(TEXT("{\"Command\": %s}"), Json)), Parameters);
	const TOptional<Perihelion::FRefusal> Refusal = Perihelion::CommandRules::RefusalOf(Command, Held());

	if (TestTrue(FString::Printf(TEXT("%s parses"), Json), Parameters.IsValid()) && TestTrue(FString::Printf(TEXT("The rules refuse %s"), Json), Refusal.IsSet()))
	{
		const TOptional<Perihelion::FRefusal> OfGuard = Perihelion::RemoteControlGuard::RefusalOf(*APerihelionStage::StaticClass()->FindFunctionByName(Function), *Parameters, Held());

		if (TestTrue(FString::Printf(TEXT("The guard refuses %s"), Json), OfGuard.IsSet()))
		{
			TestEqual(TEXT("The guard's field"), OfGuard->Field.Get(TEXT("none")), Refusal->Field.Get(TEXT("none")));
			TestEqual(TEXT("The guard's answer"), OfGuard->Message, Refusal->Message);
		}
	}
}

END_DEFINE_SPEC(FCommandRulesSpec)

void FCommandRulesSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		FPerihelionColorPreset House;
		House.Name = TEXT("House");
		Colors = {};
		Colors.Store(House);
	});

	Describe(TEXT("A command"), [this]() {
		It(TEXT("is taken where it leaves everything out"), [this]() {
			TestTaken(TEXT("The show"), FPerihelionShowParameters());
			TestTaken(TEXT("No head"), FPerihelionFixtures());
			TestTaken(TEXT("A head"), Heads({}));
			TestTaken(TEXT("A projector"), Projectors({}));
			TestTaken(TEXT("A strobe"), Strobes({}));
			TestTaken(TEXT("A pixel line"), Lines({}));

			FPerihelionTrusses Trusses;
			Trusses.Rails.AddDefaulted();
			Trusses.Flown.AddDefaulted();
			TestTaken(TEXT("A rail and a batten"), Trusses);
		});

		It(TEXT("is refused by the first of its entries that is"), [this]() {
			FPerihelionLasers Command;
			Command.Lasers.SetNum(3);
			Command.Lasers[1].Index = 26;
			Command.Lasers[2].Index = 27;
			TestRefused(Command, TEXT("Command.Lasers[1].Index"), TEXT(" is 26, outside 0 to 25."));
		});
	});

	Describe(TEXT("A place"), [this]() {
		It(TEXT("is a head of the group its index counts, or the one an id names"), [this]() {
			FPerihelionFixture Entry;
			Entry.Index = 3;
			TestRefused(Heads(Entry), TEXT("Command.Fixtures[0].Index"), TEXT(" counts the heads of a group, so it comes with Group."));

			Entry.Id = 7;
			TestTaken(TEXT("An index beside an id"), Heads(Entry));

			Entry.Id.Reset();
			Entry.Group = EPerihelionFixtureGroup::BackRow;
			Entry.Index = 28;
			TestTaken(TEXT("The last head of the back row"), Heads(Entry));

			Entry.Index = 29;
			TestRefused(Heads(Entry), TEXT("Command.Fixtures[0].Index"), TEXT(" is 29, past the last head of BackRow, whose 29 heads are 0 to 28."));

			Entry.Index = -1;
			TestRefused(Heads(Entry), TEXT("Command.Fixtures[0].Index"), TEXT(" is -1, before the first head of BackRow, whose 29 heads are 0 to 28."));
		});

		It(TEXT("is a projector by its index, or by its bank and gap"), [this]() {
			FPerihelionLaser Entry;
			Entry.Gap = 3;
			TestTaken(TEXT("A gap by itself"), Projectors(Entry));

			Entry.Bank = EPerihelionLaserBank::Gaps;
			TestTaken(TEXT("A gap of the gap columns"), Projectors(Entry));

			Entry.Bank = EPerihelionLaserBank::Upper;
			TestRefused(Projectors(Entry), TEXT("Command.Lasers[0].Gap"), TEXT(" names a gap column, whose projectors are in the bank Gaps, not Upper."));

			Entry.Gap.Reset();
			Entry.Index = 3;
			TestRefused(Projectors(Entry), TEXT("Command.Lasers[0].Index"), TEXT(" is not read beside a Bank or a Gap: the entry names its projectors by one or the other."));
			TestRefusal(CommandRules::RefusalOfPlace(FPerihelionLaser(), false, TEXT("Command.Lasers[0]")), TEXT("Command.Lasers[0]"), TEXT(" names no projector: it gives an Index, a Bank or a Gap."));
		});

		It(TEXT("is a strobe by its index, or by its row and column"), [this]() {
			FPerihelionStrobe Entry;
			Entry.Row = 7;
			Entry.Column = 6;
			TestTaken(TEXT("A row and a column"), Strobes(Entry));

			Entry.Index = 55;
			TestRefused(Strobes(Entry), TEXT("Command.Strobes[0].Index"), TEXT(" is not read beside a Row or a Column: the entry names its strobes by one or the other."));

			Entry.Row.Reset();
			TestRefused(Strobes(Entry), TEXT("Command.Strobes[0].Index"), TEXT(" is not read beside a Row or a Column: the entry names its strobes by one or the other."));

			Entry.Column.Reset();
			TestTaken(TEXT("An index"), Strobes(Entry));
		});

		It(TEXT("is a stretch of a pixel line that holds the middle of a tube"), [this]() {
			FPerihelionPixelLine Entry;
			Entry.From = 10.5;
			Entry.To = 10.5;
			TestTaken(TEXT("The middle of a tube"), Lines(Entry));

			Entry.From = 10.6;
			Entry.To = 11.4;
			TestRefused(Lines(Entry), TEXT("Command.Lines[0].To"), TEXT(" ends the stretch at 11.4, and no tube has its middle between there and 10.6."));
		});
	});

	Describe(TEXT("A selection"), [this]() {
		It(TEXT("picks a head of those its entry names"), [this]() {
			FPerihelionFixture Entry;
			Entry.Group = EPerihelionFixtureGroup::Rails;
			Entry.Selection.Order = EPerihelionSelectionOrder::Lines;
			Entry.Selection.Offset = 6;
			TestTaken(TEXT("The last rail"), Heads(Entry));

			Entry.Selection.Offset = 7;
			TestRefused(Heads(Entry), TEXT("Command.Fixtures[0].Selection.Offset"), TEXT(" is 7, and the entry names 7 lines, so it picks none."));

			Entry.Group.Reset();
			TestTaken(TEXT("An entry that names no head"), Heads(Entry));
		});

		It(TEXT("picks a projector of those its entry names"), [this]() {
			FPerihelionLaser Entry;
			Entry.Bank = EPerihelionLaserBank::Wing;
			Entry.Selection.Offset = 2;
			TestRefused(Projectors(Entry), TEXT("Command.Lasers[0].Selection.Offset"), TEXT(" is 2, and the entry names 2 projectors, so it picks none."));
		});

		It(TEXT("picks a panel of those its use is on, and turns none"), [this]() {
			FPerihelionScreenUse Use;
			Use.Surfaces = EPerihelionScreenSurfaces::Booth;
			TestFalse(TEXT("The booth's panel is refused"), CommandRules::RefusalOfSelection(Use, TEXT("Command.Uses[0]")).IsSet());

			Use.Selection.Offset = 1;
			TestRefusal(CommandRules::RefusalOfSelection(Use, TEXT("Command.Uses[0]")), TEXT("Command.Uses[0].Selection.Offset"), TEXT(" is 1, and the entry names 1 panels, so it picks none."));

			Use.Selection.bIsTiltMirrored = true;
			TestRefusal(CommandRules::RefusalOfSelection(Use, TEXT("Command.Uses[0]")), TEXT("Command.Uses[0].Selection.bIsTiltMirrored"), TEXT(" turns a head or a projector: an LED panel has no pan or tilt."));

			Use.Selection.bIsPanMirrored = true;
			TestRefusal(CommandRules::RefusalOfSelection(Use, TEXT("Command.Uses[0]")), TEXT("Command.Uses[0].Selection.bIsPanMirrored"), TEXT(" turns a head or a projector: an LED panel has no pan or tilt."));
		});
	});

	Describe(TEXT("A channel"), [this]() {
		It(TEXT("takes a spread, a phaser, or a swing on either"), [this]() {
			TestTaken(TEXT("A spread"), Dimming({.Values = {0.0, 1.0}, .bIsStepped = true}));
			TestTaken(TEXT("A phaser"), Dimming({.Phaser = Phaser(16, 2)}));
			TestTaken(TEXT("A swing on a value"), Dimming({.Values = {0.5}, .Swing = Phaser(2, 0)}));
		});

		It(TEXT("takes no values beside a phaser, and no more of either than it runs through"), [this]() {
			const FString Dimmer = TEXT("Command.Fixtures[0].Parameters.Dimmer");
			TArray<double> Values;
			Values.SetNumZeroed(33);

			TestRefused(Dimming({.Values = Values}), Dimmer + TEXT(".Values"), TEXT(" lists 33 values; a spread has 32 at most."));
			TestRefused(Dimming({.Values = {1.0}, .Phaser = Phaser(2, 0)}), Dimmer + TEXT(".Phaser"), TEXT(" is not read beside Values: a channel takes values or a phaser."));
			TestRefused(Dimming({.Phaser = Phaser(1, 0)}), Dimmer + TEXT(".Phaser.Steps"), TEXT(" lists 1 steps; a phaser runs through 2 to 16."));
			TestRefused(Dimming({.Phaser = Phaser(17, 0)}), Dimmer + TEXT(".Phaser.Steps"), TEXT(" lists 17 steps; a phaser runs through 2 to 16."));
			TestRefused(Dimming({.Swing = Phaser(0, 1)}), Dimmer + TEXT(".Swing.Steps"), TEXT(" lists 0 steps; a phaser runs through 2 to 16."));
			TestRefused(Dimming({.Swing = Phaser(2, 3)}), Dimmer + TEXT(".Swing.Phases"), TEXT(" lists 3 phases; it takes the first place's and the last's."));
		});
	});

	Describe(TEXT("A value"), [this]() {
		It(TEXT("is a finite number in its field's range"), [this]() {
			const FString Dimmer = TEXT("Command.Fixtures[0].Parameters.Dimmer.Values[0]");
			TestRefused(Dimming(FPerihelionNumbers::Hard(1.5)), Dimmer, TEXT(" is 1.5, outside 0 to 1."));
			TestRefused(Dimming(FPerihelionNumbers::Hard(std::numeric_limits<double>::quiet_NaN())), Dimmer, TEXT(" is not a finite number."));
			TestRefused(Dimming(FPerihelionNumbers::Hard(std::numeric_limits<double>::infinity())), Dimmer, TEXT(" is not a finite number."));
			TestRefusal(CommandRules::RefusalOfNumber(1.0, TEXT("Command.Haze"), TEXT("SetShow.Command.Haze")), TEXT("Command.Haze"), TEXT(" has no declared range (SetShow.Command.Haze), so the stage takes none of it."));
		});

		It(TEXT("is none where the thing it is for takes none"), [this]() {
			FPerihelionTrusses Command;
			Command.Rails.AddDefaulted_GetRef().Parameters.Travel = 0.5;
			TestRefused(Command, TEXT("Command.Rails[0].Parameters.Travel"), TEXT(" is a flown batten's: a rail stands on the deck and travels nowhere."));
		});

		It(TEXT("is one of the enumerators its enum names"), [this]() {
			// The one the engine adds behind the last, which counts them.
			const int64 Added = StaticEnum<EPerihelionLaserBank>()->GetMaxEnumValue();
			FPerihelionLaser Entry;
			Entry.Bank = static_cast<EPerihelionLaserBank>(Added);
			TestRefused(Projectors(Entry), TEXT("Command.Lasers[0].Bank"), TEXT(" is no enumerator of EPerihelionLaserBank."));

			Entry.Bank = static_cast<EPerihelionLaserBank>(Added + 1);
			TestRefused(Projectors(Entry), TEXT("Command.Lasers[0].Bank"), TEXT(" is no enumerator of EPerihelionLaserBank."));
		});

		It(TEXT("is a colour by its channels or by a preset the desk holds"), [this]() {
			TestTaken(TEXT("A colour's channels"), Palette(FPerihelionColor::Hard(FLinearColor::Red)));
			TestTaken(TEXT("A preset the desk holds"), Palette(FPerihelionColor::Following(TEXT("house"))));
			TestTaken(TEXT("The palette's own"), Palette(FPerihelionColor::Following(TEXT("Accent"))));
			TestRefused(Palette(FPerihelionColor::Following(TEXT("Aisle"))), TEXT("Command.Palette.Primary.Preset"), TEXT(" is Aisle, and the desk holds no preset of that name."));
			TestRefused(Palette(FPerihelionColor::Following(TEXT("7th"))), TEXT("Command.Palette.Primary.Preset"), TEXT(" is no name: a letter, then letters, digits, spaces, - and _, 32 characters at most."));

			FPerihelionColor Both = FPerihelionColor::Following(TEXT("House"));
			Both.G = 0.5;
			TestRefused(Palette(Both), TEXT("Command.Palette.Primary.Preset"), TEXT(" is not read beside R, G or B: a colour follows a preset or gives its own channels."));
		});

		It(TEXT("is a framing blade of the four a head has"), [this]() {
			FPerihelionFixture Entry;
			Entry.Parameters.Framing.SetNum(4);
			TestTaken(TEXT("Four blades"), Heads(Entry));

			Entry.Parameters.Framing.SetNum(5);
			TestRefused(Heads(Entry), TEXT("Command.Fixtures[0].Parameters.Framing"), TEXT(" lists 5 blades; a head has 4."));
		});
	});

	Describe(TEXT("Remote Control's guard"), [this]() {
		It(TEXT("answers a place, a selection and a value of a request as the rules answer them of its command"), [this]() {
			FPerihelionFixture Head;
			Head.Group = EPerihelionFixtureGroup::BackRow;
			Head.Index = 29;
			TestSameRefusal(TEXT("SetFixtures"), Heads(Head), TEXT("{\"Fixtures\": [{\"Group\": {\"Group\": \"BackRow\"}, \"Index\": {\"Index\": 29}}]}"));

			Head.Index.Reset();
			Head.Selection.Offset = 29;
			TestSameRefusal(TEXT("SetFixtures"), Heads(Head), TEXT("{\"Fixtures\": [{\"Group\": {\"Group\": \"BackRow\"}, \"Selection\": {\"Offset\": 29}}]}"));

			FPerihelionFixture Framed;
			Framed.Parameters.Framing.SetNum(5);
			TestSameRefusal(TEXT("SetFixtures"), Heads(Framed), TEXT("{\"Fixtures\": [{\"Parameters\": {\"Framing\": [{}, {}, {}, {}, {}]}}]}"));

			FPerihelionLaser Projector;
			Projector.Bank = EPerihelionLaserBank::Upper;
			Projector.Gap = 3;
			TestSameRefusal(TEXT("SetLasers"), Projectors(Projector), TEXT("{\"Lasers\": [{\"Bank\": {\"Bank\": \"Upper\"}, \"Gap\": {\"Gap\": 3}}]}"));

			Projector.Gap.Reset();
			Projector.Selection.Offset = 25;
			TestSameRefusal(TEXT("SetLasers"), Projectors(Projector), TEXT("{\"Lasers\": [{\"Bank\": {\"Bank\": \"Upper\"}, \"Selection\": {\"Offset\": 25}}]}"));

			FPerihelionStrobe Strobe;
			Strobe.Index = 3;
			Strobe.Row = 1;
			TestSameRefusal(TEXT("SetStrobes"), Strobes(Strobe), TEXT("{\"Strobes\": [{\"Index\": {\"Index\": 3}, \"Row\": {\"Row\": 1}}]}"));

			FPerihelionPixelLine Line;
			Line.From = 87.0;
			TestSameRefusal(TEXT("SetPixelLines"), Lines(Line), TEXT("{\"Lines\": [{\"From\": {\"From\": 87}}]}"));

			TestSameRefusal(TEXT("SetFixtures"), Dimming(FPerihelionNumbers::Hard(1.5)), TEXT("{\"Fixtures\": [{\"Parameters\": {\"Dimmer\": {\"Values\": [1.5]}}}]}"));
			TestSameRefusal(TEXT("SetFixtures"), Dimming({.Phaser = Phaser(1, 0)}), TEXT("{\"Fixtures\": [{\"Parameters\": {\"Dimmer\": {\"Phaser\": {\"Steps\": [{}]}}}}]}"));
			TestSameRefusal(TEXT("SetShow"), Palette(FPerihelionColor::Following(TEXT("Aisle"))), TEXT("{\"Palette\": {\"Primary\": {\"Primary\": {\"Preset\": \"Aisle\"}}}}"));
		});
	});
}

#endif
