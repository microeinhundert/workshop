#pragma once

#include "Containers/ArrayView.h"
#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

#include "PerihelionColorPresets.h"
#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionPixelLines.h"
#include "PerihelionScreenDrawings.h"
#include "PerihelionScreenPresets.h"
#include "PerihelionScreens.h"
#include "PerihelionShowLoad.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStrobes.h"
#include "PerihelionTrackLoad.h"
#include "PerihelionTrusses.h"
#include "Stage/Refusal.h"
#include "Stage/ScreenDrawings.h"

class UEnum;
class UStruct;

namespace Perihelion
{
	struct FStoredPresets;
}

/**
 * What the desk takes of a command, whoever gives it: the heads, projectors, strobes and pixel lines an entry
 * may name, the channels that go together, the values that fit (`CommandRanges`), and the presets, drawings
 * and uses of the screens that the desk has room and the stage has time for. The first functions decide on a
 * whole command. The others are the rules they are made of, for Remote Control's guard, which asks each as it
 * goes through a request, since only the request tells a field that was left out from one that holds what it
 * starts with. A refusal names the field by its path in the command: `Command.Fixtures[3].Parameters.Pan`.
 */
namespace Perihelion::CommandRules
{
	/**
	 * Why the desk may not take what a command programs on the show's state; none where it may.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionShowParameters& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take what a command programs on the heads.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionFixtures& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take what a command programs on the rails and flown battens.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionTrusses& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take what a command programs on the laser projectors.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionLasers& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take what a command programs on the strobes.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionStrobes& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take what a command programs on the pixel lines.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionPixelLines& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take the uses a command lays on the LED panels.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreens& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take the screen presets a command stores.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenPresets& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not take the colour presets a command stores.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionColorPresets& Command, const FStoredPresets& Presets);

	/**
	 * Why it may not have the drawings built that a command stores.
	 */
	TOptional<FRefusal> RefusalOf(const FPerihelionScreenDrawings& Command, const FStoredPresets& Presets);

	/**
	 * Why drawings that were built may not be stored, as the desk is now: it has no room for them, or a stored preset
	 * or a held use that shows one would draw more with it than the stage has time for.
	 */
	TOptional<FRefusal> RefusalOf(TConstArrayView<FScreenDrawings::FBuilt> Built, const FStoredPresets& Presets);

	/**
	 * What an entry gives that stores a preset or a drawing.
	 */
	struct FGivenEntry
	{
		/**
		 * The name to store it under; empty where it gives none.
		 */
		FString Name;

		/**
		 * Whether it gives what to store.
		 */
		bool bHasContent = false;
	};

	/**
	 * Why the uses of a command may not be taken together, though the values of each may: there are
	 * too many, or one shows a preset and layers of its own or neither, makes no stack, lays overrides
	 * over it that are refused, draws more than the stage has time for, or selects no panel.
	 */
	TOptional<FRefusal> RefusalOfScreenUses(TConstArrayView<FPerihelionScreenUse> Uses, const FStoredPresets& Presets);

	/**
	 * Why screen presets may not be stored, though the values of each may be taken: one lacks its
	 * name or its layers, the desk has no room for it, or its layers make no stack or one that
	 * draws more than the stage has time for, by itself or in a held use that shows the preset.
	 */
	TOptional<FRefusal> RefusalOfScreenPresets(TConstArrayView<FPerihelionScreenPreset> Given, const FStoredPresets& Presets);

	/**
	 * Why colour presets may not be stored: one lacks its name or its colour, or the desk has no room for it.
	 */
	TOptional<FRefusal> RefusalOfColorPresets(TConstArrayView<FGivenEntry> Entries, const FStoredPresets& Presets);

	/**
	 * Why drawings may not be built: there are none or too many, one lacks its name
	 * or its text, two have one name, or the desk has no room for them.
	 */
	TOptional<FRefusal> RefusalOfScreenDrawings(TConstArrayView<FGivenEntry> Entries, const FStoredPresets& Presets);

	/**
	 * How much a phaser or a swing lists.
	 */
	struct FGivenPhaser
	{
		/**
		 * How many steps.
		 */
		int32 Steps = 0;

		/**
		 * How many phases.
		 */
		int32 Phases = 0;
	};

	/**
	 * What a command gives a channel of a head, a projector or a picture.
	 */
	struct FGivenChannel
	{
		/**
		 * How many values; none where it gives no list of them.
		 */
		TOptional<int32> Values;

		/**
		 * Its phaser; none where it gives none.
		 */
		TOptional<FGivenPhaser> Phaser;

		/**
		 * Its swing; none where it gives none.
		 */
		TOptional<FGivenPhaser> Swing;
	};

	/**
	 * Whether a struct is what a command sets a channel of a head, a projector or a picture to.
	 */
	bool IsChannel(const UStruct* Struct);

	/**
	 * Whether a struct is a part of a picture on the screens: a layer, an override, a mask,
	 * an effect or what a layer changes on an element of its drawing. `ScreenStackRules`
	 * says what each may hold, and none of its channels is spread (`RefusalOfSpread`).
	 */
	bool IsPicturePart(const UStruct* Struct);

	/**
	 * Why a number may not stand in the field of a pattern (`CommandRanges`): it is not
	 * finite, outside the field's range, refused by its declaration, or declared nowhere. A
	 * head's index within its group is bounded by `RefusalOfPlace`, which knows the group.
	 */
	TOptional<FRefusal> RefusalOfNumber(double Number, const FString& Path, const FString& Pattern);

	/**
	 * Why a track may not be asked for, by its path: it is not named, or its score comes without the music below it.
	 */
	TOptional<FRefusal> RefusalOfTrack(const FPerihelionTrackLoad& Track, const FString& Path, const FStoredPresets& Presets);

	/**
	 * Why a list of tracks may not be asked for; what only their files tell is for the stage to find out.
	 */
	TOptional<FRefusal> RefusalOfShow(const FPerihelionShowLoad& Show, const FStoredPresets& Presets);

	/**
	 * Why a text may not stand in the field of a pattern: it is no name, no digest, no artist's name or no text of a
	 * length the field takes, or it names a preset or a drawing that the desk does not hold or that is the palette's.
	 */
	TOptional<FRefusal> RefusalOfText(const FString& Text, const FString& Path, const FString& Pattern, const FStoredPresets& Presets);

	/**
	 * Why an enum's enumerator may not be taken, by its place among
	 * them: there is none, or it is the one that only counts them.
	 */
	TOptional<FRefusal> RefusalOfEnumerator(const UEnum& Enum, int32 Index, const FString& Path);

	/**
	 * Why what a command gives a channel may not be taken: values beside a phaser, more values
	 * than a spread has, or a phaser or a swing of too few steps, too many or too many phases.
	 */
	TOptional<FRefusal> RefusalOfChannel(const FGivenChannel& Channel, const FString& Path);

	/**
	 * Why what a command gives a channel of a picture may not be taken, though
	 * a head's channel could take it: several values or phases, where a picture has one.
	 */
	TOptional<FRefusal> RefusalOfSpread(const FGivenChannel& Channel, const FString& Path);

	/**
	 * Why a colour may not be taken: it names a preset beside channels of its own.
	 */
	TOptional<FRefusal> RefusalOfColor(bool bHasPreset, bool bHasChannels, const FString& Path);

	/**
	 * Why an entry may not list so many framing blades: a head has fewer.
	 */
	TOptional<FRefusal> RefusalOfFraming(int32 Blades, const FString& EntryPath);

	/**
	 * Why an entry names no head: its index lies outside the heads of its group,
	 * or comes without a group to count in and without an id that names the head.
	 */
	TOptional<FRefusal> RefusalOfPlace(const FPerihelionFixture& Entry, const FString& EntryPath);

	/**
	 * Why an entry names no projector, or one in two ways: it gives no index, bank or gap, an index beside a bank or a
	 * gap, which the desk would pass over, or a gap column with a bank other than the gap columns', which holds none.
	 */
	TOptional<FRefusal> RefusalOfPlace(const FPerihelionLaser& Entry, bool bHasIndex, const FString& EntryPath);

	/**
	 * Why an entry names its strobes in two ways: it gives an index beside a row or a column.
	 */
	TOptional<FRefusal> RefusalOfPlace(const FPerihelionStrobe& Entry, const FString& EntryPath);

	/**
	 * Why an entry names no tube of a pixel line: its stretch holds the middle of none.
	 */
	TOptional<FRefusal> RefusalOfPlace(const FPerihelionPixelLine& Entry, const FString& EntryPath);

	/**
	 * Why an entry's selection picks none of the heads it names: its offset lies past all it
	 * counts of them. An entry that names nothing has nothing to pick from, and is taken.
	 */
	TOptional<FRefusal> RefusalOfSelection(const FPerihelionFixture& Entry, const FString& EntryPath);

	/**
	 * Why an entry's selection picks none of the projectors it names.
	 */
	TOptional<FRefusal> RefusalOfSelection(const FPerihelionLaser& Entry, const FString& EntryPath);

	/**
	 * Why the selection of a use of the screens may not be taken: it
	 * turns a panel, which has no pan or tilt, or picks none.
	 */
	TOptional<FRefusal> RefusalOfSelection(const FPerihelionScreenUse& Use, const FString& UsePath);
}
