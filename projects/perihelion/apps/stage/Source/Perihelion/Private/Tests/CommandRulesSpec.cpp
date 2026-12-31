#include "Misc/AutomationTest.h"

#include <limits>

#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#include "PerihelionStage.h"
#include "Stage/CommandRules.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/ScreenLimits.h"
#include "Stage/StoredPresets.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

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
 * The screen presets it holds: none, but what a case stores.
 */
Perihelion::FScreenPresets Screens;

/**
 * The uses of the screens it holds: none, but what a case adds.
 */
TArray<FPerihelionScreenUse> ScreenUses;

/**
 * The drawings it holds: Few, of one line, which draws two pictures a texel, and Many, of twelve, which draws seven.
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
 * A command of one use of the screens.
 */
static FPerihelionScreens Using(const FPerihelionScreenUse& Use)
{
	FPerihelionScreens Command;
	Command.Uses = {Use};

	return Command;
}

/**
 * A command that stores some screen presets.
 */
static FPerihelionScreenPresets Looks(const TArray<FPerihelionScreenPreset>& Presets)
{
	FPerihelionScreenPresets Command;
	Command.Presets = Presets;

	return Command;
}

/**
 * A screen preset of a name and some layers.
 */
static FPerihelionScreenPreset Look(const TCHAR* const Name, const TArray<FPerihelionScreenLayer>& Layers)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	Preset.Layers = Layers;

	return Preset;
}

/**
 * A layer of a name that Lines draws.
 */
static FPerihelionScreenLayer Layer(const TCHAR* const Name)
{
	FPerihelionScreenLayer Layer;
	Layer.Name = Name;

	return Layer;
}

/**
 * A layer named Mark that shows a drawing.
 */
static FPerihelionScreenLayer Marking(const TCHAR* const Drawing)
{
	FPerihelionScreenLayer Mark = Layer(TEXT("Mark"));
	Mark.Generator = EPerihelionScreenGenerator::Drawing;
	Mark.Drawing = Drawing;

	return Mark;
}

/**
 * The effect that echoes a layer so many times.
 */
static TArray<FPerihelionScreenEffect> Echo(const int32 Count)
{
	FPerihelionScreenEffect Effect;
	Effect.Kind = EPerihelionScreenEffectKind::Echo;
	Effect.Count.Values = {Count};

	return {Effect};
}

/**
 * A command that stores a colour preset under each of some names.
 */
static FPerihelionColorPresets Swatches(const TArray<FString>& Names)
{
	FPerihelionColorPresets Command;

	for (const FString& Name : Names)
	{
		Command.Presets.AddDefaulted_GetRef().Name = Name;
	}

	return Command;
}

/**
 * A command that stores a drawing under each of some names.
 */
static FPerihelionScreenDrawings Texts(const TArray<FString>& Names)
{
	FPerihelionScreenDrawings Command;

	for (const FString& Name : Names)
	{
		FPerihelionScreenDrawing& Drawing = Command.Drawings.AddDefaulted_GetRef();
		Drawing.Name = Name;
		Drawing.Svg = TEXT("<svg/>");
	}

	return Command;
}

/**
 * A drawing of so many lines close to one another.
 */
static Perihelion::FScreenDrawings::FShared Strokes(const int32 Count)
{
	FString Elements;

	for (int32 Line = 0; Line < Count; ++Line)
	{
		Elements += FString::Printf(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\".2\" d=\"M4 %.2fH60\"/>"), 31.0 + 0.1 * Line);
	}

	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	return MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
}

/**
 * Stores drawings until the desk has no room for another.
 */
void FillDrawings()
{
	const Perihelion::FScreenDrawings::FShared Drawing = Strokes(1);

	while (Drawings.Num() < Perihelion::FScreenDrawings::MostStored)
	{
		Drawings.Store({.Name = FString::Printf(TEXT("d%d"), Drawings.Num()), .Drawing = Drawing});
	}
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
 * Tests that a refusal names a field and says something in its answer.
 */
void TestRefusalSays(const TOptional<Perihelion::FRefusal>& Refusal, const FString& Field, const FString& Something)
{
	if (TestTrue(FString::Printf(TEXT("%s is refused"), *Field), Refusal.IsSet()))
	{
		TestEqual(TEXT("The field"), Refusal->Field.Get(TEXT("none")), Field);
		TestTrue(FString::Printf(TEXT("\"%s\" says \"%s\""), *Refusal->Message, *Something), Refusal->Message.Contains(Something));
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
		Screens = {};
		ScreenUses.Reset();
		Drawings = {};
		Drawings.Store({.Name = TEXT("Few"), .Drawing = Strokes(1)});
		Drawings.Store({.Name = TEXT("Many"), .Drawing = Strokes(12)});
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

	Describe(TEXT("A use of the screens"), [this]() {
		It(TEXT("shows a preset the desk holds or layers of its own"), [this]() {
			Screens.Store(Look(TEXT("Tide"), {Layer(TEXT("Base"))}));
			TestTaken(TEXT("No use"), FPerihelionScreens());

			FPerihelionScreenUse Use;
			TestRefused(Using(Use), TEXT("Command.Uses[0]"), TEXT(" shows nothing: it gives a Preset or Layers."));

			Use.Preset = TEXT("TIDE");
			TestTaken(TEXT("A preset"), Using(Use));

			Use.Layers = {Layer(TEXT("Base"))};
			TestRefused(Using(Use), TEXT("Command.Uses[0].Preset"), TEXT(" is not read beside Layers: a use shows a preset or layers of its own."));

			Use.Preset.Reset();
			TestTaken(TEXT("Layers of its own"), Using(Use));

			Use.Layers.Reset();
			Use.Preset = TEXT("Storm");
			TestRefused(Using(Use), TEXT("Command.Uses[0].Preset"), TEXT(" is Storm, and the desk holds no preset of that name."));

			FPerihelionScreens Many;
			Many.Uses.SetNum(ScreenLimits::MostUses + 1);
			TestRefused(Many, TEXT("Command.Uses"), FString::Printf(TEXT(" lists %d uses; there are %d panels to cover."), ScreenLimits::MostUses + 1, ScreenLimits::MostUses));
		});

		It(TEXT("holds what a stack may, each part refused by its path, and none of its channels spread"), [this]() {
			FPerihelionScreenUse Use;
			Use.Layers = {Layer(TEXT("Base")), Layer(TEXT("BASE"))};
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[1].Name"), TEXT(" is BASE, which an entry before it has."));

			Use.Layers = {Layer(TEXT(""))};
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[0]"), TEXT(" gives no Name."));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Drawing = TEXT("Few");
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[0].Drawing"), TEXT(" is not read by the generator Lines; a layer shows a drawing with the generator Drawing."));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Level.Values = {0.0, 1.0};
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[0].Level.Values"), TEXT(" lists 2 values; a picture has one for all its panels."));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Effects = Echo(9);
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[0].Effects[0].Count.Values[0]"), TEXT(" is 9, outside 2 to 8 of the effect Echo."));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Elements.AddDefaulted();
			TestRefused(Using(Use), TEXT("Command.Uses[0].Layers[0].Elements[0]"), TEXT(" gives no Id of an element."));

			Use.Layers = {Layer(TEXT("Base"))};
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			TestRefused(Using(Use), TEXT("Command.Uses[0].Overrides[0]"), TEXT(" gives no Name."));

			Override.Name = TEXT("Base");
			Override.Mask.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Split;
			TestRefusalSays(CommandRules::RefusalOf(Using(Use), Held()), TEXT("Command.Uses[0].Overrides[0].Mask.Effects[0].Kind"), TEXT(" is Split, which works on colours or light"));

			Use.Overrides.Reset();
			Use.Surfaces = EPerihelionScreenSurfaces::Booth;
			Use.Selection.Offset = 1;
			TestRefused(Using(Use), TEXT("Command.Uses[0].Selection.Offset"), TEXT(" is 1, and the entry names 1 panels, so it picks none."));
		});

		It(TEXT("draws no more than the stage has time for, by its own layers or by a preset it overrides"), [this]() {
			FPerihelionScreenUse Use;
			Use.Layers = {Layer(TEXT("Mark"))};
			Use.Layers[0].Generator = EPerihelionScreenGenerator::Drawing;
			Use.Layers[0].Drawing = TEXT("Many");
			TestTaken(TEXT("A drawing"), Using(Use));

			Use.Layers[0].Effects = Echo(4);
			TestRefused(
				Using(Use), TEXT("Command.Uses[0].Layers"), TEXT(" draws 28 pictures a texel with its overrides, 28 of them in the layer Mark, which shows a drawing; a stack draws 24 at most. Take out the Echo of Mark, or have Mark show a simpler drawing."));

			Screens.Store(Look(TEXT("Tide"), {Layer(TEXT("A")), Layer(TEXT("B")), Layer(TEXT("C")), Layer(TEXT("D"))}));
			Use = {};
			Use.Preset = TEXT("tide");

			for (const TCHAR* const Name : {TEXT("A"), TEXT("B"), TEXT("C")})
			{
				FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
				Override.Name = Name;
				Override.Effects = Echo(8);
			}

			const TOptional<FRefusal> Refusal = CommandRules::RefusalOf(Using(Use), Held());

			if (TestTrue(TEXT("The preset under its overrides is refused"), Refusal.IsSet()))
			{
				TestEqual(TEXT("The field"), Refusal->Field.Get(TEXT("none")), FString(TEXT("Command.Uses[0].Preset")));
				TestTrue(FString::Printf(TEXT("\"%s\" names the preset"), *Refusal->Message), Refusal->Message.Contains(TEXT("draws 25 pictures a texel as this use overrides tide;")));
			}
		});
	});

	Describe(TEXT("A preset"), [this]() {
		It(TEXT("of the screens is stored with a name and a stack, while the desk has room"), [this]() {
			TestTaken(TEXT("No preset"), FPerihelionScreenPresets());
			TestTaken(TEXT("A preset"), Looks({Look(TEXT("Tide"), {Layer(TEXT("Base"))})}));
			TestRefused(Looks({Look(TEXT(""), {Layer(TEXT("Base"))})}), TEXT("Command.Presets[0]"), TEXT(" gives no Name to store it under."));
			TestRefused(Looks({Look(TEXT("Tide"), {})}), TEXT("Command.Presets[0]"), TEXT(" gives no Layers to store under Tide."));
			TestRefused(Looks({Look(TEXT("Tide"), {Layer(TEXT("Base")), Layer(TEXT("Base"))})}), TEXT("Command.Presets[0].Layers[1].Name"), TEXT(" is Base, which an entry before it has."));

			while (Screens.Num() < FScreenPresets::MostStored)
			{
				Screens.Store(Look(*FString::Printf(TEXT("p%d"), Screens.Num()), {Layer(TEXT("Base"))}));
			}

			TestTaken(TEXT("One of the full desk's own"), Looks({Look(TEXT("P0"), {Layer(TEXT("Base"))})}));
			TestRefused(Looks({Look(TEXT("P0"), {Layer(TEXT("Base"))}), Look(TEXT("Tide"), {Layer(TEXT("Base"))})}), TEXT("Command.Presets[1]"), TEXT(" is one preset more than the desk holds, 64."));
		});

		It(TEXT("of the screens draws no more than the stage has time for, by itself and in a held use that shows it"), [this]() {
			TArray<FPerihelionScreenLayer> Stack = {Layer(TEXT("A")), Layer(TEXT("B")), Layer(TEXT("C")), Layer(TEXT("D"))};
			FPerihelionScreenUse& Use = ScreenUses.AddDefaulted_GetRef();
			Use.Surfaces = EPerihelionScreenSurfaces::Rails;
			Use.Preset = TEXT("TIDE");
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			Override.Name = TEXT("D");
			Override.Effects = Echo(8);
			Stack[0].Effects = Echo(8);
			Stack[1].Effects = Echo(7);
			TestTaken(TEXT("A stack the use fills"), Looks({Look(TEXT("Tide"), Stack)}));

			Stack[1].Effects = Echo(8);
			TestTaken(TEXT("One under a name the use does not show"), Looks({Look(TEXT("Storm"), Stack)}));
			TestRefusalSays(CommandRules::RefusalOf(Looks({Look(TEXT("Tide"), Stack)}), Held()), TEXT("Command.Presets[0].Layers"), TEXT("draws 25 pictures a texel as the held use of Tide on Rails overrides it;"));

			Stack[2].Effects = Echo(8);
			TestRefusalSays(CommandRules::RefusalOf(Looks({Look(TEXT("Storm"), Stack)}), Held()), TEXT("Command.Presets[0].Layers"), TEXT("draws 25 pictures a texel as Storm;"));
		});

		It(TEXT("of a colour is stored with a name, while the desk has room"), [this]() {
			TestTaken(TEXT("No preset"), FPerihelionColorPresets());
			TestTaken(TEXT("A preset"), Swatches({TEXT("Aisle")}));
			TestRefused(Swatches({TEXT("")}), TEXT("Command.Presets[0]"), TEXT(" gives no Name to store it under."));
			TestRefusal(CommandRules::RefusalOfColorPresets({{.Name = TEXT("Aisle")}}, Held()), TEXT("Command.Presets[0]"), TEXT(" gives no Color to store under Aisle."));

			while (Colors.Num() < FColorPresets::MostStored)
			{
				FPerihelionColorPreset Preset;
				Preset.Name = FString::Printf(TEXT("p%d"), Colors.Num());
				Colors.Store(Preset);
			}

			TestTaken(TEXT("One of the full desk's own"), Swatches({TEXT("HOUSE")}));
			TestRefused(Swatches({TEXT("House"), TEXT("Aisle")}), TEXT("Command.Presets[1]"), TEXT(" is one preset more than the desk holds, 64."));
		});
	});

	Describe(TEXT("A drawing"), [this]() {
		It(TEXT("is stored with a name of its own and a text, one to four in a command, while the desk has room"), [this]() {
			TestTaken(TEXT("A drawing"), Texts({TEXT("Logo")}));
			TestTaken(TEXT("Four"), Texts({TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D")}));
			TestRefused(FPerihelionScreenDrawings(), TEXT("Command.Drawings"), TEXT(" lists 0 drawings; a command stores 1 to 4."));
			TestRefused(Texts({TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D"), TEXT("E")}), TEXT("Command.Drawings"), TEXT(" lists 5 drawings; a command stores 1 to 4."));
			TestRefused(Texts({TEXT("")}), TEXT("Command.Drawings[0]"), TEXT(" gives no Name to store it under."));
			TestRefused(Texts({TEXT("Logo"), TEXT("LOGO")}), TEXT("Command.Drawings[1].Name"), TEXT(" is LOGO, which an entry before it has."));

			FPerihelionScreenDrawings Empty = Texts({TEXT("Logo")});
			Empty.Drawings[0].Svg.Reset();
			TestRefused(Empty, TEXT("Command.Drawings[0]"), TEXT(" gives no Svg to store under Logo."));

			FillDrawings();
			TestTaken(TEXT("One of the full desk's own"), Texts({TEXT("few")}));
			TestRefused(Texts({TEXT("few"), TEXT("Logo")}), TEXT("Command.Drawings[1]"), TEXT(" is one drawing more than the desk holds, 32: remove one first."));
		});

		It(TEXT("finds no room once it is built where the desk was filled meanwhile, and the refusal says what shows the removed ones"), [this]() {
			FillDrawings();
			Screens.Store(Look(TEXT("Tide"), {Marking(TEXT("few"))}));
			FPerihelionScreenUse& Use = ScreenUses.AddDefaulted_GetRef();
			Use.Surfaces = EPerihelionScreenSurfaces::Wings;
			Use.Layers = {Marking(TEXT("Many"))};
			Drawings.Remove(TEXT("Few"));
			Drawings.Remove(TEXT("Many"));

			const TArray<FScreenDrawings::FBuilt> Logo = {{.Name = TEXT("Logo"), .Drawing = Strokes(1)}};
			const FString Why = TEXT(" is one drawing more than the desk holds, 32: remove one first. A removed one counts for as long as something shows it: Few in the preset Tide, Many in the held use on Wings.");
			TestRefusal(CommandRules::RefusalOf(Logo, Held()), TEXT("Command.Drawings[0]"), Why);
			TestRefused(Texts({TEXT("Logo")}), TEXT("Command.Drawings[0]"), Why);

			const TArray<FScreenDrawings::FBuilt> Few = {{.Name = TEXT("FEW"), .Drawing = Strokes(1)}};
			TestFalse(TEXT("One that takes a removed one's place is refused"), CommandRules::RefusalOf(Few, Held()).IsSet());
		});

		It(TEXT("is refused under a name in use where a preset or a held use that shows it would draw too much"), [this]() {
			Screens.Store(Look(TEXT("Sign"), {Marking(TEXT("few"))}));
			const TArray<FScreenDrawings::FBuilt> More = {{.Name = TEXT("Other"), .Drawing = Strokes(12)}, {.Name = TEXT("Few"), .Drawing = Strokes(12)}};
			TestFalse(TEXT("By itself it is refused"), CommandRules::RefusalOf(More, Held()).IsSet());

			FPerihelionScreenUse& Use = ScreenUses.AddDefaulted_GetRef();
			Use.Preset = TEXT("SIGN");
			Use.Surfaces = EPerihelionScreenSurfaces::Rails;
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			Override.Name = TEXT("Mark");
			Override.Effects = Echo(4);
			TestRefusalSays(CommandRules::RefusalOf(More, Held()), TEXT("Command.Drawings[1].Svg"), TEXT("28 pictures a texel with the held use on Rails, 28 of them in the layer Mark"));

			ScreenUses.Reset();
			FPerihelionScreenLayer Echoed = Marking(TEXT("few"));
			Echoed.Effects = Echo(4);
			Screens.Store(Look(TEXT("Sign"), {Echoed}));
			TestRefusalSays(CommandRules::RefusalOf(More, Held()), TEXT("Command.Drawings[1].Svg"), TEXT("with the preset Sign"));

			const TArray<FScreenDrawings::FBuilt> Simple = {{.Name = TEXT("Few"), .Drawing = Strokes(1)}};
			TestFalse(TEXT("A simple one is refused"), CommandRules::RefusalOf(Simple, Held()).IsSet());
		});
	});

	Describe(TEXT("Remote Control's guard"), [this]() {
		It(TEXT("answers what a request lays on the screens or stores as the rules answer it of its command"), [this]() {
			FPerihelionScreenUse Use;
			Use.Layers = {Layer(TEXT("Base")), Layer(TEXT("base"))};
			TestSameRefusal(TEXT("SetScreens"), Using(Use), TEXT("{\"Uses\": [{\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Lines\"}, {\"Name\": \"base\", \"Generator\": \"Lines\"}]}]}"));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Effects = Echo(9);
			TestSameRefusal(TEXT("SetScreens"), Using(Use), TEXT("{\"Uses\": [{\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Lines\", \"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [9]}}]}]}]}"));

			Use.Layers = {Layer(TEXT("Base"))};
			Use.Layers[0].Level.Values = {0.0, 1.0};
			TestSameRefusal(TEXT("SetScreens"), Using(Use), TEXT("{\"Uses\": [{\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Lines\", \"Level\": {\"Values\": [0, 1]}}]}]}"));

			Use.Layers = {Marking(TEXT("Many"))};
			Use.Layers[0].Effects = Echo(4);
			TestSameRefusal(TEXT("SetScreens"), Using(Use), TEXT("{\"Uses\": [{\"Layers\": [{\"Name\": \"Mark\", \"Generator\": \"Drawing\", \"Drawing\": \"Many\", \"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [4]}}]}]}]}"));

			TestSameRefusal(TEXT("SetScreenPresets"), Looks({Look(TEXT("Tide"), {})}), TEXT("{\"Presets\": [{\"Name\": \"Tide\"}]}"));
			TestSameRefusal(TEXT("SetColorPresets"), Swatches({TEXT("")}), TEXT("{\"Presets\": [{\"Color\": {\"R\": 1}}]}"));
			TestSameRefusal(TEXT("SetScreenDrawings"), Texts({TEXT("Logo"), TEXT("LOGO")}), TEXT("{\"Drawings\": [{\"Name\": \"Logo\", \"Svg\": \"<svg/>\"}, {\"Name\": \"LOGO\", \"Svg\": \"<svg/>\"}]}"));

			FillDrawings();
			TestSameRefusal(TEXT("SetScreenDrawings"), Texts({TEXT("Logo")}), TEXT("{\"Drawings\": [{\"Name\": \"Logo\", \"Svg\": \"<svg/>\"}]}"));
		});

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
