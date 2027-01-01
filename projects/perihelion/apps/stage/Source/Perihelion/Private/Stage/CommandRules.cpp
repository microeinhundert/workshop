#include "Stage/CommandRules.h"

#include "Algo/Transform.h"
#include "UObject/EnumProperty.h"
#include "UObject/PropertyOptional.h"
#include "UObject/UnrealType.h"

#include "Score/ShowLimits.h"
#include "Screens/WallNames.h"
#include "ShowFrame.h"
#include "Stage/CommandRanges.h"
#include "Stage/DrawingHolders.h"
#include "Stage/NamedPlaces.h"
#include "Stage/Names.h"
#include "Stage/RigOrder.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackBudget.h"
#include "Stage/ScreenStackRules.h"
#include "Stage/Selections.h"
#include "Stage/SpreadLimits.h"
#include "Stage/StoredPresets.h"

namespace Perihelion::CommandRules
{
	namespace
	{
		/**
		 * The framing blades of a head, as `FFixtureState::Framing` holds them.
		 */
		constexpr int32 FramingBladeCount = static_cast<int32>(sizeof(FFixtureState::Framing) / sizeof(FFramingBlade));

		/**
		 * Whether the desk holds what a name names. A drawing that is still being built can be removed already.
		 */
		bool IsHeld(const FString& Name, const CommandRanges::FPresetName& Bound, const FStoredPresets& Presets)
		{
			switch (Bound.Kind)
			{
				case CommandRanges::EPresetKind::Color:
					return Presets.Colors.IsStored(Name);
				case CommandRanges::EPresetKind::Screen:
					return Presets.Screens.IsStored(Name);
				case CommandRanges::EPresetKind::Drawing:
					return Presets.Drawings.IsStored(Name) || (Bound.Use == CommandRanges::EPresetUse::Removes && Presets.DrawingsToCome.ContainsByPredicate([&Name](const FString& Other) {
						return Other.Equals(Name, ESearchCase::IgnoreCase);
					}));
			}

			checkNoEntry();

			return false;
		}

		/**
		 * Why a name may not name a preset or a drawing for what its field does with it:
		 * the palette's own is stored or removed, or the desk holds none of that name.
		 */
		TOptional<FRefusal> RefusalOfPresetName(const FString& Name, const CommandRanges::FPresetName& Bound, const FString& Path, const FStoredPresets& Presets)
		{
			const bool bIsColor = Bound.Kind == CommandRanges::EPresetKind::Color;
			const bool bIsPalette = bIsColor && FColorPresets::IsPalette(Name);

			if (bIsPalette && Bound.Use != CommandRanges::EPresetUse::Follows)
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, which follows the palette: SetShow programs it."), *Name));
			}

			if (Bound.Use != CommandRanges::EPresetUse::Stores && !bIsPalette && !IsHeld(Name, Bound, Presets))
			{
				const TCHAR* const Kind = Bound.Kind == CommandRanges::EPresetKind::Drawing ? TEXT("drawing") : TEXT("preset");

				return Refused(Path, FString::Printf(TEXT(" is %s, and the desk holds no %s of that name."), *Name, Kind));
			}

			return {};
		}

		/**
		 * Why a phaser or a swing a channel gives may not be taken: it has too few steps, too many or too many phases.
		 */
		TOptional<FRefusal> RefusalOfPhaser(const TOptional<FGivenPhaser>& Phaser, const FString& Path)
		{
			if (!Phaser)
			{
				return {};
			}

			if (Phaser->Steps < SpreadLimits::FewestSteps || Phaser->Steps > SpreadLimits::MostSteps)
			{
				return Refused(Path + TEXT(".Steps"), FString::Printf(TEXT(" lists %d steps; a phaser runs through %d to %d."), Phaser->Steps, SpreadLimits::FewestSteps, SpreadLimits::MostSteps));
			}

			if (Phaser->Phases > SpreadLimits::MostPhases)
			{
				return Refused(Path + TEXT(".Phases"), FString::Printf(TEXT(" lists %d phases; it takes the first place's and the last's."), Phaser->Phases));
			}

			return {};
		}

		/**
		 * Why a selection picks nothing of what its entry names. The answer
		 * calls what is named by a word for each of them: `heads`.
		 */
		TOptional<FRefusal> RefusalOfOffset(const FPerihelionSelection& Selection, const TConstArrayView<FRigPlace> Named, const TCHAR* const Each, const FString& EntryPath)
		{
			const int32 Count = Selections::CountOf(Named, Selection.Order);

			if (Named.IsEmpty() || Selection.Offset < Count)
			{
				return {};
			}

			const FString Counted = Selection.Order == EPerihelionSelectionOrder::Heads ? FString(Each) : StaticEnum<EPerihelionSelectionOrder>()->GetNameStringByValue(static_cast<int64>(Selection.Order)).ToLower();

			return Refused(EntryPath + TEXT(".Selection.Offset"), FString::Printf(TEXT(" is %d, and the entry names %d %s, so it picks none."), Selection.Offset, Count, *Counted));
		}

		/**
		 * What a phaser of a command lists; none where it holds what it starts with, as one that was left out does.
		 */
		template <typename PhaserType> TOptional<FGivenPhaser> GivenIn(const PhaserType& Phaser)
		{
			if (Phaser.Steps.IsEmpty() && static_cast<const FPerihelionPhaser&>(Phaser) == FPerihelionPhaser())
			{
				return {};
			}

			return FGivenPhaser{.Steps = Phaser.Steps.Num(), .Phases = Phaser.Phases.Num()};
		}

		/**
		 * What a channel of a command gives.
		 */
		template <typename ChannelType> FGivenChannel GivenBy(const ChannelType& Channel)
		{
			FGivenChannel Given{.Phaser = GivenIn(Channel.Phaser)};

			if (!Channel.Values.IsEmpty())
			{
				Given.Values = Channel.Values.Num();
			}

			if constexpr (requires { Channel.Swing; })
			{
				Given.Swing = GivenIn(Channel.Swing);
			}

			return Given;
		}

		/**
		 * What a struct of a command gives that is a channel (`IsChannel`).
		 */
		FGivenChannel GivenBy(const UStruct* const Struct, const void* const Channel)
		{
			if (Struct == FPerihelionNumbers::StaticStruct())
			{
				return GivenBy(*static_cast<const FPerihelionNumbers*>(Channel));
			}

			if (Struct == FPerihelionCounts::StaticStruct())
			{
				return GivenBy(*static_cast<const FPerihelionCounts*>(Channel));
			}

			return GivenBy(*static_cast<const FPerihelionColors*>(Channel));
		}

		/**
		 * Why a part of a picture (`IsPicturePart`) may not be taken: by what
		 * it holds (`ScreenStackRules`), or since one of its channels is spread.
		 */
		TOptional<FRefusal> RefusalOfPicturePart(const UStruct& Struct, const void* const Held, const FString& Path)
		{
			TOptional<FRefusal> Refusal;

			if (&Struct == FPerihelionScreenEffect::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(*static_cast<const FPerihelionScreenEffect*>(Held), true, Path);
			}
			else if (&Struct == FPerihelionScreenDrawingElement::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(*static_cast<const FPerihelionScreenDrawingElement*>(Held), Path);
			}
			else if (&Struct == FPerihelionScreenMask::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(*static_cast<const FPerihelionScreenMask*>(Held), Path);
			}
			else if (&Struct == FPerihelionScreenOverride::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(*static_cast<const FPerihelionScreenOverride*>(Held), Path);
			}
			else
			{
				const FPerihelionScreenLayer& Layer = *static_cast<const FPerihelionScreenLayer*>(Held);
				Refusal = ScreenStackRules::RefusalOf(Layer, StaticEnum<EPerihelionScreenGenerator>()->GetNameStringByValue(static_cast<int64>(Layer.Generator)), Path);
			}

			for (TFieldIterator<FStructProperty> Field(&Struct); Field && !Refusal; ++Field)
			{
				if (IsChannel(Field->Struct))
				{
					Refusal = RefusalOfSpread(GivenBy(Field->Struct, Field->ContainerPtrToValuePtr<void>(Held)), Path + TEXT(".") + Field->GetName());
				}
			}

			return Refusal;
		}

		TOptional<FRefusal> RefusalOfField(const FProperty& Field, const void* Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets);

		/**
		 * Why a struct of a command may not be taken: one of its fields, or what they give together. A text
		 * a field starts empty with is one that was left out, which is for whoever needs it to ask after.
		 */
		TOptional<FRefusal> RefusalOfStruct(const UStruct& Struct, const void* const Held, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			for (TFieldIterator<FProperty> Field(&Struct); Field; ++Field)
			{
				const void* const Value = Field->ContainerPtrToValuePtr<void>(Held);

				if (Field->IsA<FStrProperty>() && FStrProperty::GetPropertyValue(Value).IsEmpty())
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = RefusalOfField(**Field, Value, Path + TEXT(".") + Field->GetName(), Pattern + TEXT(".") + Field->GetName(), Presets))
				{
					return Refusal;
				}
			}

			if (IsChannel(&Struct))
			{
				return RefusalOfChannel(GivenBy(&Struct, Held), Path);
			}

			if (&Struct == FPerihelionColor::StaticStruct())
			{
				const FPerihelionColor& Color = *static_cast<const FPerihelionColor*>(Held);

				return RefusalOfColor(!Color.Preset.IsEmpty(), static_cast<const FPerihelionColorValue&>(Color) != FPerihelionColorValue(), Path);
			}

			return IsPicturePart(&Struct) ? RefusalOfPicturePart(Struct, Held, Path) : TOptional<FRefusal>();
		}

		/**
		 * Why what a field of a command holds may not be taken.
		 */
		TOptional<FRefusal> RefusalOfField(const FProperty& Field, const void* const Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
			{
				return Optional->IsSet(Value) ? RefusalOfField(*Optional->GetValueProperty(), Optional->GetValuePointerForRead(Value), Path, Pattern, Presets) : TOptional<FRefusal>();
			}

			if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
			{
				FScriptArrayHelper Entries(Array, Value);

				for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
				{
					if (TOptional<FRefusal> Refusal = RefusalOfField(*Array->Inner, Entries.GetRawPtr(Entry), FString::Printf(TEXT("%s[%d]"), *Path, Entry), Pattern + TEXT("[]"), Presets))
					{
						return Refusal;
					}
				}

				return {};
			}

			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
			{
				return RefusalOfStruct(*Struct->Struct, Value, Path, Pattern, Presets);
			}

			if (const FEnumProperty* const Enum = CastField<FEnumProperty>(&Field))
			{
				return RefusalOfEnumerator(*Enum->GetEnum(), Enum->GetEnum()->GetIndexByValue(Enum->GetUnderlyingProperty()->GetSignedIntPropertyValue(Value)), Path);
			}

			if (const FNumericProperty* const Number = CastField<FNumericProperty>(&Field))
			{
				return RefusalOfNumber(Number->IsInteger() ? static_cast<double>(Number->GetSignedIntPropertyValue(Value)) : Number->GetFloatingPointPropertyValue(Value), Path, Pattern);
			}

			return Field.IsA<FStrProperty>() ? RefusalOfText(FStrProperty::GetPropertyValue(Value), Path, Pattern, Presets) : TOptional<FRefusal>();
		}

		/**
		 * Why the values of a command may not be taken, field by
		 * field; the function is the one of the stage that takes it.
		 */
		template <typename CommandType> TOptional<FRefusal> RefusalOfValues(const TCHAR* const Function, const CommandType& Command, const FStoredPresets& Presets)
		{
			return RefusalOfStruct(*CommandType::StaticStruct(), &Command, TEXT("Command"), FString(Function) + TEXT(".Command"), Presets);
		}

		/**
		 * The first refusal of a rule among the entries of a command, each by its path.
		 */
		template <typename EntriesType, typename RuleType> TOptional<FRefusal> RefusalAmong(const EntriesType& Entries, const TCHAR* const List, const RuleType& Rule)
		{
			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				if (TOptional<FRefusal> Refusal = Rule(Entries[Entry], FString::Printf(TEXT("Command.%s[%d]"), List, Entry)))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * The names some entries give, in their order.
		 */
		TArray<FString> NamesOf(const TConstArrayView<FGivenEntry> Entries)
		{
			TArray<FString> Names;
			Algo::Transform(Entries, Names, &FGivenEntry::Name);

			return Names;
		}

		/**
		 * Why an entry that stores something may not be taken: it lacks
		 * its name or what it stores, by the field that holds that.
		 */
		TOptional<FRefusal> RefusalOfEntry(const FGivenEntry& Entry, const TCHAR* const Content, const FString& Path)
		{
			if (Entry.Name.IsEmpty())
			{
				return Refused(Path, TEXT(" gives no Name to store it under."));
			}

			if (!Entry.bHasContent)
			{
				return Refused(Path, FString::Printf(TEXT(" gives no %s to store under %s."), Content, *Entry.Name));
			}

			return {};
		}

		/**
		 * Why presets may not be stored among those of their kind: an entry
		 * lacks something, or the desk would hold more of them than it can.
		 */
		template <typename PresetsType> TOptional<FRefusal> RefusalOfStoring(const TConstArrayView<FGivenEntry> Entries, const PresetsType& Presets, const TCHAR* const Content)
		{
			const TOptional<int32> Full = Presets.FirstWithoutRoom(NamesOf(Entries));

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				const FString Path = FString::Printf(TEXT("Command.Presets[%d]"), Entry);

				if (TOptional<FRefusal> Refusal = RefusalOfEntry(Entries[Entry], Content, Path))
				{
					return Refusal;
				}

				if (Full == Entry)
				{
					return Refused(Path, FString::Printf(TEXT(" is one preset more than the desk holds, %d."), PresetsType::MostStored));
				}
			}

			return {};
		}

		/**
		 * The name of the surfaces a use is on.
		 */
		FString SurfacesOf(const FPerihelionScreenUse& Use)
		{
			return StaticEnum<EPerihelionScreenSurfaces>()->GetNameStringByValue(static_cast<int64>(Use.Surfaces));
		}

		/**
		 * Why the stack of a preset may not be drawn, by itself or in a held use that shows the preset.
		 */
		TOptional<FRefusal> RefusalOfPresetPictures(const FPerihelionScreenPreset& Preset, const FString& Path, const FStoredPresets& Presets)
		{
			if (TOptional<FRefusal> Refusal = ScreenStackBudget::RefusalOf(Preset.Layers, {}, Presets.Drawings, Path, FString::Printf(TEXT(" as %s"), *Preset.Name)))
			{
				return Refusal;
			}

			for (const FPerihelionScreenUse& Use : Presets.ScreenUses)
			{
				if (!(Preset == FStringView(Use.Preset)))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = ScreenStackBudget::RefusalOf(Preset.Layers, Use, Presets.Drawings, Path, FString::Printf(TEXT(" as the held use of %s on %s overrides it"), *Preset.Name, *SurfacesOf(Use))))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * What the desk holds that shows a drawing.
		 */
		FDrawingHolders HoldersOf(const FString& Drawing, const FStoredPresets& Presets)
		{
			TArray<const FPerihelionScreenUse*> Uses;

			for (const FPerihelionScreenUse& Use : Presets.ScreenUses)
			{
				Uses.Add(&Use);
			}

			return FDrawingHolders::Of(Drawing, Presets.Screens, Uses);
		}

		/**
		 * A drawing with the stored preset or, where none does, the
		 * held use that still shows it, as an answer names them.
		 */
		FString WithHolder(const FString& Drawing, const FStoredPresets& Presets)
		{
			const FDrawingHolders Holders = HoldersOf(Drawing, Presets);

			if (!Holders.Presets.IsEmpty())
			{
				return FString::Printf(TEXT("%s in the preset %s"), *Drawing, *Holders.Presets[0]->Name);
			}

			return Holders.Uses.IsEmpty() ? Drawing : FString::Printf(TEXT("%s in the held use on %s"), *Drawing, *SurfacesOf(*Holders.Uses[0]));
		}

		/**
		 * Why the desk has no room for drawings, by their names in the order a command lists them.
		 */
		TOptional<FRefusal> RefusalOfRoom(const TConstArrayView<FString> Names, const FStoredPresets& Presets)
		{
			const TOptional<int32> Full = Presets.Drawings.FirstWithoutRoom(Names);

			if (!Full)
			{
				return {};
			}

			FString Reason = FString::Printf(TEXT(" is one drawing more than the desk holds, %d: remove one first."), FScreenDrawings::MostStored);

			if (const TArray<FString> Kept = Presets.Drawings.Kept(); !Kept.IsEmpty())
			{
				Reason += TEXT(" A removed one counts for as long as something shows it: ");
				Reason += FString::JoinBy(Kept, TEXT(", "), [&Presets](const FString& Drawing) {
					return WithHolder(Drawing, Presets);
				});
				Reason += TEXT(".");
			}

			return Refused(FString::Printf(TEXT("Command.Drawings[%d]"), *Full), Reason);
		}

		/**
		 * Why a drawing may not be stored, though it can be drawn: a stored preset or a held use that shows it would
		 * draw more with it than the stage has time for. The drawings hold it already.
		 */
		TOptional<FRefusal> RefusalOfDrawingPictures(const FString& Name, const FString& Path, const FScreenDrawings& Drawings, const FStoredPresets& Presets)
		{
			const FDrawingHolders Holders = HoldersOf(Name, Presets);

			for (const FPerihelionScreenPreset* const Preset : Holders.Presets)
			{
				if (TOptional<FRefusal> Refusal = ScreenStackBudget::RefusalOf(Preset->Layers, {}, Drawings, Path, FString::Printf(TEXT(" with the preset %s"), *Preset->Name)))
				{
					return Refusal;
				}
			}

			for (const FPerihelionScreenUse* const Use : Holders.Uses)
			{
				if (TOptional<FRefusal> Refusal = ScreenStackBudget::RefusalOf(Presets.Screens.StackOf(*Use), *Use, Drawings, Path, FString::Printf(TEXT(" with the held use on %s"), *SurfacesOf(*Use))))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why a use of the screens may not be taken: it shows a preset and layers of its own or neither, its layers
		 * make no stack, its overrides are refused, its stack draws too much, or its selection picks no panel.
		 */
		TOptional<FRefusal> RefusalOfScreenUse(const FPerihelionScreenUse& Use, const FString& Path, const FStoredPresets& Presets)
		{
			const bool bHasPreset = !Use.Preset.IsEmpty();
			const bool bHasLayers = !Use.Layers.IsEmpty();

			if (bHasPreset && bHasLayers)
			{
				return Refused(Path + TEXT(".Preset"), TEXT(" is not read beside Layers: a use shows a preset or layers of its own."));
			}

			if (!bHasPreset && !bHasLayers)
			{
				return Refused(Path, TEXT(" shows nothing: it gives a Preset or Layers."));
			}

			if (TOptional<FRefusal> Refusal = bHasLayers ? ScreenStackRules::RefusalOfStack(Use.Layers, Path) : TOptional<FRefusal>())
			{
				return Refusal;
			}

			if (TOptional<FRefusal> Refusal = ScreenStackRules::RefusalOfOverrides(Use.Overrides, Path))
			{
				return Refusal;
			}

			const FString Where = bHasLayers ? FString(TEXT(" with its overrides")) : FString::Printf(TEXT(" as this use overrides %s"), *Use.Preset);
			const TOptional<FRefusal> Refusal = ScreenStackBudget::RefusalOf(Presets.Screens.StackOf(Use), Use, Presets.Drawings, Path + (bHasLayers ? TEXT(".Layers") : TEXT(".Preset")), Where);

			return Refusal ? Refusal : RefusalOfSelection(Use, Path);
		}
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionShowParameters& Command, const FStoredPresets& Presets)
	{
		return RefusalOfValues(TEXT("SetShow"), Command, Presets);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionFixtures& Command, const FStoredPresets& Presets)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetFixtures"), Command, Presets))
		{
			return Refusal;
		}

		return RefusalAmong(Command.Fixtures, TEXT("Fixtures"), [](const FPerihelionFixture& Entry, const FString& Path) {
			TOptional<FRefusal> Refusal = RefusalOfFraming(Entry.Parameters.Framing.Num(), Path);
			Refusal = Refusal ? Refusal : RefusalOfPlace(Entry, Path);

			return Refusal ? Refusal : RefusalOfSelection(Entry, Path);
		});
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionTrusses& Command, const FStoredPresets& Presets)
	{
		return RefusalOfValues(TEXT("SetTrusses"), Command, Presets);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionLasers& Command, const FStoredPresets& Presets)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetLasers"), Command, Presets))
		{
			return Refusal;
		}

		return RefusalAmong(Command.Lasers, TEXT("Lasers"), [](const FPerihelionLaser& Entry, const FString& Path) {
			// A command does not tell an index of 0 from one left out, so beside a bank or a gap it counts as left out.
			const bool bHasIndex = Entry.Index != 0 || (!Entry.Bank && !Entry.Gap);
			const TOptional<FRefusal> Refusal = RefusalOfPlace(Entry, bHasIndex, Path);

			return Refusal ? Refusal : RefusalOfSelection(Entry, Path);
		});
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionStrobes& Command, const FStoredPresets& Presets)
	{
		const TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetStrobes"), Command, Presets);

		return Refusal ? Refusal : RefusalAmong(Command.Strobes, TEXT("Strobes"), [](const FPerihelionStrobe& Entry, const FString& Path) {
			return RefusalOfPlace(Entry, Path);
		});
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionPixelLines& Command, const FStoredPresets& Presets)
	{
		const TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetPixelLines"), Command, Presets);

		return Refusal ? Refusal : RefusalAmong(Command.Lines, TEXT("Lines"), [](const FPerihelionPixelLine& Entry, const FString& Path) {
			return RefusalOfPlace(Entry, Path);
		});
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreens& Command, const FStoredPresets& Presets)
	{
		const TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetScreens"), Command, Presets);

		return Refusal ? Refusal : RefusalOfScreenUses(Command.Uses, Presets);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenPresets& Command, const FStoredPresets& Presets)
	{
		const TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetScreenPresets"), Command, Presets);

		return Refusal ? Refusal : RefusalOfScreenPresets(Command.Presets, Presets);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionColorPresets& Command, const FStoredPresets& Presets)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetColorPresets"), Command, Presets))
		{
			return Refusal;
		}

		TArray<FGivenEntry> Entries;
		Algo::Transform(Command.Presets, Entries, [](const FPerihelionColorPreset& Preset) {
			return FGivenEntry{.Name = Preset.Name, .bHasContent = true};
		});

		return RefusalOfColorPresets(Entries, Presets);
	}

	TOptional<FRefusal> RefusalOf(const FPerihelionScreenDrawings& Command, const FStoredPresets& Presets)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfValues(TEXT("SetScreenDrawings"), Command, Presets))
		{
			return Refusal;
		}

		TArray<FGivenEntry> Entries;
		Algo::Transform(Command.Drawings, Entries, [](const FPerihelionScreenDrawing& Drawing) {
			return FGivenEntry{.Name = Drawing.Name, .bHasContent = !Drawing.Svg.IsEmpty()};
		});

		return RefusalOfScreenDrawings(Entries, Presets);
	}

	TOptional<FRefusal> RefusalOf(const TConstArrayView<FScreenDrawings::FBuilt> Built, const FStoredPresets& Presets)
	{
		TArray<FString> Names;
		FScreenDrawings Stored = Presets.Drawings;

		for (const FScreenDrawings::FBuilt& Each : Built)
		{
			Names.Add(Each.Name);
			Stored.Store(Each);
		}

		if (TOptional<FRefusal> Refusal = RefusalOfRoom(Names, Presets))
		{
			return Refusal;
		}

		for (int32 Entry = 0; Entry < Names.Num(); ++Entry)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfDrawingPictures(Names[Entry], FString::Printf(TEXT("Command.Drawings[%d].Svg"), Entry), Stored, Presets))
			{
				return Refusal;
			}
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfScreenUses(const TConstArrayView<FPerihelionScreenUse> Uses, const FStoredPresets& Presets)
	{
		if (Uses.Num() > ScreenLimits::MostUses)
		{
			return Refused(TEXT("Command.Uses"), FString::Printf(TEXT(" lists %d uses; there are %d panels to cover."), Uses.Num(), ScreenLimits::MostUses));
		}

		return RefusalAmong(Uses, TEXT("Uses"), [&Presets](const FPerihelionScreenUse& Use, const FString& Path) {
			return RefusalOfScreenUse(Use, Path, Presets);
		});
	}

	TOptional<FRefusal> RefusalOfScreenPresets(const TConstArrayView<FPerihelionScreenPreset> Given, const FStoredPresets& Presets)
	{
		TArray<FGivenEntry> Entries;
		Algo::Transform(Given, Entries, [](const FPerihelionScreenPreset& Preset) {
			return FGivenEntry{.Name = Preset.Name, .bHasContent = !Preset.Layers.IsEmpty()};
		});

		if (TOptional<FRefusal> Refusal = RefusalOfStoring(Entries, Presets.Screens, TEXT("Layers")))
		{
			return Refusal;
		}

		return RefusalAmong(Given, TEXT("Presets"), [&Presets](const FPerihelionScreenPreset& Preset, const FString& Path) {
			const TOptional<FRefusal> Refusal = ScreenStackRules::RefusalOfStack(Preset.Layers, Path);

			return Refusal ? Refusal : RefusalOfPresetPictures(Preset, Path + TEXT(".Layers"), Presets);
		});
	}

	TOptional<FRefusal> RefusalOfColorPresets(const TConstArrayView<FGivenEntry> Entries, const FStoredPresets& Presets)
	{
		return RefusalOfStoring(Entries, Presets.Colors, TEXT("Color"));
	}

	TOptional<FRefusal> RefusalOfScreenDrawings(const TConstArrayView<FGivenEntry> Entries, const FStoredPresets& Presets)
	{
		if (Entries.IsEmpty() || Entries.Num() > ScreenLimits::MostDrawings)
		{
			return Refused(TEXT("Command.Drawings"), FString::Printf(TEXT(" lists %d drawings; a command stores 1 to %d."), Entries.Num(), ScreenLimits::MostDrawings));
		}

		const TArray<FString> Names = NamesOf(Entries);

		for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
		{
			const FString Path = FString::Printf(TEXT("Command.Drawings[%d]"), Entry);

			if (TOptional<FRefusal> Refusal = RefusalOfEntry(Entries[Entry], TEXT("Svg"), Path))
			{
				return Refusal;
			}

			// An array of strings compares them without regard to case, as the desk compares names.
			if (Names.Find(Names[Entry]) < Entry)
			{
				return Refused(Path + TEXT(".Name"), FString::Printf(TEXT(" is %s, which an entry before it has."), *Names[Entry]));
			}
		}

		return RefusalOfRoom(Names, Presets);
	}

	TOptional<FRefusal> RefusalOfTrack(const FPerihelionTrackLoad& Track, const FString& Path, const FStoredPresets& Presets)
	{
		if (Track.Score && !Track.Music)
		{
			return Refused(Path + TEXT(".Music"), TEXT(" is missing: a Score lies over the music of its Track, so it comes with the music."));
		}

		// A track that is given was checked as a field; one that is left out names none.
		return RefusalOfText(Track.Track, Path + TEXT(".Track"), TEXT("LoadTrack.Command.Track"), Presets);
	}

	TOptional<FRefusal> RefusalOfShow(const FPerihelionShowLoad& Show, const FStoredPresets& Presets)
	{
		if (Show.Tracks.IsEmpty() || Show.Tracks.Num() > ShowLimits::MostTracks)
		{
			return Refused(TEXT("Command.Tracks"), FString::Printf(TEXT(" lists %d Tracks; a Show is played to 1 to %d."), Show.Tracks.Num(), ShowLimits::MostTracks));
		}

		return RefusalAmong(Show.Tracks, TEXT("Tracks"), [&Presets](const FPerihelionShowTrack& Each, const FString& Path) {
			return RefusalOfTrack({.Track = Each.Track, .Music = Each.Music, .Score = Each.Score}, Path, Presets);
		});
	}

	bool IsChannel(const UStruct* const Struct)
	{
		return Struct == FPerihelionNumbers::StaticStruct() || Struct == FPerihelionCounts::StaticStruct() || Struct == FPerihelionColors::StaticStruct();
	}

	bool IsPicturePart(const UStruct* const Struct)
	{
		return Struct == FPerihelionScreenLayer::StaticStruct() || Struct == FPerihelionScreenOverride::StaticStruct() || Struct == FPerihelionScreenMask::StaticStruct() || Struct == FPerihelionScreenEffect::StaticStruct() ||
			   Struct == FPerihelionScreenDrawingElement::StaticStruct();
	}

	TOptional<FRefusal> RefusalOfNumber(const double Number, const FString& Path, const FString& Pattern)
	{
		if (!FMath::IsFinite(Number))
		{
			return Refused(Path, TEXT(" is not a finite number."));
		}

		const CommandRanges::FDeclared* const Declared = CommandRanges::Find(Pattern);

		if (!Declared)
		{
			return Refused(Path, FString::Printf(TEXT(" has no declared range (%s), so the stage takes none of it."), *Pattern));
		}

		if (const CommandRanges::FRefused* const Refusal = Declared->Bound.TryGet<CommandRanges::FRefused>())
		{
			return Refused(Path, FString::Printf(TEXT(" is %s."), Refusal->Reason));
		}

		const CommandRanges::FRange* const Range = Declared->Bound.TryGet<CommandRanges::FRange>();

		if (Range && (Number < Range->Lowest || Number > Range->Highest))
		{
			return Refused(Path, FString::Printf(TEXT(" is %.10g, outside %.10g to %.10g."), Number, Range->Lowest, Range->Highest));
		}

		const CommandRanges::FRangeOrOff* const OrOff = Declared->Bound.TryGet<CommandRanges::FRangeOrOff>();

		if (OrOff && Number != 0.0 && (Number < OrOff->Range.Lowest || Number > OrOff->Range.Highest))
		{
			return Refused(Path, FString::Printf(TEXT(" is %.10g, neither 0 nor in %.10g to %.10g."), Number, OrOff->Range.Lowest, OrOff->Range.Highest));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfText(const FString& Text, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
	{
		const CommandRanges::FDeclared* const Declared = CommandRanges::Find(Pattern);

		if (Declared && Declared->Bound.IsType<CommandRanges::FDigest>())
		{
			return CommandRanges::FDigest::IsOne(Text) ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is no ID: %d digits, 0 to 9 and a to f."), CommandRanges::FDigest::Digits));
		}

		if (Declared && Declared->Bound.IsType<CommandRanges::FArtistName>())
		{
			const TOptional<FString> Why = WallNames::WhyNoName(Text);

			return Why ? Refused(Path, *Why) : TOptional<FRefusal>();
		}

		if (const CommandRanges::FFreeText* const Free = Declared ? Declared->Bound.TryGet<CommandRanges::FFreeText>() : nullptr)
		{
			return !Text.IsEmpty() && Text.Len() <= Free->Longest ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" holds %d characters; it takes 1 to %d."), Text.Len(), Free->Longest));
		}

		if (!Names::IsWellFormed(Text))
		{
			return Refused(Path, FString::Printf(TEXT(" is no name: a letter, then letters, digits, spaces, - and _, %d characters at most."), Names::Longest));
		}

		if (const CommandRanges::FPresetName* const Preset = Declared ? Declared->Bound.TryGet<CommandRanges::FPresetName>() : nullptr)
		{
			return RefusalOfPresetName(Text, *Preset, Path, Presets);
		}

		if (!Declared || !Declared->Bound.IsType<CommandRanges::FLayerName>())
		{
			return Refused(Path, FString::Printf(TEXT(" has no declared use of a name (%s), so the stage takes none of it."), *Pattern));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfEnumerator(const UEnum& Enum, const int32 Index, const FString& Path)
	{
		if (Index == INDEX_NONE || (Enum.ContainsExistingMax() && Index == Enum.NumEnums() - 1))
		{
			return Refused(Path, FString::Printf(TEXT(" is no enumerator of %s."), *Enum.GetName()));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfChannel(const FGivenChannel& Channel, const FString& Path)
	{
		if (Channel.Values.Get(0) > SpreadLimits::MostValues)
		{
			return Refused(Path + TEXT(".Values"), FString::Printf(TEXT(" lists %d values; a spread has %d at most."), *Channel.Values, SpreadLimits::MostValues));
		}

		if (Channel.Values && Channel.Phaser)
		{
			return Refused(Path + TEXT(".Phaser"), TEXT(" is not read beside Values: a channel takes values or a phaser."));
		}

		const TOptional<FRefusal> Refusal = RefusalOfPhaser(Channel.Phaser, Path + TEXT(".Phaser"));

		return Refusal ? Refusal : RefusalOfPhaser(Channel.Swing, Path + TEXT(".Swing"));
	}

	TOptional<FRefusal> RefusalOfSpread(const FGivenChannel& Channel, const FString& Path)
	{
		if (Channel.Values.Get(0) > 1)
		{
			return Refused(Path + TEXT(".Values"), FString::Printf(TEXT(" lists %d values; a picture has one for all its panels."), *Channel.Values));
		}

		const TPair<const TCHAR*, TOptional<FGivenPhaser>> Phasers[] = {{TEXT("Phaser"), Channel.Phaser}, {TEXT("Swing"), Channel.Swing}};

		for (const TPair<const TCHAR*, TOptional<FGivenPhaser>>& Moving : Phasers)
		{
			if (Moving.Value && Moving.Value->Phases > 1)
			{
				return Refused(FString::Printf(TEXT("%s.%s.Phases"), *Path, Moving.Key), TEXT(" lists two phases; a picture has one for all its panels, and a use's PhaseAcross spreads them."));
			}
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfColor(const bool bHasPreset, const bool bHasChannels, const FString& Path)
	{
		if (bHasPreset && bHasChannels)
		{
			return Refused(Path + TEXT(".Preset"), TEXT(" is not read beside R, G or B: a colour follows a preset or gives its own channels."));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfFraming(const int32 Blades, const FString& EntryPath)
	{
		if (Blades > FramingBladeCount)
		{
			return Refused(EntryPath + TEXT(".Parameters.Framing"), FString::Printf(TEXT(" lists %d blades; a head has %d."), Blades, FramingBladeCount));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfPlace(const FPerihelionFixture& Entry, const FString& EntryPath)
	{
		if (!Entry.Index || (!Entry.Group && Entry.Id))
		{
			return {};
		}

		const FString IndexPath = EntryPath + TEXT(".Index");

		if (!Entry.Group)
		{
			return Refused(IndexPath, TEXT(" counts the heads of a group, so it comes with Group."));
		}

		const int32 Index = *Entry.Index;
		const int32 Size = FixtureGroupSizes[static_cast<int32>(*Entry.Group)];
		const FString Heads = FString::Printf(TEXT("%s, whose %d heads are 0 to %d."), *StaticEnum<EPerihelionFixtureGroup>()->GetNameStringByValue(static_cast<int64>(*Entry.Group)), Size, Size - 1);

		if (Index < 0)
		{
			return Refused(IndexPath, FString::Printf(TEXT(" is %d, before the first head of %s"), Index, *Heads));
		}

		if (Index >= Size)
		{
			return Refused(IndexPath, FString::Printf(TEXT(" is %d, past the last head of %s"), Index, *Heads));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfPlace(const FPerihelionLaser& Entry, const bool bHasIndex, const FString& EntryPath)
	{
		if (!bHasIndex && !Entry.Bank && !Entry.Gap)
		{
			return Refused(EntryPath, TEXT(" names no projector: it gives an Index, a Bank or a Gap."));
		}

		if (bHasIndex && (Entry.Bank || Entry.Gap))
		{
			return Refused(EntryPath + TEXT(".Index"), TEXT(" is not read beside a Bank or a Gap: the entry names its projectors by one or the other."));
		}

		if (Entry.Bank && Entry.Gap && *Entry.Bank != EPerihelionLaserBank::Gaps)
		{
			const UEnum& Banks = *StaticEnum<EPerihelionLaserBank>();

			return Refused(EntryPath + TEXT(".Gap"),
				FString::Printf(TEXT(" names a gap column, whose projectors are in the bank %s, not %s."), *Banks.GetNameStringByValue(static_cast<int64>(EPerihelionLaserBank::Gaps)), *Banks.GetNameStringByValue(static_cast<int64>(*Entry.Bank))));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfPlace(const FPerihelionStrobe& Entry, const FString& EntryPath)
	{
		if (Entry.Index && (Entry.Row || Entry.Column))
		{
			return Refused(EntryPath + TEXT(".Index"), TEXT(" is not read beside a Row or a Column: the entry names its strobes by one or the other."));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfPlace(const FPerihelionPixelLine& Entry, const FString& EntryPath)
	{
		if (NamedPlaces::TubesOf(Entry).IsEmpty())
		{
			return Refused(EntryPath + TEXT(".To"), FString::Printf(TEXT(" ends the stretch at %g, and no tube has its middle between there and %g."), Entry.To.Get(PixelTubesPerLine), Entry.From.Get(0.0)));
		}

		return {};
	}

	TOptional<FRefusal> RefusalOfSelection(const FPerihelionFixture& Entry, const FString& EntryPath)
	{
		return RefusalOfOffset(Entry.Selection, NamedPlaces::HeadsOf(Entry), TEXT("heads"), EntryPath);
	}

	TOptional<FRefusal> RefusalOfSelection(const FPerihelionLaser& Entry, const FString& EntryPath)
	{
		return RefusalOfOffset(Entry.Selection, NamedPlaces::ProjectorsOf(Entry), TEXT("projectors"), EntryPath);
	}

	TOptional<FRefusal> RefusalOfSelection(const FPerihelionScreenUse& Use, const FString& UsePath)
	{
		const TPair<const TCHAR*, bool> Turns[] = {{TEXT("bIsPanMirrored"), Use.Selection.bIsPanMirrored}, {TEXT("bIsTiltMirrored"), Use.Selection.bIsTiltMirrored}};

		for (const TPair<const TCHAR*, bool>& Turn : Turns)
		{
			if (Turn.Value)
			{
				return Refused(FString::Printf(TEXT("%s.Selection.%s"), *UsePath, Turn.Key), TEXT(" turns a head or a projector: an LED panel has no pan or tilt."));
			}
		}

		return RefusalOfOffset(Use.Selection, RigOrder::PanelsOf(Use.Surfaces), TEXT("panels"), UsePath);
	}
}
