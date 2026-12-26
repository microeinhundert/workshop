#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Stage/HeldHead.h"
#include "Stage/HeldLaser.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the programmer holds of the heads' and the projectors' colours once a preset they follow is removed.
 */
BEGIN_DEFINE_SPEC(FHeldColorSpec, "Perihelion.HeldColor", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The first two places of a selection.
 */
static TArray<Perihelion::FSelectedPlace> FirstTwo()
{
	return {{.Id = 0, .Place = {.Place = 0, .Of = 2}}, {.Id = 1, .Place = {.Place = 1, .Of = 2}}};
}

/**
 * A preset named Aisle of a colour.
 */
static FPerihelionColorPreset Aisle(const FLinearColor& Color)
{
	FPerihelionColorPreset Preset;
	Preset.Name = TEXT("Aisle");
	Preset.Color.Take(Color);

	return Preset;
}

/**
 * A colour's phaser from the preset named Aisle to white.
 */
static FPerihelionColors FromAisle()
{
	FPerihelionColorStep From;
	From.Value = FPerihelionColor::Following(TEXT("Aisle"));
	From.Transition = 0.0;
	FPerihelionColorStep To;
	To.Value = FPerihelionColor::Hard(FLinearColor::White);
	To.Transition = 0.0;
	FPerihelionColors Colors;
	Colors.Phaser.Beats = 4.0;
	Colors.Phaser.Steps = {From, To};

	return Colors;
}

/**
 * The colour a projector shows at the start of its phaser with the presets of a desk.
 */
static FLinearColor ShownBy(const Perihelion::FHeldLaser& Laser, const Perihelion::FColorPresets& Presets)
{
	const Perihelion::FShowPalette Palette = Perihelion::Score::FrameAt(0.0).Show.Palette;
	Perihelion::FLaserState State;
	Laser.LayOver({.Presets = Presets, .Palette = Palette}, State);

	return State.Color;
}

END_DEFINE_SPEC(FHeldColorSpec)

void FHeldColorSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A preset that is removed"), [this]() {
		It(TEXT("leaves the phasers of a copy as they were, which a look ahead on another thread reads"), [this]() {
			FPerihelionLaserParameters Command;
			Command.Color = FromAisle();
			TArray<FHeldLaser> Held;
			Held.SetNum(2);
			FHeldLaser::Hold(Held, Command, {}, FirstTwo());
			const TArray<FHeldLaser> Copy = Held;
			FHardenedPhasers Hardened(Aisle(FLinearColor::Green));

			for (FHeldLaser& Laser : Held)
			{
				Laser.Harden(Hardened);
			}

			FColorPresets Blue;
			Blue.Store(Aisle(FLinearColor::Blue));

			for (int32 Place = 0; Place < Held.Num(); ++Place)
			{
				TestEqual(FString::Printf(TEXT("Projector %d"), Place), ShownBy(Held[Place], Blue), FLinearColor::Green);
				TestEqual(FString::Printf(TEXT("Its copy, %d"), Place), ShownBy(Copy[Place], Blue), FLinearColor::Blue);
			}
		});

		It(TEXT("copies the phaser an entry's heads share once, and none that does not name it"), [this]() {
			const TSharedPtr<const FPerihelionColorPhaser> Following = MakeShared<const FPerihelionColorPhaser>(FromAisle().Phaser);
			FPerihelionColorPreset Other = Aisle(FLinearColor::Green);
			Other.Name = TEXT("Gate");
			FHardenedPhasers Hardened(Aisle(FLinearColor::Green));
			const TSharedPtr<const FPerihelionColorPhaser> First = Hardened.Of(Following);

			TestTrue(TEXT("A copy"), First != Following);
			TestTrue(TEXT("The same for the next head"), Hardened.Of(Following) == First);
			TestTrue(TEXT("None of a phaser that does not follow it"), FHardenedPhasers(Other).Of(Following) == Following);
		});
	});
}

#endif
