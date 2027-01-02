#include "Documents/ScoreReader.h"

#include <atomic>

#include "Algo/Accumulate.h"
#include "Algo/AllOf.h"
#include "Algo/AnyOf.h"
#include "Algo/Transform.h"
#include "Hash/CityHash.h"

#include "EffectDevices.h"
#include "PerihelionColorPreset.h"
#include "PerihelionFixture.h"
#include "PerihelionLaser.h"
#include "PerihelionPixelLine.h"
#include "PerihelionScreenCrossingKind.h"
#include "PerihelionScreenDrawings.h"
#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUse.h"
#include "PerihelionStrobe.h"
#include "PerihelionTruss.h"

#include "Clips/PreparedRig.h"
#include "Clips/ScreenLanes.h"
#include "Clips/ScreenLanesBudget.h"
#include "Documents/DocumentShapes.h"
#include "Documents/JsonLists.h"
#include "Documents/KnownClips.h"
#include "Documents/OnsetNames.h"
#include "Documents/OpenedDocument.h"
#include "Documents/ScoreRules.h"
#include "Stage/CommandFields.h"
#include "Stage/CommandRules.h"
#include "Stage/DrawingQueue.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackCost.h"
#include "Stage/StoredPresets.h"

namespace Perihelion::ScoreReader
{
	using JsonLists::RefusalAmong;

	namespace
	{
		/**
		 * The presets and drawings a Score brings, apart from those of the desk.
		 */
		struct FBrought
		{
			/**
			 * The colours.
			 */
			FColorPresets Colors;

			/**
			 * The pictures.
			 */
			FScreenPresets Screens;

			/**
			 * The drawings, built.
			 */
			FScreenDrawings Drawings;

			/**
			 * Them as the rules of commands know those of the desk.
			 */
			FStoredPresets Stored() const
			{
				return {.Colors = Colors, .Screens = Screens, .ScreenUses = {}, .Drawings = Drawings, .DrawingsToCome = {}};
			}
		};

		/**
		 * What a Score brings under names for its rig, made ready.
		 */
		struct FReadyNames
		{
			/**
			 * The stored positions.
			 */
			TMap<FString, TSharedRef<const FPreparedHeads>> Positions;

			/**
			 * The Looks.
			 */
			TMap<FString, FPreparedRig> Looks;
		};

		/**
		 * A Clip that was found right.
		 */
		struct FKeptClip
		{
			/**
			 * What its Lane plays (`ScoreRules::PlayedBy`).
			 */
			FString Lane;

			/**
			 * What it sets on the rig, made ready.
			 */
			FPreparedRig Rig;
		};

		/**
		 * The Clips that were found right.
		 */
		using FKeptClips = TMap<const FJsonObject*, FKeptClip>;

		/**
		 * The lists of a Score that its Clips name something of.
		 */
		constexpr const TCHAR* NamedLists[] = {TEXT("ColourPresets"), TEXT("ScreenPresets"), TEXT("Drawings"), TEXT("Positions"), TEXT("Looks")};

		/**
		 * A refusal that the rules of commands gave a part of one, at the path the part has in the document.
		 */
		FRefusal Moved(FRefusal Refusal, const TCHAR* const From, const FString& To)
		{
			Refusal.Message.ReplaceInline(From, *To, ESearchCase::CaseSensitive);

			if (Refusal.Field)
			{
				Refusal.Field->ReplaceInline(From, *To, ESearchCase::CaseSensitive);
			}

			return Refusal;
		}

		/**
		 * Why a list of the Score's own is not of its shape.
		 */
		TOptional<FRefusal> RefusalOfList(const FJsonObject& Score, const TCHAR* const List, const FStoredPresets& Presets)
		{
			return DocumentShape::RefusalOfFields(DocumentShapes::Score(), Score, {List}, {.Presets = Presets, .Capitals = ESearchCase::CaseSensitive, .bNamesRules = true});
		}

		/**
		 * Whether a preset or a drawing gives something to store, and under which name.
		 */
		CommandRules::FGivenEntry GivenIn(const FJsonObject& Each, const TCHAR* const Content)
		{
			CommandRules::FGivenEntry Given{.bHasContent = Each.HasField(Content)};
			Each.TryGetStringField(TEXT("Name"), Given.Name);

			return Given;
		}

		/**
		 * Takes the colours a Score brings, or says why not.
		 */
		TOptional<FRefusal> TakeColors(const FJsonObject& Score, FBrought& Brought)
		{
			TOptional<FRefusal> Refusal = RefusalOfList(Score, TEXT("ColourPresets"), Brought.Stored());

			Refusal = Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("ColourPresets"), [&Brought](const FJsonObject& Preset, const FString& Path) {
				TOptional<FRefusal> Found = CommandRules::RefusalOfColorPresets({GivenIn(Preset, TEXT("Color"))}, Brought.Stored());

				return Found ? Moved(MoveTemp(*Found), TEXT("Command.Presets[0]"), Path) : TOptional<FRefusal>();
			});
			Refusal = Refusal ? Refusal : ScoreRules::RefusalOfNames(Score, TEXT("ColourPresets"));

			if (!Refusal)
			{
				for (const TSharedPtr<FJsonValue>& Preset : JsonLists::In(Score, TEXT("ColourPresets")))
				{
					Brought.Colors.Store(CommandFields::Read<FPerihelionColorPreset>(*Preset->AsObject()));
				}
			}

			return Refusal;
		}

		/**
		 * Builds the drawings a Score brings and takes them, or says why not.
		 */
		TOptional<FRefusal> TakeDrawings(const FJsonObject& Score, FBrought& Brought)
		{
			TOptional<FRefusal> Refusal = RefusalOfList(Score, TEXT("Drawings"), Brought.Stored());

			Refusal = Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("Drawings"), [&Brought](const FJsonObject& Drawing, const FString& Path) {
				TOptional<FRefusal> Found = CommandRules::RefusalOfScreenDrawings({GivenIn(Drawing, TEXT("Svg"))}, Brought.Stored());

				return Found ? Moved(MoveTemp(*Found), TEXT("Command.Drawings[0]"), Path) : TOptional<FRefusal>();
			});
			Refusal = Refusal ? Refusal : ScoreRules::RefusalOfNames(Score, TEXT("Drawings"));

			return Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("Drawings"), [&Brought](const FJsonObject& Drawing, const FString& Path) {
				FPerihelionScreenDrawings Command;
				Command.Drawings.Add(CommandFields::Read<FPerihelionScreenDrawing>(Drawing));
				const std::atomic<bool> bIsGivenUp = false;
				TValueOrError<TArray<FScreenDrawings::FBuilt>, FRefusal> Built = FDrawingQueue::Build(Command, bIsGivenUp);

				if (Built.HasError())
				{
					return TOptional<FRefusal>(Moved(Built.StealError(), TEXT("Command.Drawings[0]"), Path));
				}

				Brought.Drawings.Store(Built.GetValue()[0]);

				return TOptional<FRefusal>();
			});
		}

		/**
		 * Takes the screen presets a Score brings, or says why not.
		 */
		TOptional<FRefusal> TakeScreens(const FJsonObject& Score, FBrought& Brought)
		{
			TOptional<FRefusal> Refusal = RefusalOfList(Score, TEXT("ScreenPresets"), Brought.Stored());

			// Each is taken as it is found right, so its name is asked for once all of them have one.
			Refusal = Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("ScreenPresets"), [&Brought](const FJsonObject& Preset, const FString& Path) {
				const FPerihelionScreenPreset Given = CommandFields::Read<FPerihelionScreenPreset>(Preset);
				TOptional<FRefusal> Found = CommandRules::RefusalOfScreenPresets({Given}, Brought.Stored());

				if (Found)
				{
					return TOptional<FRefusal>(Moved(MoveTemp(*Found), TEXT("Command.Presets[0]"), Path));
				}

				Brought.Screens.Store(Given);

				return TOptional<FRefusal>();
			});

			return Refusal ? Refusal : ScoreRules::RefusalOfNames(Score, TEXT("ScreenPresets"));
		}

		/**
		 * An entry of heads as the desk would take it. One that sends its heads to a stored
		 * position is the format's own, and what it leaves out is as in a command.
		 */
		FPerihelionFixture HeadsOf(const FJsonObject& Entry)
		{
			if (!Entry.HasField(TEXT("Position")))
			{
				return CommandFields::Read<FPerihelionFixture>(Entry);
			}

			FPerihelionFixture Heads;
			Heads.Group = static_cast<EPerihelionFixtureGroup>(StaticEnum<EPerihelionFixtureGroup>()->GetValueByNameString(Entry.GetStringField(TEXT("Group"))));

			if (int32 Index = 0; Entry.TryGetNumberField(TEXT("Index"), Index))
			{
				Heads.Index = Index;
			}

			if (const TSharedPtr<FJsonObject>* Selection = nullptr; Entry.TryGetObjectField(TEXT("Selection"), Selection))
			{
				Heads.Selection = CommandFields::Read<FPerihelionSelection>(**Selection);
			}

			return Heads;
		}

		/**
		 * Why the rig has not what an entry of heads names, or its selection picks none of it.
		 */
		TOptional<FRefusal> RefusalOfHeads(const FJsonObject& Entry, const FString& Path)
		{
			const FPerihelionFixture Heads = HeadsOf(Entry);
			TOptional<FRefusal> Refusal = CommandRules::RefusalOfFraming(Heads.Parameters.Framing.Num(), Path);
			Refusal = Refusal ? Refusal : CommandRules::RefusalOfPlace(Heads, Path);

			return Refusal ? Refusal : CommandRules::RefusalOfSelection(Heads, Path);
		}

		/**
		 * Why the panels cannot show a picture of a Clip or a Look.
		 */
		TOptional<FRefusal> RefusalOfUse(const FJsonObject& Use, const FString& Path, const FStoredPresets& Presets)
		{
			const FPerihelionScreenUse Given = CommandFields::Read<FPerihelionScreenUse>(Use);
			TOptional<FRefusal> Refusal = CommandRules::RefusalOfScreenUses({Given}, Presets);

			if (!Refusal)
			{
				return {};
			}

			FRefusal Found = Moved(MoveTemp(*Refusal), TEXT("Command.Uses[0]"), Path);
			const FString Preset = Path + TEXT(".Preset");

			// The preset by itself was found right, so what draws too much is what this entry changes in it.
			if (Found.Field == Preset && Given.Layers.IsEmpty())
			{
				const FString Overrides = Path + TEXT(".Overrides");
				Found = Moved(MoveTemp(Found), *Preset, Overrides);
				Found.Message.RemoveFromEnd(TEXT("."));
				Found.Message += TEXT(" (picture-budget).");
			}

			return Found;
		}

		/**
		 * Why the rig cannot do what an entry asks of it, in a Lane or a list of a Look that plays this part of it.
		 */
		TOptional<FRefusal> RefusalOfEntry(const FString& Part, const FJsonObject& Entry, const FString& Path, const FStoredPresets& Presets)
		{
			if (Part == TEXT("Fixtures"))
			{
				return RefusalOfHeads(Entry, Path);
			}

			if (Part == TEXT("Lasers"))
			{
				const TOptional<FRefusal> Refusal = CommandFields::RefusalOfLaserPlace(Entry, Path);

				return Refusal ? Refusal : CommandFields::RefusalOfLaserSelection(Entry, Path);
			}

			if (Part == TEXT("Strobes"))
			{
				return CommandFields::RefusalOfStrobePlace(Entry, Path);
			}

			if (Part == TEXT("PixelLines"))
			{
				return CommandFields::RefusalOfPixelLinePlace(Entry, Path);
			}

			return Part == TEXT("Screens") ? RefusalOfUse(Entry, Path, Presets) : TOptional<FRefusal>();
		}

		/**
		 * Why the rig cannot do what a Score of the right shape
		 * asks of it, but for the Clips that are known to be right.
		 */
		TOptional<FRefusal> RefusalOfRig(const FJsonObject& Score, const FStoredPresets& Presets, const TSet<const FJsonObject*>& KnownRight)
		{
			TOptional<FRefusal> Refusal = RefusalAmong(Score, FString(), TEXT("Positions"), [](const FJsonObject& Position, const FString& Path) {
				return RefusalAmong(Position, Path, TEXT("Entries"), RefusalOfHeads);
			});

			Refusal = Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("Looks"), [&Presets](const FJsonObject& Look, const FString& Path) {
				for (const TCHAR* const Part : {TEXT("Fixtures"), TEXT("Lasers"), TEXT("Strobes"), TEXT("PixelLines"), TEXT("Screens")})
				{
					if (TOptional<FRefusal> Found = RefusalAmong(Look, Path, Part, [Part, &Presets](const FJsonObject& Entry, const FString& EntryPath) {
						return RefusalOfEntry(Part, Entry, EntryPath, Presets);
					}))
					{
						return Found;
					}
				}

				return TOptional<FRefusal>();
			});

			return Refusal ? Refusal : RefusalAmong(Score, FString(), TEXT("Lanes"), [&Presets, &KnownRight](const FJsonObject& Lane, const FString& Path) {
				return RefusalAmong(Lane, Path, TEXT("Clips"), [&Presets, &KnownRight, Part = Lane.GetStringField(TEXT("Kind"))](const FJsonObject& Clip, const FString& ClipPath) {
					return KnownRight.Contains(&Clip) ? TOptional<FRefusal>() : RefusalAmong(Clip, ClipPath, TEXT("Entries"), [&Presets, &Part](const FJsonObject& Entry, const FString& EntryPath) {
						return RefusalOfEntry(Part, Entry, EntryPath, Presets);
					});
				});
			});
		}

		/**
		 * The heads of some entries, made ready.
		 */
		TSharedRef<const FPreparedHeads> PreparedOf(const TConstArrayView<TSharedPtr<FJsonValue>> Entries, const TMap<FString, TSharedRef<const FPreparedHeads>>& Positions)
		{
			TArray<FHeadEntry> Heads;

			for (const TSharedPtr<FJsonValue>& Each : Entries)
			{
				const FJsonObject& Entry = *Each->AsObject();
				FString Position;
				Entry.TryGetStringField(TEXT("Position"), Position);
				Heads.Add({.Asked = HeadsOf(Entry), .Position = Position.IsEmpty() ? nullptr : TSharedPtr<const FPreparedHeads>(Positions[Position])});
			}

			return MakeShared<const FPreparedHeads>(Heads);
		}

		/**
		 * Some entries as the desk would take them.
		 */
		template <typename EntryType> TArray<EntryType> EntriesIn(const TConstArrayView<TSharedPtr<FJsonValue>> Entries)
		{
			TArray<EntryType> Read;
			Algo::Transform(Entries, Read, [](const TSharedPtr<FJsonValue>& Entry) {
				return CommandFields::Read<EntryType>(*Entry->AsObject());
			});

			return Read;
		}

		/**
		 * The pictures of some entries, made ready.
		 */
		TSharedRef<const FPreparedScreens> ScreensOf(const TConstArrayView<TSharedPtr<FJsonValue>> Entries, const FBrought& Brought)
		{
			TArray<FPreparedPicture> Pictures;

			for (FPerihelionScreenUse& Use : EntriesIn<FPerihelionScreenUse>(Entries))
			{
				const TArray<FPerihelionScreenLayer> Stack = Brought.Screens.StackOf(Use);
				const int32 Cost = Algo::Accumulate(ScreenStackCost::PicturesOf(Stack, Use, Brought.Drawings), 0);
				Pictures.Add({.Laid = FLaidPicture(MoveTemp(Use), Stack), .Cost = Cost});
			}

			return MakeShared<const FPreparedScreens>(MoveTemp(Pictures));
		}

		/**
		 * What a Clip or a Look sets on the rig, made ready, where it is told which entries that has for a part of it.
		 */
		FPreparedRig RigOf(const TFunctionRef<TConstArrayView<TSharedPtr<FJsonValue>>(const TCHAR* Part)>& EntriesFor, const TMap<FString, TSharedRef<const FPreparedHeads>>& Positions, const FBrought& Brought)
		{
			FPreparedRig Rig;

			if (const auto Heads = EntriesFor(TEXT("Fixtures")); !Heads.IsEmpty())
			{
				Rig.Heads = PreparedOf(Heads, Positions);
			}

			if (const auto Lasers = EntriesFor(TEXT("Lasers")); !Lasers.IsEmpty())
			{
				Rig.Lasers = MakeShared<const FPreparedLasers>(EntriesIn<FPerihelionLaser>(Lasers));
			}

			if (const auto Strobes = EntriesFor(TEXT("Strobes")); !Strobes.IsEmpty())
			{
				Rig.Strobes = MakeShared<const FPreparedStrobes>(EntriesIn<FPerihelionStrobe>(Strobes));
			}

			if (const auto Lines = EntriesFor(TEXT("PixelLines")); !Lines.IsEmpty())
			{
				Rig.PixelTubes = MakeShared<const FPreparedPixelTubes>(EntriesIn<FPerihelionPixelLine>(Lines));
			}

			const auto Rails = EntriesFor(TEXT("Rails"));

			if (const auto Flown = EntriesFor(TEXT("Flown")); !Rails.IsEmpty() || !Flown.IsEmpty())
			{
				Rig.Trusses = MakeShared<const FPreparedTrusses>(EntriesIn<FPerihelionTruss>(Rails), EntriesIn<FPerihelionTruss>(Flown));
			}

			if (const auto Screens = EntriesFor(TEXT("Screens")); !Screens.IsEmpty())
			{
				Rig.Screens = ScreensOf(Screens, Brought);
			}

			return Rig;
		}

		/**
		 * What a Score brings under names for its rig.
		 */
		FReadyNames ReadyIn(const FJsonObject& Score, const FBrought& Brought)
		{
			FReadyNames Ready;

			for (const TSharedPtr<FJsonValue>& Position : JsonLists::In(Score, TEXT("Positions")))
			{
				Ready.Positions.Add(Position->AsObject()->GetStringField(TEXT("Name")), PreparedOf(JsonLists::In(*Position->AsObject(), TEXT("Entries")), {}));
			}

			for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Score, TEXT("Looks")))
			{
				const FJsonObject& Look = *Each->AsObject();
				Ready.Looks.Add(Look.GetStringField(TEXT("Name")), RigOf([&Look](const TCHAR* const Part) {
					return JsonLists::In(Look, Part);
				}, Ready.Positions, Brought));
			}

			return Ready;
		}

		/**
		 * How a Clip answers the music.
		 */
		FReaction ReactionOf(const FJsonObject& Clip)
		{
			FReaction Reaction;
			const TSharedPtr<FJsonObject>* Given = nullptr;

			if (!Clip.TryGetObjectField(TEXT("Reaction"), Given))
			{
				return Reaction;
			}

			const FString Kind = (*Given)->GetStringField(TEXT("Kind"));

			if (Kind == TEXT("Strike"))
			{
				Reaction.Emplace<FStrikeReaction>(FStrikeReaction{.Onset = OnsetNames::Named((*Given)->GetStringField(TEXT("Onset"))), .RingBeats = (*Given)->GetNumberField(TEXT("RingBeats"))});
			}
			else if (Kind == TEXT("Step"))
			{
				Reaction.Emplace<FStepReaction>(FStepReaction{.Onset = OnsetNames::Named((*Given)->GetStringField(TEXT("Onset")))});
			}
			else
			{
				Reaction.Emplace<FEnergyReaction>(FEnergyReaction{.QuietLevel = (*Given)->GetNumberField(TEXT("QuietLevel")), .LoudLevel = (*Given)->GetNumberField(TEXT("LoudLevel"))});
			}

			return Reaction;
		}

		/**
		 * When a Clip plays. A kind of Clip that has no fade, no clock of its
		 * own or no reaction leaves that out.
		 */
		FClipTiming TimingOf(const FJsonObject& Clip)
		{
			FClipTiming Timing{.StartBeat = Clip.GetNumberField(TEXT("StartBeat")), .LengthBeats = Clip.GetNumberField(TEXT("LengthBeats")), .Reaction = ReactionOf(Clip)};
			Clip.TryGetNumberField(TEXT("FadeInBeats"), Timing.FadeInBeats);
			Clip.TryGetNumberField(TEXT("FadeOutBeats"), Timing.FadeOutBeats);
			Clip.TryGetNumberField(TEXT("FadeRampBeats"), Timing.FadeRampBeats);
			Clip.TryGetNumberField(TEXT("OffsetBeats"), Timing.OffsetBeats);

			return Timing;
		}

		/**
		 * The Clips of a Score that were found right in the one before, in a Lane that plays the same.
		 */
		TSet<const FJsonObject*> KnownIn(const FJsonObject& Score, const FKeptClips& Kept)
		{
			TSet<const FJsonObject*> Known;

			for (const TSharedPtr<FJsonValue>& Lane : JsonLists::In(Score, TEXT("Lanes")))
			{
				if (Lane->Type != EJson::Object)
				{
					continue;
				}

				const FString Played = ScoreRules::PlayedBy(*Lane->AsObject());

				for (const TSharedPtr<FJsonValue>& Clip : JsonLists::In(*Lane->AsObject(), TEXT("Clips")))
				{
					const FJsonObject* const Object = Clip->Type == EJson::Object ? Clip->AsObject().Get() : nullptr;
					const FKeptClip* const Before = Kept.Find(Object);

					if (Before && Before->Lane.Equals(Played, ESearchCase::CaseSensitive))
					{
						Known.Add(Object);
					}
				}
			}

			return Known;
		}

		/**
		 * The Clips of a Score that nothing is wrong with, made ready.
		 */
		FKeptClips ClipsIn(const FJsonObject& Score, const FReadyNames& Ready, const FBrought& Brought, const TSet<const FJsonObject*>& KnownRight, const FKeptClips& Kept)
		{
			FKeptClips Clips;

			for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Score, TEXT("Lanes")))
			{
				const FJsonObject& Lane = *Each->AsObject();
				const FString Kind = Lane.GetStringField(TEXT("Kind"));
				const FString Played = ScoreRules::PlayedBy(Lane);

				for (const TSharedPtr<FJsonValue>& Clip : JsonLists::In(Lane, TEXT("Clips")))
				{
					const FJsonObject* const Object = Clip->AsObject().Get();

					if (KnownRight.Contains(Object))
					{
						Clips.Add(Object, Kept[Object]);
						continue;
					}

					/**
					 * Its entries where they are for a part of the rig.
					 */
					const auto EntriesFor = [&Kind, Object](const TCHAR* const Part) {
						return Kind == Part ? JsonLists::In(*Object, TEXT("Entries")) : TConstArrayView<TSharedPtr<FJsonValue>>();
					};
					Clips.Add(Object, {.Lane = Played, .Rig = Kind == TEXT("Looks") ? Ready.Looks[Object->GetStringField(TEXT("Look"))] : RigOf(EntriesFor, Ready.Positions, Brought)});
				}
			}

			return Clips;
		}

		/**
		 * Adds what a Lane plays on one part of the rig to the Lanes of that, by when its Clips
		 * play and what each of them sets; not where none of them sets anything there.
		 */
		template <typename PartType>
		void AddLane(const int32 Place, const TConstArrayView<FClipTiming> Timings, const TConstArrayView<const FPreparedRig*> Rigs, const TSharedPtr<const typename PartType::FPrepared> FPreparedRig::* const Part, TArray<TRigLane<PartType>>& Lanes)
		{
			if (!Algo::AnyOf(Rigs, [Part](const FPreparedRig* const Rig) {
				return (Rig->*Part).IsValid();
			}))
			{
				return;
			}

			TRigLane<PartType>& Lane = Lanes.AddDefaulted_GetRef();

			for (int32 Clip = 0; Clip < Timings.Num(); ++Clip)
			{
				Lane.Add({.Timing = Timings[Clip], .Sets = Rigs[Clip]->*Part, .Place = {.Lane = Place, .Clip = Clip}});
			}
		}

		/**
		 * Whether a Lane plays the Screens, whose Clips set this on the rig.
		 */
		bool DoesPlayScreens(const TConstArrayView<const FPreparedRig*> Rigs)
		{
			return Algo::AnyOf(Rigs, [](const FPreparedRig* const Rig) {
				return Rig->Screens.IsValid();
			});
		}

		/**
		 * How the pictures of a Clip come in (**look-crossing**).
		 */
		EScreenCrossing CrossingOf(const FJsonObject& Clip)
		{
			FString Kind;

			return Clip.TryGetStringField(TEXT("Crossing"), Kind) ? static_cast<EScreenCrossing>(StaticEnum<EPerihelionScreenCrossingKind>()->GetValueByNameString(Kind)) : EScreenCrossing::Cross;
		}

		/**
		 * Takes the Lanes of a Score, whose Clips are made ready.
		 */
		void TakeLanes(const FJsonObject& Score, const FKeptClips& Ready, FScoreDocument& Played)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Lanes = JsonLists::In(Score, TEXT("Lanes"));

			for (int32 Place = 0; Place < Lanes.Num(); ++Place)
			{
				const FJsonObject& Lane = *Lanes[Place]->AsObject();
				TArray<FClipTiming> Timings;
				TArray<const FPreparedRig*> Rigs;

				for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Lane, TEXT("Clips")))
				{
					const FJsonObject& Clip = *Each->AsObject();
					Timings.Add(TimingOf(Clip));
					Rigs.Add(&Ready[&Clip].Rig);
				}

				AddLane(Place, Timings, Rigs, &FPreparedRig::Heads, Played.Heads);
				AddLane(Place, Timings, Rigs, &FPreparedRig::Lasers, Played.Lasers);
				AddLane(Place, Timings, Rigs, &FPreparedRig::Strobes, Played.Strobes);
				AddLane(Place, Timings, Rigs, &FPreparedRig::PixelTubes, Played.PixelTubes);
				AddLane(Place, Timings, Rigs, &FPreparedRig::Trusses, Played.Trusses);

				if (!DoesPlayScreens(Rigs))
				{
					continue;
				}

				FScreenLane& Screens = Played.Screens.AddDefaulted_GetRef();
				const TConstArrayView<TSharedPtr<FJsonValue>> Clips = JsonLists::In(Lane, TEXT("Clips"));

				for (int32 Clip = 0; Clip < Clips.Num(); ++Clip)
				{
					Screens.Add({.Timing = Timings[Clip], .Crossing = CrossingOf(*Clips[Clip]->AsObject()), .Sets = Rigs[Clip]->Screens, .Place = {.Lane = Place, .Clip = Clip}});
				}
			}
		}

		/**
		 * Why the pictures of several Clips are too many together on a panel, of a Score whose Clips are each right.
		 */
		TOptional<FRefusal> RefusalOfPictures(const FJsonObject& Score, const FKeptClips& Ready, const TConstArrayView<FScreenLane> Screens)
		{
			const TOptional<ScreenLanesBudget::FExcess> Excess = ScreenLanesBudget::ExcessIn(FScreenLanes(Screens));

			if (!Excess)
			{
				return {};
			}

			TArray<FString> Lanes;
			const TConstArrayView<TSharedPtr<FJsonValue>> Given = JsonLists::In(Score, TEXT("Lanes"));

			for (int32 Lane = 0; Lane < Given.Num(); ++Lane)
			{
				if (Algo::AnyOf(JsonLists::In(*Given[Lane]->AsObject(), TEXT("Clips")), [&Ready](const TSharedPtr<FJsonValue>& Clip) {
					return Ready[Clip->AsObject().Get()].Rig.Screens.IsValid();
				}))
				{
					Lanes.Add(FString::Printf(TEXT("Lanes[%d]"), Lane));
				}
			}

			TArray<FString> Together;

			for (const FShownPicture& Picture : Excess->Pictures)
			{
				Together.AddUnique(FString::Printf(TEXT("%s.Clips[%d]"), *Lanes[Picture.Lane], Picture.Clip));
			}

			const FString Above = Together.Pop();

			return OpenedDocument::Breaking(TEXT("picture-budget"), Above,
				FString::Printf(TEXT(" draws %d pictures a texel together with %s on a panel from beat %g on; what shows on a panel at once draws %d at most. "
									 "Have one end before the other starts, give it other panels, or take a layer or an effect out of one"),
					Excess->Cost, *FString::Join(Together, TEXT(" and ")), Excess->Beat, ScreenLimits::MostPictures));
		}

		/**
		 * How the device of a place in an effect ran last, in seconds of the music.
		 */
		struct FDeviceRun
		{
			/**
			 * When it started.
			 */
			double Start = -UE_DOUBLE_BIG_NUMBER;

			/**
			 * When it stopped.
			 */
			double End = -UE_DOUBLE_BIG_NUMBER;
		};

		/**
		 * An anchor is written to the thousandth of a second, so spans between them are only this exact, seconds.
		 */
		constexpr double AnchorRounding = 0.002;

		/**
		 * How the devices that a Clip fires run with it.
		 */
		struct FShot
		{
			/**
			 * When the one that has run the longest started, seconds of the music: the Clip's end where it fires none.
			 */
			double Since = 0.0;

			/**
			 * The shortest that one which starts anew has rested, seconds.
			 */
			double Rested = UE_DOUBLE_BIG_NUMBER;
		};

		/**
		 * Runs the devices that a Clip fires from one second of the music to another, bit j of
		 * the mask for place j. One that the Clip follows on from without a pause runs on.
		 */
		FShot Fire(const TArrayView<FDeviceRun> Runs, const uint8 Fired, const double Start, const double End)
		{
			FShot Shot{.Since = End};

			for (int32 Place = 0; Place < Runs.Num(); ++Place)
			{
				FDeviceRun& Run = Runs[Place];

				if ((Fired & (1U << Place)) == 0U)
				{
					continue;
				}

				const bool bRunsOn = Start - Run.End <= AnchorRounding;
				Shot.Rested = FMath::Min(Shot.Rested, bRunsOn ? UE_DOUBLE_BIG_NUMBER : Start - Run.End);
				Run = {.Start = bRunsOn ? Run.Start : Start, .End = End};
				Shot.Since = FMath::Min(Shot.Since, Run.Start);
			}

			return Shot;
		}

		/**
		 * Why the devices of an effect cannot run as its Clips have them at the tempo of the music: for
		 * longer than they can at once, Clips that touch taken together, or again before they have recovered.
		 * Every Clip is asked for it, one that was right before too: the music under it may have changed.
		 */
		TOptional<FRefusal> RefusalOfShots(const FJsonObject& Score, const FMeasuredMusic& Music)
		{
			return RefusalAmong(Score, FString(), TEXT("Lanes"), [&Music](const FJsonObject& Lane, const FString& Path) {
				const TOptional<EEffect> Effect = ScoreRules::EffectOf(Lane);
				const TOptional<double> Longest = Effect ? EffectDevices::LongestShotSeconds(*Effect) : TOptional<double>();

				if (!Longest)
				{
					return TOptional<FRefusal>();
				}

				const double Recovery = EffectDevices::RecoverySecondsOf(*Effect);
				const FString Kind = Lane.GetStringField(TEXT("Kind"));
				// A Clip fires all the devices of its effect, but for the jets, which it picks.
				TStaticArray<FDeviceRun, JetCount> Runs;

				return RefusalAmong(Lane, Path, TEXT("Clips"), [&Kind, &Music, &Longest, &Runs, Recovery](const FJsonObject& Clip, const FString& ClipPath) {
					const double StartBeat = Clip.GetNumberField(TEXT("StartBeat"));
					const double Start = Music.TrackSecondsAt(StartBeat);
					const double End = Music.TrackSecondsAt(StartBeat + Clip.GetNumberField(TEXT("LengthBeats")));
					uint8 Fired = AllJets;
					Clip.TryGetNumberField(TEXT("JetMask"), Fired);
					const auto [Since, Rested] = Fire(Runs, Fired, Start, End);

					if (const double Seconds = End - Since; Seconds > *Longest + AnchorRounding)
					{
						const TCHAR* const Together = Since < Start ? TEXT(", with the Clips it follows on from,") : TEXT("");

						return TOptional<FRefusal>(
							OpenedDocument::Breaking(TEXT("stage-refuses"), ClipPath + TEXT(".LengthBeats"), FString::Printf(TEXT(" has the %s run for %.4g s%s at the tempo of the music, and they can for %.4g s at most"), *Kind, Seconds, Together, *Longest)));
					}

					if (Rested < Recovery - AnchorRounding)
					{
						return TOptional<FRefusal>(
							OpenedDocument::Breaking(TEXT("stage-refuses"), ClipPath + TEXT(".StartBeat"), FString::Printf(TEXT(" has the %s run again %.4g s after they stopped, and they need %.4g s to heat up"), *Kind, Rested, Recovery)));
					}

					return TOptional<FRefusal>();
				});
			});
		}

		/**
		 * What the Lanes of the effects fire.
		 */
		FEffectClips EffectsIn(const FJsonObject& Score)
		{
			FEffectClips Effects;

			const TConstArrayView<TSharedPtr<FJsonValue>> Lanes = JsonLists::In(Score, TEXT("Lanes"));

			for (int32 Place = 0; Place < Lanes.Num(); ++Place)
			{
				const FJsonObject& Lane = *Lanes[Place]->AsObject();
				const TOptional<EEffect> Effect = ScoreRules::EffectOf(Lane);

				if (!Effect)
				{
					continue;
				}

				const TConstArrayView<TSharedPtr<FJsonValue>> Clips = JsonLists::In(Lane, TEXT("Clips"));

				for (int32 Index = 0; Index < Clips.Num(); ++Index)
				{
					const FJsonObject& Given = *Clips[Index]->AsObject();
					FEffectClip& Clip = Effects[static_cast<int32>(*Effect)].Add_GetRef({.StartBeat = Given.GetNumberField(TEXT("StartBeat")), .LengthBeats = Given.GetNumberField(TEXT("LengthBeats")), .Place = {.Lane = Place, .Clip = Index}});

					if (double Level = 0.0; Given.TryGetNumberField(TEXT("FlameLevel"), Level))
					{
						Clip.FlameLevel = Level;
					}

					Given.TryGetNumberField(TEXT("JetMask"), Clip.JetMask);

					if (int32 Pieces = 0; Given.TryGetNumberField(TEXT("ConfettiPieces"), Pieces))
					{
						Clip.ConfettiPieces = Pieces;
					}
				}
			}

			return Effects;
		}

		/**
		 * An Act of a Score that starts on a beat (**drops**, **flames-cheered**).
		 */
		FMusicAct ActOf(const FJsonObject& Given, const int32 StartBeat, const TConstArrayView<FEffectClip> Flames)
		{
			FMusicAct Act;
			Act.Beats = static_cast<int32>(Given.GetNumberField(TEXT("Beats")));
			Act.PhraseBeats = static_cast<int32>(Given.GetNumberField(TEXT("PhraseBeats")));
			Act.Energy = Given.GetNumberField(TEXT("Energy"));
			Act.bIsCheered = Given.GetBoolField(TEXT("bIsCheered"));
			Act.WallRide = Given.GetNumberField(TEXT("WallRide"));
			Act.AudienceRide = Given.GetNumberField(TEXT("AudienceRide"));

			if (const TSharedPtr<FJsonObject>* Drop = nullptr; Given.TryGetObjectField(TEXT("Drop"), Drop))
			{
				Act.DropBeat = (*Drop)->GetNumberField(TEXT("Beat"));
				Act.DropLift = (*Drop)->GetNumberField(TEXT("Lift"));
			}

			for (const FEffectClip& Burst : Flames)
			{
				const double Beat = Burst.StartBeat;
				const int32 Phrase = FMath::RoundToInt32((Beat - StartBeat) / Act.PhraseBeats);
				const int32 PhraseStart = Phrase * Act.PhraseBeats;

				if (Phrase >= 0 && PhraseStart < Act.Beats && FMath::Abs(Beat - StartBeat - PhraseStart) < ScoreRules::BeatTolerance)
				{
					Act.FlamePhrases.AddUnique(Phrase);
				}
			}

			return Act;
		}

		/**
		 * A colour of a palette, linear.
		 */
		FLinearColor ColorIn(const FJsonObject& Palette, const TCHAR* const Field)
		{
			const FJsonObject& Color = *Palette.GetObjectField(Field);

			return FLinearColor(static_cast<float>(Color.GetNumberField(TEXT("R"))), static_cast<float>(Color.GetNumberField(TEXT("G"))), static_cast<float>(Color.GetNumberField(TEXT("B"))));
		}

		/**
		 * A number for a text that goes on from another.
		 */
		uint64 HashOf(const TConstArrayView<uint8> Text, const uint64 Before)
		{
			return CityHash64WithSeed(reinterpret_cast<const char*>(Text.GetData()), Text.Num(), Before);
		}

		/**
		 * Which Clips a Score has that nothing is wrong with, its text being known.
		 */
		FScoreOutline OutlineOf(const FJsonObject& Score, const FKnownClips& Text)
		{
			FScoreOutline Outline;

			for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Score, TEXT("Lanes")))
			{
				const FJsonObject& Written = *Each->AsObject();
				FScoreLane& Lane = Outline.Lanes.Add_GetRef({.Plays = ScoreRules::PlayedBy(Written)});

				for (const TSharedPtr<FJsonValue>& Clip : JsonLists::In(Written, TEXT("Clips")))
				{
					const TSharedPtr<FJsonObject> Object = Clip->AsObject();
					const double Start = Object->GetNumberField(TEXT("StartBeat"));
					Lane.Clips.Add({.Id = Object->GetStringField(TEXT("Id")), .Span = {.Start = Start, .End = Start + Object->GetNumberField(TEXT("LengthBeats"))}, .Written = Object});
				}
			}

			Outline.Around = HashOf(Text.TextOf(TEXT("Acts")), 0);

			for (const TCHAR* const List : NamedLists)
			{
				Outline.Around = HashOf(Text.TextOf(List), Outline.Around);
			}

			return Outline;
		}

		/**
		 * What the stage plays of a Score that nothing is wrong with.
		 */
		FScoreDocument PlayedIn(const FJsonObject& Score, const FKnownClips& Text, const FBrought& Brought, const FKeptClips& Clips)
		{
			FScoreDocument Played;
			Played.Colors = Brought.Colors;
			Played.Drawings = Brought.Drawings;
			Played.Outline = OutlineOf(Score, Text);
			TakeLanes(Score, Clips, Played);
			Played.Effects = EffectsIn(Score);
			int32 Beat = 0;

			for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Score, TEXT("Acts")))
			{
				const FJsonObject& Act = *Each->AsObject();
				const FJsonObject& Palette = *Act.GetObjectField(TEXT("Palette"));
				Played.Acts.Add(ActOf(Act, Beat, Played.Effects[static_cast<int32>(EEffect::Flames)]));
				Played.Palettes.Add({.Beat = static_cast<double>(Beat), .Palette = {.Primary = ColorIn(Palette, TEXT("Primary")), .Secondary = ColorIn(Palette, TEXT("Secondary"))}});
				Beat += Played.Acts.Last().Beats;
			}

			return Played;
		}
	}

	/**
	 * What was made ready of a Score.
	 */
	struct FKeptScore
	{
		/**
		 * Nothing yet of a Score with this text.
		 */
		explicit FKeptScore(const TConstArrayView<uint8> Bytes) : Text(Bytes)
		{
		}

		/**
		 * Whether all that a Clip may name is written as in another Score.
		 */
		bool NamesTheSame(const FKeptScore& Other) const
		{
			return Algo::AllOf(NamedLists, [this, &Other](const TCHAR* const List) {
				const TConstArrayView<uint8> Mine = Text.TextOf(List);
				const TConstArrayView<uint8> Theirs = Other.Text.TextOf(List);

				return Mine.Num() == Theirs.Num() && FMemory::Memcmp(Mine.GetData(), Theirs.GetData(), Mine.Num()) == 0;
			});
		}

		/**
		 * Its text, with what its Clips hold.
		 */
		FKnownClips Text;

		/**
		 * The presets and drawings it brings.
		 */
		FBrought Brought;

		/**
		 * Its stored positions and Looks.
		 */
		FReadyNames Ready;

		/**
		 * Its Clips.
		 */
		FKeptClips Clips;
	};

	TValueOrError<FScoreDocument, FRefusal> Read(const TConstArrayView<uint8> Bytes, const FMeasuredMusic& Music)
	{
		FKept Kept;

		return Read(Bytes, Music, Kept);
	}

	TValueOrError<FScoreDocument, FRefusal> Read(const TConstArrayView<uint8> Bytes, const FMeasuredMusic& Music, FKept& Kept)
	{
		const TSharedRef<FKeptScore> Next = MakeShared<FKeptScore>(Bytes);
		const TValueOrError<TSharedRef<FJsonObject>, FRefusal> Document = OpenedDocument::Of(Bytes, MostBytes, DocumentShapes::ScoreVersion, {.Last = Kept ? &Kept->Text : nullptr, .This = &Next->Text});

		if (Document.HasError())
		{
			return MakeError(Document.GetError());
		}

		const FJsonObject& Score = *Document.GetValue();
		const bool bNamesTheSame = Kept && Next->NamesTheSame(*Kept);
		const TSet<const FJsonObject*> KnownRight = bNamesTheSame ? KnownIn(Score, Kept->Clips) : TSet<const FJsonObject*>();
		FBrought& Brought = Next->Brought;
		TOptional<FRefusal> Refusal;

		if (bNamesTheSame)
		{
			Brought = Kept->Brought;
		}
		else
		{
			Refusal = TakeColors(Score, Brought);
			Refusal = Refusal ? Refusal : TakeDrawings(Score, Brought);
			Refusal = Refusal ? Refusal : TakeScreens(Score, Brought);
		}

		if (Refusal)
		{
			return MakeError(MoveTemp(*Refusal));
		}

		const FStoredPresets Presets = Brought.Stored();
		Refusal = DocumentShape::RefusalOf(DocumentShapes::Score(), FJsonValueObject(Document.GetValue()), FString(), {.Presets = Presets, .Capitals = ESearchCase::CaseSensitive, .bNamesRules = true, .KnownRight = &KnownRight});
		Refusal = Refusal ? Refusal : ScoreRules::RefusalOf(Score, KnownRight);
		Refusal = Refusal ? Refusal : RefusalOfRig(Score, Presets, KnownRight);

		if (const FString Written = Refusal ? FString() : Score.GetStringField(TEXT("Track")); !Refusal && Written != Music.Track())
		{
			Refusal = OpenedDocument::Breaking(TEXT("same-track"), TEXT("Track"), FString::Printf(TEXT(" is %s, another Track than that of the music, %s"), *Written, *Music.Track()));
		}

		Refusal = Refusal ? Refusal : RefusalOfShots(Score, Music);

		if (Refusal)
		{
			return MakeError(MoveTemp(*Refusal));
		}

		Next->Ready = bNamesTheSame ? Kept->Ready : ReadyIn(Score, Brought);
		Next->Clips = ClipsIn(Score, Next->Ready, Brought, KnownRight, Kept ? Kept->Clips : FKeptClips());
		FScoreDocument Played = PlayedIn(Score, Next->Text, Brought, Next->Clips);
		Refusal = RefusalOfPictures(Score, Next->Clips, Played.Screens);

		if (Refusal)
		{
			return MakeError(MoveTemp(*Refusal));
		}

		Kept = Next;

		return MakeValue(MoveTemp(Played));
	}
}
