#include "Documents/ScoreRules.h"

#include "Algo/AllOf.h"
#include "Algo/AnyOf.h"
#include "Containers/Map.h"
#include "Containers/Set.h"

#include "Backdrop.h"
#include "Documents/JsonLists.h"
#include "Documents/OpenedDocument.h"
#include "Score/ScoreLimits.h"

namespace Perihelion::ScoreRules
{
	using JsonLists::RefusalAmong;
	using OpenedDocument::Breaking;

	namespace
	{
		/**
		 * The most Clips of a Score, over all its Lanes.
		 */
		constexpr int32 MostClips = 4096;

		/**
		 * The largest number an entry or a preset has, above and below 0.
		 */
		constexpr double LargestNumber = 65535.0;

		/**
		 * The first projector of the gap columns, which stand after the three pairs.
		 */
		constexpr int32 FirstGapProjector = 6;

		/**
		 * The channels that are the light of heads, lasers, Strobes and Pixel lines.
		 */
		constexpr const TCHAR* LightChannels[] = {TEXT("Dimmer"), TEXT("Intensity"), TEXT("Level"), TEXT("Plates")};

		/**
		 * The kinds of Lanes that fire an effect, in the order of `EEffect`. A Score has one of each at most.
		 */
		constexpr const TCHAR* EffectLanes[] = {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets"), TEXT("SmokeColumns"), TEXT("SmokeBed"), TEXT("Confetti")};
		static_assert(UE_ARRAY_COUNT(EffectLanes) == static_cast<int32>(EEffect::Count));

		/**
		 * The lists of a Look whose light a reaction scales; its trusses have none.
		 */
		constexpr const TCHAR* AnsweringLists[] = {TEXT("Fixtures"), TEXT("Lasers"), TEXT("PixelLines"), TEXT("Screens"), TEXT("Strobes")};

		/**
		 * The lists of what a Score brings under names.
		 */
		constexpr const TCHAR* NamedLists[] = {TEXT("ColourPresets"), TEXT("ScreenPresets"), TEXT("Drawings"), TEXT("Positions"), TEXT("Looks")};

		/**
		 * What a Score brings under names, by those. A set or a map of the engine's strings looks them up
		 * without regard to capitals, which is what the names need, and the IDs have small letters alone.
		 */
		using FNamed = TMap<FString, const FJsonObject*>;

		/**
		 * The names of a Score's stored positions and Looks.
		 */
		struct FStoredParts
		{
			/**
			 * The stored positions.
			 */
			FNamed Positions;

			/**
			 * The Looks.
			 */
			FNamed Looks;
		};

		/**
		 * What a list of a Score brings, by its names.
		 */
		FNamed NamedIn(const FJsonObject& Score, const TCHAR* const List)
		{
			FNamed Named;

			for (const TSharedPtr<FJsonValue>& Each : JsonLists::In(Score, List))
			{
				Named.Add(Each->AsObject()->GetStringField(TEXT("Name")), Each->AsObject().Get());
			}

			return Named;
		}

		/**
		 * Whether two words are the same, capitals included, as the shapes take them.
		 */
		bool IsWord(const FString& Given, const TCHAR* const Word)
		{
			return Given.Equals(Word, ESearchCase::CaseSensitive);
		}

		/**
		 * The object that has the value of a field: a part of a command has its optional fields as
		 * objects of their own names (`"Gap": { "Gap": 4 }`), and the format its own as they are.
		 */
		const FJsonObject* HolderOf(const FJsonObject& Object, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonObject>* Wrapped = nullptr;

			return Object.TryGetObjectField(Field, Wrapped) ? Wrapped->Get() : &Object;
		}

		/**
		 * The word of a field, however it is written; none where the field is left out.
		 */
		FString WordIn(const FJsonObject& Object, const TCHAR* const Field)
		{
			FString Word;
			HolderOf(Object, Field)->TryGetStringField(Field, Word);

			return Word;
		}

		/**
		 * The beat a Clip or a span ends on.
		 */
		double EndOf(const FJsonObject& Span)
		{
			return Span.GetNumberField(TEXT("StartBeat")) + Span.GetNumberField(TEXT("LengthBeats"));
		}

		/**
		 * The path of the first field with one of some names in a value, however deep; none where it has none.
		 */
		TOptional<FString> PathOfNamed(const FJsonValue& Value, const TConstArrayView<const TCHAR*> Names, const FString& Path)
		{
			if (Value.Type == EJson::Array)
			{
				const TArray<TSharedPtr<FJsonValue>>& List = Value.AsArray();

				for (int32 Index = 0; Index < List.Num(); ++Index)
				{
					if (TOptional<FString> Found = PathOfNamed(*List[Index], Names, FString::Printf(TEXT("%s[%d]"), *Path, Index)))
					{
						return Found;
					}
				}

				return {};
			}

			if (Value.Type != EJson::Object)
			{
				return {};
			}

			for (const auto& [Key, Held] : Value.AsObject()->Values)
			{
				const FString Name(Key);
				FString Below = Path + TEXT(".");
				Below += Name;

				if (Algo::AnyOf(Names, [&Name](const TCHAR* const Wanted) {
					return IsWord(Name, Wanted);
				}))
				{
					return Below;
				}

				if (TOptional<FString> Found = PathOfNamed(*Held, Names, Below))
				{
					return Found;
				}
			}

			return {};
		}

		/**
		 * Why a value says something in vain: a number too large, or an object with nothing in
		 * it. A framing blade may be such an object, since its place in the list counts.
		 */
		TOptional<FRefusal> RefusalOfSaid(const FJsonValue& Value, const FString& Path, const bool bIsBlade = false)
		{
			if (Value.Type == EJson::Number && FMath::Abs(Value.AsNumber()) > LargestNumber)
			{
				return Breaking(TEXT("small-numbers"), Path, FString::Printf(TEXT(" is %.10g; a number is %.10g to %.10g"), Value.AsNumber(), -LargestNumber, LargestNumber));
			}

			if (Value.Type == EJson::Array)
			{
				const TArray<TSharedPtr<FJsonValue>>& List = Value.AsArray();

				for (int32 Index = 0; Index < List.Num(); ++Index)
				{
					if (TOptional<FRefusal> Refusal = RefusalOfSaid(*List[Index], FString::Printf(TEXT("%s[%d]"), *Path, Index), Path.EndsWith(TEXT(".Framing"), ESearchCase::CaseSensitive)))
					{
						return Refusal;
					}
				}
			}

			if (Value.Type != EJson::Object)
			{
				return {};
			}

			if (Value.AsObject()->Values.IsEmpty() && !bIsBlade)
			{
				return Breaking(TEXT("no-empty-object"), Path, TEXT(" is empty and says nothing: leave the field out"));
			}

			for (const auto& [Key, Held] : Value.AsObject()->Values)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfSaid(*Held, Path + TEXT(".") + FString(Key)))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why something may not have the `Id` it has: one of the same kind before it has it.
		 */
		TOptional<FRefusal> RefusalOfId(const FJsonObject& Part, const FString& Path, const TCHAR* const Rule, TSet<FString>& Ids)
		{
			const FString Id = Part.GetStringField(TEXT("Id"));
			bool bIsRepeated = false;
			Ids.Add(Id, &bIsRepeated);

			return bIsRepeated ? Breaking(Rule, Path + TEXT(".Id"), FString::Printf(TEXT(" is %s, which is given twice: each of a Score has one of its own"), *Id)) : TOptional<FRefusal>();
		}

		/**
		 * How many beats the Acts have together.
		 */
		double ActBeats(const FJsonObject& Score)
		{
			double Beats = 0.0;

			for (const TSharedPtr<FJsonValue>& Act : JsonLists::In(Score, TEXT("Acts")))
			{
				Beats += Act->AsObject()->GetNumberField(TEXT("Beats"));
			}

			return Beats;
		}

		/**
		 * Why the drop of an Act does not fit into it.
		 */
		TOptional<FRefusal> RefusalOfDrop(const FJsonObject& Act, const FString& Path)
		{
			const TSharedPtr<FJsonObject>* Drop = nullptr;

			if (!Act.TryGetObjectField(TEXT("Drop"), Drop))
			{
				return {};
			}

			const double Beat = (*Drop)->GetNumberField(TEXT("Beat"));
			const double Lift = (*Drop)->GetNumberField(TEXT("Lift"));

			if (const double PhraseBeats = Act.GetNumberField(TEXT("PhraseBeats")); Beat >= PhraseBeats)
			{
				return Breaking(TEXT("drop-in-phrase"), Path + TEXT(".Drop.Beat"), FString::Printf(TEXT(" is %.10g; a drop lands within its phrase, which is %.10g beats long"), Beat, PhraseBeats));
			}

			if (const double Energy = Act.GetNumberField(TEXT("Energy")); Energy + Lift > 1.0)
			{
				return Breaking(TEXT("drop-lift"), Path + TEXT(".Drop.Lift"), FString::Printf(TEXT(" is %.10g; a drop lifts the energy to 1 at most, and the Act has %.10g without it"), Lift, Energy));
			}

			return {};
		}

		/**
		 * Why the Acts do not fit together.
		 */
		TOptional<FRefusal> RefusalOfActs(const FJsonObject& Score)
		{
			TSet<FString> Ids;
			TOptional<FRefusal> Refusal = RefusalAmong(Score, FString(), TEXT("Acts"), [&Ids](const FJsonObject& Act, const FString& Path) {
				const TOptional<FRefusal> Found = RefusalOfDrop(Act, Path);

				return Found ? Found : RefusalOfId(Act, Path, TEXT("one-act-id"), Ids);
			});

			if (const double Beats = ActBeats(Score); !Refusal && Beats > ScoreLimits::MostBeats)
			{
				Refusal = Breaking(TEXT("acts-length"), TEXT("Acts"), FString::Printf(TEXT(" are %.10g beats long together, and a Show has %.10g at most"), Beats, ScoreLimits::MostBeats));
			}

			return Refusal;
		}

		/**
		 * Why the fades of a Clip do not fit into it. Those of an effect have none.
		 */
		TOptional<FRefusal> RefusalOfFades(const FJsonObject& Clip, const FString& Path)
		{
			if (!Clip.HasField(TEXT("FadeInBeats")))
			{
				return {};
			}

			const double In = Clip.GetNumberField(TEXT("FadeInBeats"));
			const double Length = Clip.GetNumberField(TEXT("LengthBeats"));
			FString Crossing;

			if (In > Length + BeatTolerance)
			{
				return Breaking(TEXT("fades-in-clip"), Path + TEXT(".FadeInBeats"), FString::Printf(TEXT(" is %.10g, longer than the Clip, which lasts %.10g beats"), In, Length));
			}

			if (const double Out = Clip.GetNumberField(TEXT("FadeOutBeats")); In + Out > Length + BeatTolerance)
			{
				return Breaking(TEXT("fades-in-clip"), Path + TEXT(".FadeOutBeats"), FString::Printf(TEXT(" is %.10g, and the fades are longer together than the Clip, which lasts %.10g beats"), Out, Length));
			}

			if (Clip.TryGetStringField(TEXT("Crossing"), Crossing) && IsWord(Crossing, TEXT("Cut")) && In != 0.0)
			{
				return Breaking(TEXT("cut-has-no-fade"), Path + TEXT(".FadeInBeats"), FString::Printf(TEXT(" is %.10g, and a cut takes no time"), In));
			}

			return {};
		}

		/**
		 * Whether an entry is a picture of the Screens, whose light is its own.
		 */
		bool IsPicture(const FJsonObject& Entry)
		{
			return Entry.HasField(TEXT("Preset")) || Entry.HasField(TEXT("Layers"));
		}

		/**
		 * Whether an entry has a phaser or a swing to step on. One that shows a
		 * screen preset may have one, which only the preset itself says.
		 */
		bool HasSteps(const TSharedPtr<FJsonValue>& Entry)
		{
			return Entry->AsObject()->HasField(TEXT("Preset")) || PathOfNamed(*Entry, {TEXT("Phaser"), TEXT("Swing")}, FString()).IsSet();
		}

		/**
		 * Whether an entry has light for the music to scale.
		 */
		bool HasLight(const TSharedPtr<FJsonValue>& Entry)
		{
			return IsPicture(*Entry->AsObject()) || PathOfNamed(*Entry, LightChannels, FString()).IsSet();
		}

		/**
		 * Why the reaction of a Clip finds nothing to change in what
		 * it plays: the lists of an object, its own or a Look's.
		 */
		TOptional<FRefusal> RefusalOfReaction(const FJsonObject& Clip, const FString& Path, const FJsonObject& Played, const TConstArrayView<const TCHAR*> Lists)
		{
			const TSharedPtr<FJsonObject>* Reaction = nullptr;

			if (!Clip.TryGetObjectField(TEXT("Reaction"), Reaction))
			{
				return {};
			}

			const FString Kind = (*Reaction)->GetStringField(TEXT("Kind"));
			const bool bSteps = IsWord(Kind, TEXT("Step"));

			if (Algo::AnyOf(Lists, [&Played, bSteps](const TCHAR* const List) {
				const TConstArrayView<TSharedPtr<FJsonValue>> Entries = JsonLists::In(Played, List);

				return bSteps ? Algo::AnyOf(Entries, HasSteps) : Algo::AnyOf(Entries, HasLight);
			}))
			{
				return {};
			}

			const FString Field = Path + TEXT(".Reaction.Kind");

			return bSteps ? Breaking(TEXT("step-has-phaser"), Field, TEXT(" is Step, which moves a phaser or a swing on, and the Clip has neither"))
						  : Breaking(TEXT("reaction-has-light"), Field, FString::Printf(TEXT(" is %s, which scales the light of the Clip, and no entry sets any"), *Kind));
		}

		/**
		 * Why an entry of heads does not name the heads of a group.
		 */
		TOptional<FRefusal> RefusalOfHeads(const FJsonObject& Entry, const FString& Path)
		{
			if (Entry.HasField(TEXT("Id")))
			{
				return Breaking(TEXT("head-in-group"), Path + TEXT(".Id"), TEXT(" is given; a single head is named by its group and its index in that"));
			}

			if (!Entry.HasField(TEXT("Group")))
			{
				return Breaking(TEXT("head-in-group"), Path + TEXT(".Group"), TEXT(" is missing; an entry names the group of its heads"));
			}

			return {};
		}

		/**
		 * Why an entry of heads may not name the stored position it does: the Score brings
		 * none of that name, or it has nothing for the entry's group.
		 */
		TOptional<FRefusal> RefusalOfPosition(const FJsonObject& Entry, const FString& Path, const FNamed& Positions)
		{
			FString Name;

			if (!Entry.TryGetStringField(TEXT("Position"), Name))
			{
				return {};
			}

			const FString Field = Path + TEXT(".Position");
			const FJsonObject* const* const Position = Positions.Find(Name);

			if (!Position)
			{
				return Breaking(TEXT("known-names"), Field, FString::Printf(TEXT(" is %s, and the Score brings no stored position of that name"), *Name));
			}

			const FString Group = WordIn(Entry, TEXT("Group"));
			const bool bHasGroup = Algo::AnyOf(JsonLists::In(**Position, TEXT("Entries")), [&Group](const TSharedPtr<FJsonValue>& Each) {
				return WordIn(*Each->AsObject(), TEXT("Group")) == Group;
			});

			return bHasGroup ? TOptional<FRefusal>() : Breaking(TEXT("position-has-group"), Field, FString::Printf(TEXT(" is %s, which has no entry for %s"), *Name, *Group));
		}

		/**
		 * Why a picture says for itself what its Clip says for all of them.
		 */
		TOptional<FRefusal> RefusalOfUse(const FJsonObject& Use, const FString& Path)
		{
			if (Use.HasField(TEXT("Crossing")))
			{
				return Breaking(TEXT("clip-crossing"), Path + TEXT(".Crossing"), TEXT(" is given; the pictures of a Clip come in as its own crossing and its fade in say"));
			}

			if (Use.HasField(TEXT("bIsResynced")))
			{
				return Breaking(TEXT("clip-resync"), Path + TEXT(".bIsResynced"), TEXT(" is given; the cycles of a Clip start with it, or as far in as its offset says"));
			}

			return {};
		}

		/**
		 * The projectors a Lane or an entry names, and the field that names them.
		 */
		struct FNamedProjectors
		{
			/**
			 * The field.
			 */
			const TCHAR* Field = TEXT("Bank");

			/**
			 * The first of them.
			 */
			int32 First = 0;

			/**
			 * How many there are, one after the other.
			 */
			int32 Count = 0;
		};

		/**
		 * The projectors a Lane or an entry names. An index is one of a gap column,
		 * and a gap column narrower than the bank it may be named with.
		 */
		FNamedProjectors ProjectorsOf(const FJsonObject& Naming)
		{
			/**
			 * The number a field holds; 0 where it is left out.
			 */
			const auto NumberIn = [&Naming](const TCHAR* const Field) {
				int32 Number = 0;

				return HolderOf(Naming, Field)->TryGetNumberField(Field, Number) ? Number : TOptional<int32>();
			};

			if (const TOptional<int32> Index = NumberIn(TEXT("Index")))
			{
				return {.Field = TEXT("Index"), .First = *Index, .Count = 1};
			}

			if (const TOptional<int32> Gap = NumberIn(TEXT("Gap")))
			{
				return {.Field = TEXT("Gap"), .First = FirstGapProjector + *Gap * 2, .Count = 2};
			}

			const FString Bank = WordIn(Naming, TEXT("Bank"));

			if (IsWord(Bank, TEXT("Low")))
			{
				return {.First = 0, .Count = 2};
			}

			if (IsWord(Bank, TEXT("Wing")))
			{
				return {.First = 2, .Count = 2};
			}

			if (IsWord(Bank, TEXT("Upper")))
			{
				return {.First = 4, .Count = 2};
			}

			return IsWord(Bank, TEXT("Gaps")) ? FNamedProjectors{.First = FirstGapProjector, .Count = Backdrop::GapCount * 2} : FNamedProjectors();
		}

		/**
		 * Why an entry reaches out of what its Lane plays.
		 */
		TOptional<FRefusal> RefusalOfGroup(const FJsonObject& Lane, const FString& Kind, const FJsonObject& Entry, const FString& Path)
		{
			if (IsWord(Kind, TEXT("Fixtures")))
			{
				const FString Group = WordIn(Lane, TEXT("Group"));
				const FString Named = WordIn(Entry, TEXT("Group"));

				return Named == Group ? TOptional<FRefusal>() : Breaking(TEXT("lane-group"), Path + TEXT(".Group"), FString::Printf(TEXT(" is %s; the Lane plays %s, and so do the entries of its Clips"), *Named, *Group));
			}

			if (IsWord(Kind, TEXT("Screens")))
			{
				const FString Surfaces = Lane.GetStringField(TEXT("Surfaces"));
				FString Named = TEXT("All");
				Entry.TryGetStringField(TEXT("Surfaces"), Named);

				return IsWord(Surfaces, TEXT("All")) || Named == Surfaces ? TOptional<FRefusal>()
																		  : Breaking(TEXT("lane-group"), Path + TEXT(".Surfaces"), FString::Printf(TEXT(" is %s; the Lane plays the panels %s, and so do the entries of its Clips"), *Named, *Surfaces));
			}

			if (!IsWord(Kind, TEXT("Lasers")))
			{
				return {};
			}

			const FNamedProjectors Played = ProjectorsOf(Lane);
			const FNamedProjectors Named = ProjectorsOf(Entry);

			return Named.Count == 0 || (Named.First >= Played.First && Named.First + Named.Count <= Played.First + Played.Count)
					   ? TOptional<FRefusal>()
					   : Breaking(TEXT("lane-group"), Path + TEXT(".") + Named.Field, FString::Printf(TEXT(" names other projectors than the Lane, which plays %d to %d"), Played.First, Played.First + Played.Count - 1));
		}

		/**
		 * Why a Clip is not right by itself.
		 */
		TOptional<FRefusal> RefusalOfClip(const FJsonObject& Lane, const FString& Kind, const FJsonObject& Clip, const FString& Path, const FStoredParts& Stored)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfFades(Clip, Path))
			{
				return Refusal;
			}

			if (IsWord(Kind, TEXT("Looks")))
			{
				const FString Name = Clip.GetStringField(TEXT("Look"));
				const FJsonObject* const* const Look = Stored.Looks.Find(Name);

				return Look ? RefusalOfReaction(Clip, Path, **Look, AnsweringLists) : Breaking(TEXT("known-names"), Path + TEXT(".Look"), FString::Printf(TEXT(" is %s, and the Score brings no Look of that name"), *Name));
			}

			const TOptional<FRefusal> Refusal = RefusalAmong(Clip, Path, TEXT("Entries"), [&Lane, &Kind, &Stored](const FJsonObject& Entry, const FString& EntryPath) {
				TOptional<FRefusal> Found = RefusalOfSaid(FJsonValueObject(MakeShared<FJsonObject>(Entry)), EntryPath);

				if (IsWord(Kind, TEXT("Fixtures")))
				{
					Found = Found ? Found : RefusalOfHeads(Entry, EntryPath);
					Found = Found ? Found : RefusalOfPosition(Entry, EntryPath, Stored.Positions);
				}

				if (IsWord(Kind, TEXT("Screens")))
				{
					Found = Found ? Found : RefusalOfUse(Entry, EntryPath);
				}

				return Found ? Found : RefusalOfGroup(Lane, Kind, Entry, EntryPath);
			});

			return Refusal ? Refusal : RefusalOfReaction(Clip, Path, Clip, {TEXT("Entries")});
		}

		/**
		 * Why the Clips of a Lane do not lie one after the other.
		 */
		TOptional<FRefusal> RefusalOfOrder(const FJsonObject& Lane, const FString& Path)
		{
			const FJsonObject* Before = nullptr;

			return RefusalAmong(Lane, Path, TEXT("Clips"), [&Before](const FJsonObject& Clip, const FString& ClipPath) {
				const FJsonObject* const Last = Before;
				Before = &Clip;
				const double Start = Clip.GetNumberField(TEXT("StartBeat"));

				return !Last || Start >= EndOf(*Last) - BeatTolerance
						   ? TOptional<FRefusal>()
						   : Breaking(TEXT("clips-in-order"), ClipPath + TEXT(".StartBeat"), FString::Printf(TEXT(" is %.10g, before %s, the Clip before it in its Lane, ends at beat %.10g"), Start, *Last->GetStringField(TEXT("Id")), EndOf(*Last)));
			});
		}

		/**
		 * A Clip or a span that is kept empty, on its Lane.
		 */
		struct FLaid
		{
			/**
			 * The beat it starts on.
			 */
			double StartBeat = 0.0;

			/**
			 * The beat it ends on.
			 */
			double EndBeat = 0.0;

			/**
			 * Its place among the spans; none for a Clip.
			 */
			TOptional<int32> Span;
		};

		/**
		 * Why the spans that a Lane keeps empty are not in order, or not empty. Only
		 * neighbours are compared, since a Lane may have thousands: where neither the
		 * Clips nor the spans overlap among themselves, one in the other is beside it.
		 */
		TOptional<FRefusal> RefusalOfKept(const FJsonObject& Lane, const FString& Path, const double ShowBeats)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Spans = JsonLists::In(Lane, TEXT("KeptEmpty"));
			TArray<FLaid> Laid;

			for (int32 Index = 0; Index < Spans.Num(); ++Index)
			{
				const FJsonObject& Span = *Spans[Index]->AsObject();
				const FString SpanPath = JsonLists::PathOf(Path, TEXT("KeptEmpty"), Index);
				const FLaid Kept{.StartBeat = Span.GetNumberField(TEXT("StartBeat")), .EndBeat = EndOf(Span), .Span = Index};

				if (Index > 0 && Kept.StartBeat <= Laid.Last().EndBeat + BeatTolerance)
				{
					return Breaking(TEXT("kept-empty-in-order"), SpanPath + TEXT(".StartBeat"), FString::Printf(TEXT(" is %.10g, and the span before it ends at beat %.10g: spans that touch are one"), Kept.StartBeat, Laid.Last().EndBeat));
				}

				if (Kept.EndBeat > ShowBeats + BeatTolerance)
				{
					return Breaking(TEXT("kept-empty-in-order"), SpanPath + TEXT(".LengthBeats"), FString::Printf(TEXT(" has the span end at beat %.10g, after the Acts, which end at beat %.10g"), Kept.EndBeat, ShowBeats));
				}

				Laid.Add(Kept);
			}

			if (Laid.IsEmpty())
			{
				return {};
			}

			for (const TSharedPtr<FJsonValue>& Clip : JsonLists::In(Lane, TEXT("Clips")))
			{
				Laid.Add({.StartBeat = Clip->AsObject()->GetNumberField(TEXT("StartBeat")), .EndBeat = EndOf(*Clip->AsObject()), .Span = {}});
			}

			Laid.StableSort([](const FLaid& First, const FLaid& Second) {
				return First.StartBeat < Second.StartBeat;
			});

			for (int32 Index = 1; Index < Laid.Num(); ++Index)
			{
				const FLaid& Before = Laid[Index - 1];
				const FLaid& After = Laid[Index];

				if (Before.Span.IsSet() != After.Span.IsSet() && After.StartBeat < Before.EndBeat - BeatTolerance)
				{
					return Breaking(TEXT("kept-empty-in-order"), JsonLists::PathOf(Path, TEXT("KeptEmpty"), Before.Span ? *Before.Span : *After.Span), TEXT(" has a Clip in it: the beats that a Clip plays leave the span"));
				}
			}

			return {};
		}

		/**
		 * Why the Lanes and their Clips do not fit together.
		 */
		TOptional<FRefusal> RefusalOfLanes(const FJsonObject& Score, const FStoredParts& Stored, const TSet<const FJsonObject*>& KnownRight)
		{
			const double ShowBeats = ActBeats(Score);
			TSet<FString> LaneIds;
			TSet<FString> ClipIds;
			TSet<FString> Effects;

			return RefusalAmong(Score, FString(), TEXT("Lanes"), [&](const FJsonObject& Lane, const FString& Path) {
				const FString Kind = Lane.GetStringField(TEXT("Kind"));
				bool bIsPlayed = false;

				if (TOptional<FRefusal> Refusal = RefusalOfId(Lane, Path, TEXT("one-lane-id"), LaneIds))
				{
					return Refusal;
				}

				if (EffectOf(Lane))
				{
					Effects.Add(Kind, &bIsPlayed);
				}

				if (bIsPlayed)
				{
					return TOptional<FRefusal>(Breaking(TEXT("one-lane-per-effect"), Path + TEXT(".Kind"), FString::Printf(TEXT(" is %s, and an effect has one Lane"), *Kind)));
				}

				if (IsWord(Kind, TEXT("Lasers")) && Lane.HasField(TEXT("Bank")) == Lane.HasField(TEXT("Gap")))
				{
					return TOptional<FRefusal>(Breaking(TEXT("laser-lane"), Path + TEXT(".Bank"), TEXT(" stands in place of a Gap: a Lane of lasers plays one of the two")));
				}

				if (IsWord(Kind, TEXT("Confetti")) && JsonLists::In(Lane, TEXT("Clips")).Num() > 1)
				{
					return TOptional<FRefusal>(Breaking(TEXT("one-confetti-shot"), Path + TEXT(".Clips[1]"), TEXT(" is a second shot of confetti, and a Show has one at most")));
				}

				if (TOptional<FRefusal> Refusal = RefusalAmong(Lane, Path, TEXT("Clips"), [&](const FJsonObject& Clip, const FString& ClipPath) {
					TOptional<FRefusal> Found = KnownRight.Contains(&Clip) ? TOptional<FRefusal>() : RefusalOfClip(Lane, Kind, Clip, ClipPath, Stored);
					Found = Found ? Found : RefusalOfId(Clip, ClipPath, TEXT("one-clip-id"), ClipIds);

					if (!Found && EndOf(Clip) > ShowBeats + BeatTolerance)
					{
						Found = Breaking(TEXT("clip-in-show"), ClipPath + TEXT(".LengthBeats"), FString::Printf(TEXT(" has the Clip end at beat %.10g, after the Acts, which end at beat %.10g"), EndOf(Clip), ShowBeats));
					}

					return Found;
				}))
				{
					return Refusal;
				}

				const TOptional<FRefusal> Refusal = RefusalOfOrder(Lane, Path);

				return Refusal ? Refusal : RefusalOfKept(Lane, Path, ShowBeats);
			});
		}

		/**
		 * Why a stored position does more than send heads somewhere to stand.
		 */
		TOptional<FRefusal> RefusalOfStill(const FJsonObject& Entry, const FString& Path)
		{
			const TSharedPtr<FJsonObject>* Parameters = nullptr;

			if (!Entry.TryGetObjectField(TEXT("Parameters"), Parameters))
			{
				return {};
			}

			for (const auto& [Key, Held] : (*Parameters)->Values)
			{
				const FString Name(Key);
				const FString Field = Path + TEXT(".Parameters.") + Name;
				const bool bPoints = IsWord(Name, TEXT("Pan")) || IsWord(Name, TEXT("Tilt"));

				if (const TOptional<FString> Moving = bPoints ? PathOfNamed(*Held, {TEXT("Phaser"), TEXT("Swing")}, Field) : Field)
				{
					return Breaking(TEXT("position-is-still"), *Moving, TEXT(" is given; a stored position has the values of pan and tilt alone, and nothing in it moves"));
				}
			}

			return {};
		}

		/**
		 * Why the stored positions are not right by themselves.
		 */
		TOptional<FRefusal> RefusalOfPositions(const FJsonObject& Score)
		{
			return RefusalAmong(Score, FString(), TEXT("Positions"), [](const FJsonObject& Position, const FString& Path) {
				return RefusalAmong(Position, Path, TEXT("Entries"), [](const FJsonObject& Entry, const FString& EntryPath) {
					const TOptional<FRefusal> Refusal = RefusalOfHeads(Entry, EntryPath);

					return Refusal ? Refusal : RefusalOfStill(Entry, EntryPath);
				});
			});
		}

		/**
		 * Why the Looks set nothing, or not what they may.
		 */
		TOptional<FRefusal> RefusalOfLooks(const FJsonObject& Score, const FNamed& Positions)
		{
			return RefusalAmong(Score, FString(), TEXT("Looks"), [&Positions](const FJsonObject& Look, const FString& Path) {
				// Beside its name and whether a person changed it, whatever it has is a list of what it sets.
				if (Look.Values.Num() <= 2)
				{
					return TOptional<FRefusal>(Breaking(TEXT("look-is-set"), Path + TEXT(".Name"), FString::Printf(TEXT(" is %s, and the Look sets nothing of the stage"), *Look.GetStringField(TEXT("Name")))));
				}

				const TOptional<FRefusal> Refusal = RefusalAmong(Look, Path, TEXT("Fixtures"), [&Positions](const FJsonObject& Entry, const FString& EntryPath) {
					const TOptional<FRefusal> Found = RefusalOfHeads(Entry, EntryPath);

					return Found ? Found : RefusalOfPosition(Entry, EntryPath, Positions);
				});

				return Refusal ? Refusal : RefusalAmong(Look, Path, TEXT("Screens"), RefusalOfUse);
			});
		}

		/**
		 * Why the names of a list of what a person changed or removed do not fit what the Score brings.
		 */
		TOptional<FRefusal> RefusalOfMarked(const TConstArrayView<TSharedPtr<FJsonValue>> Names, const FNamed& Brought, const FString& Path, const bool bIsChanged)
		{
			TSet<FString> Given;

			for (int32 Index = 0; Index < Names.Num(); ++Index)
			{
				const FString Name = Names[Index]->AsString();
				const FString Field = FString::Printf(TEXT("%s[%d]"), *Path, Index);
				bool bIsRepeated = false;
				Given.Add(Name, &bIsRepeated);

				if (bIsRepeated)
				{
					return Breaking(TEXT("one-name-once"), Field, FString::Printf(TEXT(" is %s, which is given twice: each is named once, capitals aside"), *Name));
				}

				if (Brought.Contains(Name) != bIsChanged)
				{
					return bIsChanged ? Breaking(TEXT("changed-names-are-there"), Field, FString::Printf(TEXT(" is %s, and the Score does not bring it"), *Name))
									  : Breaking(TEXT("removed-names-are-gone"), Field, FString::Printf(TEXT(" is %s, and the Score brings it"), *Name));
				}
			}

			return {};
		}

		/**
		 * Why what a person changed and removed does not fit what the Score brings.
		 */
		TOptional<FRefusal> RefusalOfByHand(const FJsonObject& Score)
		{
			const TSharedPtr<FJsonObject>* ByHand = nullptr;

			if (!Score.TryGetObjectField(TEXT("ByHand"), ByHand))
			{
				return {};
			}

			if (TOptional<FRefusal> Refusal = RefusalOfSaid(FJsonValueObject(*ByHand), TEXT("ByHand")))
			{
				return Refusal;
			}

			for (const TCHAR* const Mark : {TEXT("Changed"), TEXT("Removed")})
			{
				const TSharedPtr<FJsonObject>* Lists = nullptr;

				if (!(*ByHand)->TryGetObjectField(Mark, Lists))
				{
					continue;
				}

				for (const TCHAR* const List : NamedLists)
				{
					const FString Path = FString::Printf(TEXT("ByHand.%s.%s"), Mark, List);

					if (TOptional<FRefusal> Refusal = RefusalOfMarked(JsonLists::In(**Lists, List), NamedIn(Score, List), Path, IsWord(Mark, TEXT("Changed"))))
					{
						return Refusal;
					}
				}
			}

			return {};
		}

		/**
		 * Why the Score has too many Clips: it is asked before what goes through them all.
		 */
		TOptional<FRefusal> RefusalOfClipCount(const FJsonObject& Score)
		{
			int32 Count = 0;

			for (const TSharedPtr<FJsonValue>& Lane : JsonLists::In(Score, TEXT("Lanes")))
			{
				Count += JsonLists::In(*Lane->AsObject(), TEXT("Clips")).Num();
			}

			return Count <= MostClips ? TOptional<FRefusal>() : Breaking(TEXT("clip-count"), TEXT("Lanes"), FString::Printf(TEXT(" have %d Clips, and a Score has %d at most"), Count, MostClips));
		}
	}

	TOptional<FRefusal> RefusalOfNames(const FJsonObject& Score, const TCHAR* const List)
	{
		TSet<FString> Names;
		// A colour preset and a drawing hold what the stage's own rules bound to the last number.
		const bool bIsSaid = !IsWord(List, TEXT("ColourPresets")) && !IsWord(List, TEXT("Drawings"));

		return RefusalAmong(Score, FString(), List, [&Names, bIsSaid](const FJsonObject& Each, const FString& Path) {
			const FString Name = Each.GetStringField(TEXT("Name"));
			bool bIsRepeated = false;
			Names.Add(Name, &bIsRepeated);

			if (bIsRepeated)
			{
				return TOptional<FRefusal>(Breaking(TEXT("one-name-once"), Path + TEXT(".Name"), FString::Printf(TEXT(" is %s, which is given twice: each is named once, capitals aside"), *Name)));
			}

			return bIsSaid ? RefusalOfSaid(FJsonValueObject(MakeShared<FJsonObject>(Each)), Path) : TOptional<FRefusal>();
		});
	}

	FString PlayedBy(const FJsonObject& Lane)
	{
		return FString::JoinBy(TArray<const TCHAR*>{TEXT("Kind"), TEXT("Group"), TEXT("Surfaces"), TEXT("Bank"), TEXT("Gap")}, TEXT(" "), [&Lane](const TCHAR* const Field) {
			return WordIn(Lane, Field);
		});
	}

	TOptional<EEffect> EffectOf(const FJsonObject& Lane)
	{
		const FString Kind = Lane.GetStringField(TEXT("Kind"));

		for (int32 Effect = 0; Effect < static_cast<int32>(EEffect::Count); ++Effect)
		{
			if (IsWord(Kind, EffectLanes[Effect]))
			{
				return static_cast<EEffect>(Effect);
			}
		}

		return {};
	}

	TOptional<FRefusal> RefusalOf(const FJsonObject& Score, const TSet<const FJsonObject*>& KnownRight)
	{
		TOptional<FRefusal> Refusal = RefusalOfClipCount(Score);
		Refusal = Refusal ? Refusal : RefusalOfActs(Score);
		Refusal = Refusal ? Refusal : RefusalOfNames(Score, TEXT("Positions"));
		Refusal = Refusal ? Refusal : RefusalOfNames(Score, TEXT("Looks"));

		if (Refusal)
		{
			return Refusal;
		}

		const FStoredParts Stored{.Positions = NamedIn(Score, TEXT("Positions")), .Looks = NamedIn(Score, TEXT("Looks"))};
		Refusal = RefusalOfPositions(Score);
		Refusal = Refusal ? Refusal : RefusalOfLooks(Score, Stored.Positions);
		Refusal = Refusal ? Refusal : RefusalOfLanes(Score, Stored, KnownRight);

		return Refusal ? Refusal : RefusalOfByHand(Score);
	}
}
