#include "Misc/AutomationTest.h"

#include "FixtureColor.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "Stage/RigOrder.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The presets at the desk: several with one command, and everything that may follow one, each pointed at it by the one
 * field that names it.
 */
BEGIN_DEFINE_SPEC(FDeskPresetsSpec, "Perihelion.DeskPresets", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The colour of the preset named House, which is none of the score's.
 */
static constexpr FLinearColor House = FLinearColor(1.0f, 0.25f, 0.5f);

/**
 * The colour of the preset named Aisle.
 */
static constexpr FLinearColor Aisle = FLinearColor(0.25f, 1.0f, 0.5f);

/**
 * A moment of the second act without a cue, seconds.
 */
static constexpr double Moment = 16.25;

/**
 * Has a desk stand at the moment.
 */
static void Hold(Perihelion::FDesk& Desk)
{
	Desk.SetTransport({.Seconds = Moment, .bIsPlaying = false});
}

/**
 * A preset of a colour.
 */
static FPerihelionColorPreset Colored(const TCHAR* const Name, const FLinearColor& Color)
{
	FPerihelionColorPreset Preset;
	Preset.Name = Name;
	Preset.Color.Take(Color);

	return Preset;
}

/**
 * A screen preset of one still white layer at a level.
 */
static FPerihelionScreenPreset White(const TCHAR* const Name, const double Level)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	FPerihelionScreenLayer& Layer = Preset.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("White");
	Layer.Generator = EPerihelionScreenGenerator::Gradient;
	Layer.Beats = 0.0;
	Layer.Palette = {FPerihelionColor::Hard(FLinearColor::White)};
	Layer.Level = FPerihelionNumbers::Hard(Level);

	return Preset;
}

/**
 * The names of presets, in their order.
 */
template <typename PresetType> static FString NamesOf(const TArray<PresetType>& Presets)
{
	return FString::JoinBy(Presets, TEXT(", "), [](const PresetType& Preset) {
		return Preset.Name;
	});
}

/**
 * Whether a head's flags are what makes a colour.
 */
static bool HasFlagsOf(const Perihelion::FFixtureState& Head, const FLinearColor& Color)
{
	const Perihelion::FixtureColor::FFilters Flags = Perihelion::FixtureColor::FiltersFor(Color, Perihelion::Personalities::Profile);

	return Head.Cyan == Flags.Cyan && Head.Magenta == Flags.Magenta && Head.Yellow == Flags.Yellow;
}

/**
 * The entry that sets a group's colour and nothing else.
 */
static FPerihelionFixture ColoredGroup(const EPerihelionFixtureGroup Group, const FPerihelionColor& Color)
{
	FPerihelionFixture Entry;
	Entry.Group = Group;
	Entry.Parameters.Color = FPerihelionColors::Hard(Color);

	return Entry;
}

/**
 * The entry that sets a bank's colour and nothing else.
 */
static FPerihelionLaser ColoredBank(const EPerihelionLaserBank Bank, const FPerihelionColor& Color)
{
	FPerihelionLaser Entry;
	Entry.Bank = Bank;
	Entry.Parameters.Color = FPerihelionColors::Hard(Color);

	return Entry;
}

/**
 * Tests that every head of a group and every projector of a bank shows a colour.
 */
void TestShown(const FString& What, const Perihelion::FShowFrame& Frame, const FLinearColor& Color)
{
	using namespace Perihelion;

	for (const FRigPlace& Head : RigOrder::HeadsOf(EFixtureGroup::RearTruss))
	{
		TestTrue(FString::Printf(TEXT("%s: head %d"), *What, Head.Id), HasFlagsOf(Frame.Fixtures[Head.Id], Color));
	}

	for (const FRigPlace& Projector : RigOrder::ProjectorsOf(ELaserBank::Gaps))
	{
		TestTrue(FString::Printf(TEXT("%s: projector %d"), *What, Projector.Id), Frame.Lasers[Projector.Id].Color.Equals(Color));
	}
}

END_DEFINE_SPEC(FDeskPresetsSpec)

void FDeskPresetsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("one command"), [this]() {
		It(TEXT("stores every colour it lists, and removes every one it names, whose followers keep theirs"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetColorPresets({{Colored(TEXT("House"), House), Colored(TEXT("Aisle"), Aisle), Colored(TEXT("Gate"), FLinearColor::Blue)}});
			Desk.SetFixtures({{ColoredGroup(EPerihelionFixtureGroup::Apron, FPerihelionColor::Following(TEXT("House"))), ColoredGroup(EPerihelionFixtureGroup::BackRow, FPerihelionColor::Following(TEXT("Gate")))}});

			TestEqual(TEXT("Stored"), NamesOf(Desk.State().ColorPresets), FString(TEXT("Key, Accent, House, Aisle, Gate")));

			Desk.RemoveColorPresets({{TEXT("house"), TEXT("Gate")}});

			TestEqual(TEXT("Left"), NamesOf(Desk.State().ColorPresets), FString(TEXT("Key, Accent, Aisle")));
			TestTrue(TEXT("What followed the first"), HasFlagsOf(Desk.Targets().Fixtures[RigOrder::HeadsOf(EFixtureGroup::Apron)[0].Id], House));
			TestTrue(TEXT("What followed the last"), HasFlagsOf(Desk.Targets().Fixtures[RigOrder::HeadsOf(EFixtureGroup::BackRow)[0].Id], FLinearColor::Blue));
		});

		It(TEXT("stores every look it lists, and removes every one it names, whose uses keep their layers"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetScreenPresets({{White(TEXT("Dusk"), 0.25), White(TEXT("Noon"), 1.0), White(TEXT("Night"), 0.0)}});
			FPerihelionScreenUse Wall;
			Wall.Surfaces = EPerihelionScreenSurfaces::Wall;
			Wall.Preset = TEXT("Dusk");
			FPerihelionScreenUse Rails;
			Rails.Surfaces = EPerihelionScreenSurfaces::Rails;
			Rails.Preset = TEXT("Night");
			Desk.SetScreens({{Wall, Rails}});

			TestEqual(TEXT("Stored"), NamesOf(Desk.State().ScreenPresets), FString(TEXT("Dusk, Noon, Night")));

			const FPanelsLight Before = Desk.Targets().Picture;
			Desk.RemoveScreenPresets({{TEXT("NIGHT"), TEXT("Dusk")}});

			TestEqual(TEXT("Left"), NamesOf(Desk.State().ScreenPresets), FString(TEXT("Noon")));
			TestTrue(TEXT("The panels show what they showed"), Desk.Targets().Picture == Before);

			for (const FPerihelionScreenUseState& Held : Desk.State().Screens)
			{
				TestTrue(TEXT("Each use has its layers as its own"), Held.Use.Preset.IsEmpty() && Held.Use.Layers.Num() == 1);
			}
		});
	});

	Describe(TEXT("a stored preset"), [this]() {
		It(TEXT("is the cue's gel where the gel follows it, on the heads and the lasers the cue colours"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetColorPresets({{Colored(TEXT("House"), House)}});
			FPerihelionShowParameters Show;
			Show.Cue.Level = 1.0;
			Show.Cue.Beat = 8.0;
			Show.Cue.Cue.Gel = FPerihelionColor::Hard(FLinearColor::Black);
			Desk.SetShow(Show);
			const FShowFrame Ungelled = Desk.Targets();
			Show = {};
			Show.Cue.Cue.Gel = FPerihelionColor::Following(TEXT("House"));
			Desk.SetShow(Show);
			const FShowFrame Gelled = Desk.Targets();

			TestTrue(TEXT("The gel"), Gelled.Show.Cue.Cue.Gel.Equals(House));
			TestTrue(TEXT("A laser under the cue"), Gelled.Lasers[RigOrder::ProjectorsOf(ELaserBank::Low)[0].Id].Color.Equals(House));
			TestNotEqual(TEXT("A head's flag"), Gelled.Fixtures[RigOrder::HeadsOf(EFixtureGroup::Apron)[0].Id].Cyan, Ungelled.Fixtures[RigOrder::HeadsOf(EFixtureGroup::Apron)[0].Id].Cyan);

			Desk.SetColorPresets({{Colored(TEXT("House"), Aisle)}});

			TestTrue(TEXT("The gel in the preset's new colour"), Desk.Targets().Show.Cue.Cue.Gel.Equals(Aisle));
		});

		It(TEXT("is the palette's key or accent where one follows it, for whatever follows the key or the accent in turn"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetColorPresets({{Colored(TEXT("House"), House), Colored(TEXT("Aisle"), Aisle)}});
			FPerihelionShowParameters Show;
			Show.Palette.Primary = FPerihelionColor::Following(TEXT("House"));
			Show.Palette.Secondary = FPerihelionColor::Following(TEXT("Aisle"));
			Desk.SetShow(Show);
			Desk.SetFixtures({{ColoredGroup(EPerihelionFixtureGroup::Apron, FPerihelionColor::Following(TEXT("Key"))), ColoredGroup(EPerihelionFixtureGroup::BackRow, FPerihelionColor::Following(TEXT("Accent")))}});
			const int32 KeyHead = RigOrder::HeadsOf(EFixtureGroup::Apron)[0].Id;
			const int32 AccentHead = RigOrder::HeadsOf(EFixtureGroup::BackRow)[0].Id;
			const FShowFrame Frame = Desk.Targets();

			TestTrue(TEXT("The key"), Frame.Show.Palette.Primary.Equals(House));
			TestTrue(TEXT("The accent"), Frame.Show.Palette.Secondary.Equals(Aisle));
			TestTrue(TEXT("The score's own laser in the key"), Frame.Lasers[RigOrder::ProjectorsOf(ELaserBank::Wing)[0].Id].Color.Equals(House));
			TestTrue(TEXT("A head that follows the key"), HasFlagsOf(Frame.Fixtures[KeyHead], House));
			TestTrue(TEXT("A head that follows the accent"), HasFlagsOf(Frame.Fixtures[AccentHead], Aisle));
			TestTrue(TEXT("The key as the state tells it"), Desk.State().ColorPresets[0].Color.Linear().Equals(House, 1e-3f));

			Desk.SetColorPresets({{Colored(TEXT("House"), FLinearColor::Blue)}});

			TestTrue(TEXT("The head once the preset is another colour"), HasFlagsOf(Desk.Targets().Fixtures[KeyHead], FLinearColor::Blue));
		});

		It(TEXT("takes the place of another on a whole group, a bank and the wall by the one field that names it, and leaves their others"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetColorPresets({{Colored(TEXT("House"), House), Colored(TEXT("Aisle"), Aisle)}});
			const FPerihelionColor First = FPerihelionColor::Following(TEXT("House"));
			FPerihelionFixture Group = ColoredGroup(EPerihelionFixtureGroup::RearTruss, First);
			Group.Parameters.Dimmer = FPerihelionNumbers::Hard(0.4);
			FPerihelionLaser Bank = ColoredBank(EPerihelionLaserBank::Gaps, First);
			Bank.Parameters.Level = FPerihelionNumbers::Hard(0.3);
			FPerihelionShowParameters Show;
			Show.Screens.Primary = First;
			Show.Screens.Secondary = First;
			Desk.SetFixtures({{Group}});
			Desk.SetLasers({{Bank}});
			Desk.SetShow(Show);

			TestShown(TEXT("Before"), Desk.Targets(), House);

			const FPerihelionColor Second = FPerihelionColor::Following(TEXT("Aisle"));
			Desk.SetFixtures({{ColoredGroup(EPerihelionFixtureGroup::RearTruss, Second)}});
			Desk.SetLasers({{ColoredBank(EPerihelionLaserBank::Gaps, Second)}});
			Show = {};
			Show.Screens.Secondary = Second;
			Desk.SetShow(Show);
			const FShowFrame Frame = Desk.Targets();

			TestShown(TEXT("After"), Frame, Aisle);
			TestTrue(TEXT("The wall's secondary"), Frame.Show.Screens.Secondary.Equals(Aisle));
			TestTrue(TEXT("Its primary as it was"), Frame.Show.Screens.Primary.Equals(House));
			TestEqual(TEXT("The group's dimmer as it was"), Frame.Fixtures[RigOrder::HeadsOf(EFixtureGroup::RearTruss)[0].Id].Dimmer, 0.4);
			TestEqual(TEXT("The bank's level as it was"), Frame.Lasers[RigOrder::ProjectorsOf(ELaserBank::Gaps)[0].Id].Level, 0.3);
			TestFalse(TEXT("Another bank"), Frame.Lasers[RigOrder::ProjectorsOf(ELaserBank::Low)[0].Id].Color.Equals(Aisle));
		});

		It(TEXT("of the screens changes the panels that show it once it is stored again, without a command of theirs"), [this]() {
			FDesk Desk;
			Hold(Desk);
			Desk.SetScreenPresets({{White(TEXT("Dusk"), 0.0)}});
			FPerihelionScreenUse Use;
			Use.Preset = TEXT("Dusk");
			Desk.SetScreens({{Use}});

			TestTrue(TEXT("Dark as it was stored"), Desk.Targets().Picture.Mean().IsAlmostBlack());

			Desk.SetScreenPresets({{White(TEXT("dusk"), 1.0)}});

			FDesk Lit;
			Hold(Lit);
			Lit.SetScreenPresets({{White(TEXT("Dusk"), 1.0)}});
			Lit.SetScreens({{Use}});

			TestFalse(TEXT("Lit as it is stored again"), Desk.Targets().Picture.Mean().IsAlmostBlack());
			TestTrue(TEXT("As bright as where it was stored so from the start"), Desk.Targets().Picture == Lit.Targets().Picture);
			TestEqual(TEXT("One preset"), Desk.State().ScreenPresets.Num(), 1);
			TestEqual(TEXT("One use, which still names it"), Desk.State().Screens[0].Use.Preset, FString(TEXT("Dusk")));
		});
	});
}

#endif
