#include "ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

#include "Documents/MusicReader.h"
#include "Documents/ScoreReader.h"

namespace Perihelion::ScoreExamples
{
	namespace
	{
		/**
		 * What a text of JSON holds, whatever its kind; null where it is empty.
		 */
		TSharedPtr<FJsonValue> ValueOf(const FString& Text)
		{
			return Text.IsEmpty() ? nullptr : Parsed(TEXT("{\"Value\":") + Text + TEXT("}"))->TryGetField(TEXT("Value"));
		}

		/**
		 * One step of a path: a field, or a place in the list that the steps before it lead to.
		 */
		struct FStep
		{
			/**
			 * The field; empty for a place.
			 */
			FString Field;

			/**
			 * The place.
			 */
			int32 Place = INDEX_NONE;
		};

		/**
		 * The steps of a path.
		 */
		TArray<FStep> StepsOf(const FString& Path)
		{
			TArray<FString> Parts;
			Path.Replace(TEXT("["), TEXT(".[")).ParseIntoArray(Parts, TEXT("."));
			TArray<FStep> Steps;

			for (const FString& Part : Parts)
			{
				Steps.Add(Part.StartsWith(TEXT("[")) ? FStep{.Place = FCString::Atoi(*Part + 1)} : FStep{.Field = Part});
			}

			return Steps;
		}

		/**
		 * A value with another at the end of some steps.
		 */
		TSharedPtr<FJsonValue> With(const TSharedPtr<FJsonValue>& Held, const TConstArrayView<FStep> Steps, const TSharedPtr<FJsonValue>& Value)
		{
			if (Steps.IsEmpty())
			{
				return Value;
			}

			const FStep& Step = Steps[0];
			const TConstArrayView<FStep> Rest = Steps.RightChop(1);

			if (Step.Field.IsEmpty())
			{
				TArray<TSharedPtr<FJsonValue>> List = Held->AsArray();

				if (!List.IsValidIndex(Step.Place))
				{
					List.Add(Value);
				}
				else if (const TSharedPtr<FJsonValue> Changed = With(List[Step.Place], Rest, Value))
				{
					List[Step.Place] = Changed;
				}
				else
				{
					List.RemoveAt(Step.Place);
				}

				return MakeShared<FJsonValueArray>(List);
			}

			const TSharedRef<FJsonObject> Object = Held ? Held->AsObject().ToSharedRef() : MakeShared<FJsonObject>();
			const TSharedPtr<FJsonValue> Changed = With(Object->TryGetField(Step.Field), Rest, Value);

			if (Changed)
			{
				Object->SetField(Step.Field, Changed);
			}
			else
			{
				Object->RemoveField(Step.Field);
			}

			return MakeShared<FJsonValueObject>(Object);
			// NOLINTNEXTLINE(clang-analyzer-cplusplus.NewDeleteLeaks): the check loses the count of the engine's shared pointers, which let go of what they hold here.
		}

		/**
		 * How often the hi-hat of the longest Score sounds, with a kick or a snare
		 * beside every eighth of its sounds: nearly as many sounds as a music may have.
		 */
		constexpr int32 HatsASecond = 16;

		/**
		 * The groups of heads and how many each has, as the format names them.
		 */
		constexpr TPair<const TCHAR*, int32> Groups[] = {
			{TEXT("Apron"), 55}, {TEXT("RearTruss"), 65}, {TEXT("Rails"), 49}, {TEXT("Ladders"), 26}, {TEXT("BackRow"), 29}, {TEXT("FlownFront"), 48}, {TEXT("FlownSecond"), 32}, {TEXT("FlownThird"), 48}, {TEXT("FlownRear"), 32}, {TEXT("GapColumns"), 114}};

		/**
		 * A Lane of the longest Score that plays no heads.
		 */
		struct FOtherLane
		{
			/**
			 * What it plays.
			 */
			const TCHAR* Kind;

			/**
			 * The entries its Clips take in turn.
			 */
			const TCHAR* Entries[2];
		};

		/**
		 * The entry of a picture on every LED panel that draws six a
		 * texel: two layers of moving noise with three echoes each.
		 */
		constexpr const TCHAR* DearPicture = TEXT(
			R"({"Surfaces":"All","Layers":[{"Name":"Back","Generator":"Plasma","Beats":{"Beats":8},"Effects":[{"Kind":"Echo","Count":{"Values":[3]}}]},{"Name":"Front","Generator":"Smoke","Blend":{"Blend":"Add"},"Level":{"Phaser":{"Beats":4,"Steps":[{"Value":0.2},{"Value":1}]}},"Effects":[{"Kind":"Echo","Count":{"Values":[3]}}]}]})");

		/**
		 * All of them.
		 */
		constexpr FOtherLane OtherLanes[] = {
			{TEXT(R"("Kind":"Lasers","Gap":4)"),
				{TEXT(R"({"Gap":{"Gap":4},"Parameters":{"Level":{"Values":[1,0.5]},"Width":{"Values":[40]},"Color":{"Values":[{"Preset":"Accent"}]}}})"),
					TEXT(R"({"Gap":{"Gap":4},"Parameters":{"Level":{"Phaser":{"Beats":2,"Phases":[0,360],"Steps":[{"Value":0},{"Value":1}]}},"Pan":{"Swing":{"Beats":8,"Phases":[0,180],"Steps":[{"Value":-20},{"Value":20}]}}}})")}},
			{TEXT(R"("Kind":"Lasers","Bank":"Low")"), {TEXT(R"({"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[1]},"Height":{"Values":[10]}}})"), TEXT(R"({"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[0.4]},"Roll":{"Values":[0,90]}}})")}},
			{TEXT(R"("Kind":"Strobes")"),
				{TEXT(R"({"Parameters":{"Intensity":{"Intensity":0.6},"Mode":{"Mode":"Flash"},"Rate":{"Rate":1},"SpreadAlong":{"SpreadAlong":0.5}}})"), TEXT(R"({"Parameters":{"Plates":{"Plates":0.3},"Mode":{"Mode":"Sparkle"},"Density":{"Density":0.05}}})")}},
			{TEXT(R"("Kind":"Strobes")"), {TEXT(R"({"Row":{"Row":1},"Parameters":{"Intensity":{"Intensity":0.2}}})"), TEXT(R"({"Column":{"Column":2},"Parameters":{"Intensity":{"Intensity":0.3},"Color":{"Color":{"Preset":"Key"}}}})")}},
			{TEXT(R"("Kind":"PixelLines")"), {TEXT(R"({"Parameters":{"Level":{"Level":0.8},"Source":{"Source":"Runner"},"Color":{"Color":{"Preset":"Accent"}},"Speed":{"Speed":10}}})"),
												 TEXT(R"({"Parameters":{"Level":{"Level":0.5},"Source":{"Source":"Wave"},"Color":{"Color":{"Preset":"Key"}}}})")}},
			{TEXT(R"("Kind":"PixelLines")"),
				{TEXT(R"({"Line":{"Line":3},"Parameters":{"Level":{"Level":1}}},{"From":{"From":3},"To":{"To":9},"Parameters":{"Color":{"Color":{"R":1,"G":0,"B":0}}}})"), TEXT(R"({"From":{"From":1},"To":{"To":5},"Parameters":{"Level":{"Level":0.3}}})")}},
			{TEXT(R"("Kind":"Rails")"), {TEXT(R"({"Index":2,"Parameters":{"Height":{"Height":9},"Tilt":{"Tilt":6}}},{"Index":5,"Parameters":{"Height":{"Height":8}}})"), TEXT(R"({"Index":2,"Parameters":{"Height":{"Height":6}}})")}},
			{TEXT(R"("Kind":"Flown")"), {TEXT(R"({"Index":1,"Parameters":{"Height":{"Height":12}}})"), TEXT(R"({"Index":1,"Parameters":{"Height":{"Height":18},"Travel":{"Travel":0.5}}})")}},
			// Six pictures each: the two Lanes reach the budget of 24
			// on every panel where both go from one Clip to the next.
			{TEXT(R"("Kind":"Screens","Surfaces":"All")"), {DearPicture, DearPicture}},
			{TEXT(R"("Kind":"Screens","Surfaces":"All")"), {DearPicture, DearPicture}},
		};

		/**
		 * How many beats the longest Score has: 7 minutes at 120 beats a minute and 8 at 150.
		 */
		constexpr int32 LongestBeats = 840 + 1200;
	}

	TArray<uint8> Bytes(const FString& File)
	{
		TArray<uint8> Read;
		FFileHelper::LoadFileToArray(Read, *FPaths::Combine(FPaths::ProjectDir(), TEXT("../../packages/score/examples"), File));

		return Read;
	}

	TSharedRef<FJsonObject> Json(const FString& File)
	{
		const TArray<uint8> Read = Bytes(File);

		return Parsed(FString(FUTF8ToTCHAR(reinterpret_cast<const ANSICHAR*>(Read.GetData()), Read.Num())));
	}

	TArray<uint8> BytesOf(const TSharedRef<FJsonObject>& Json)
	{
		FString Text;
		FJsonSerializer::Serialize(Json, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text));
		const FTCHARToUTF8 Written(*Text);

		return TArray<uint8>(reinterpret_cast<const uint8*>(Written.Get()), Written.Length());
	}

	TSharedRef<FJsonObject> Parsed(const FString& Text)
	{
		TSharedPtr<FJsonObject> Object;
		FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Object);

		return ensureMsgf(Object, TEXT("no JSON object: %s"), *Text.Left(200)) ? Object.ToSharedRef() : MakeShared<FJsonObject>();
		// NOLINTNEXTLINE(clang-analyzer-cplusplus.NewDeleteLeaks): the check loses the count of the engine's shared pointers, which let go of what they hold here.
	}

	void Set(const TSharedRef<FJsonObject>& Json, const FString& Path, const FString& Text)
	{
		With(MakeShared<FJsonValueObject>(Json), StepsOf(Path), ValueOf(Text));
	}

	TSharedRef<const FLoadedScore> Load(const TSharedRef<FJsonObject>& Music, const TSharedRef<FJsonObject>& Score)
	{
		TValueOrError<FMeasuredMusic, FRefusal> Measured = MusicReader::Read(BytesOf(Music));
		checkf(Measured.HasValue(), TEXT("%s"), *Measured.GetError().Message);
		TValueOrError<FScoreDocument, FRefusal> Document = ScoreReader::Read(BytesOf(Score), Measured.GetValue());
		checkf(Document.HasValue(), TEXT("%s"), *Document.GetError().Message);

		return MakeShared<const FLoadedScore>(MakeShared<const FMeasuredMusic>(Measured.StealValue()), Document.StealValue());
	}

	TSharedRef<const FLoadedScore> LoadPair(const FString& Name)
	{
		return Load(Json(Name + TEXT(".music.json")), Json(Name + TEXT(".score.json")));
	}

	TSharedRef<const FLoadedScore> LoadLanes(const TArray<FString>& Lanes, const TArray<FString>& Looks, const FString& Pair)
	{
		const TSharedRef<FJsonObject> Score = Json(Pair + TEXT(".score.json"));
		Set(Score, TEXT("ByHand"), FString());
		Set(Score, TEXT("Lanes"), TEXT("[") + FString::Join(Lanes, TEXT(",")) + TEXT("]"));
		Set(Score, TEXT("Looks"), TEXT("[") + FString::Join(Looks, TEXT(",")) + TEXT("]"));

		return Load(Json(Pair + TEXT(".music.json")), Score);
	}

	FString ClipOf(const TCHAR* const Id, const double Start, const double Length, const double FadeIn, const double FadeOut, const FString& Content)
	{
		return FString::Printf(TEXT(R"({"Id":"%s","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f,"FadeInBeats":%f,"FadeOutBeats":%f,%s})"), Id, Start, Length, FadeIn, FadeOut, *Content);
	}

	FString LaneOf(const FString& Kind, const TCHAR* const Id, const TArray<FString>& Clips)
	{
		return FString::Printf(TEXT(R"({"Kind":%s,"Id":"%s","Clips":[%s]})"), *Kind, Id, *FString::Join(Clips, TEXT(",")));
	}

	FShowFrame FrameAtBeat(const FLoadedScore& Score, const double Beat)
	{
		return Score.RigFrom(Score.StateAt(Score.Music().SecondsAt(Beat)));
	}

	TPair<TSharedRef<FJsonObject>, TSharedRef<FJsonObject>> Longest()
	{
		const TSharedRef<FJsonObject> Music = Json(TEXT("moments.music.json"));
		Set(Music, TEXT("LengthSeconds"), TEXT("900"));
		Set(Music, TEXT("Grid"), TEXT(R"({"Anchors":[{"Beat":0,"Seconds":0},{"Beat":840,"Seconds":420}],"Tempo":150})"));
		TArray<TSharedPtr<FJsonValue>> Onsets;

		for (int32 Index = 0; Index < 900 * HatsASecond; ++Index)
		{
			if (Index % 8 == 0)
			{
				Onsets.Add(ValueOf(FString::Printf(TEXT(R"({"Kind":"%s","Seconds":%f,"Strength":%f})"), Index % 16 == 0 ? TEXT("Kick") : TEXT("Snare"), Index / static_cast<double>(HatsASecond), 0.5 + (Index % 5) / 10.0)));
			}

			Onsets.Add(ValueOf(FString::Printf(TEXT(R"({"Kind":"Hat","Seconds":%f,"Strength":%f})"), Index / static_cast<double>(HatsASecond), 0.5 + (Index % 5) / 10.0)));
		}

		Music->SetArrayField(TEXT("Onsets"), Onsets);
		TArray<TSharedPtr<FJsonValue>> Energy;

		for (int32 Index = 0; Index <= 3600; ++Index)
		{
			Energy.Add(MakeShared<FJsonValueNumber>(0.5 + 0.5 * FMath::Sin(Index / 60.0)));
		}

		Music->SetArrayField(TEXT("Energy"), Energy);

		const TSharedRef<FJsonObject> Score = Json(TEXT("moments.score.json"));
		Set(Score, TEXT("Acts"), TEXT("[]"));
		Set(Score, TEXT("ByHand"), FString());
		Set(Score, TEXT("Lanes"), TEXT("[]"));

		constexpr int32 ActBeats = 32;
		constexpr int32 ActCount = LongestBeats / ActBeats;

		for (int32 Act = 0; Act < ActCount; ++Act)
		{
			// The last takes up the rest.
			const int32 Beats = Act == ActCount - 1 ? LongestBeats - Act * ActBeats : ActBeats;
			Set(Score, FString::Printf(TEXT("Acts[%d]"), Act),
				FString::Printf(
					TEXT(
						R"({"Id":"act-%d","bIsChangedByHand":false,"Beats":%d,"PhraseBeats":16,"Drop":{"Beat":8,"Lift":0.2},"Energy":0.5,"bIsCheered":true,"WallRide":1,"AudienceRide":1,"Palette":{"Primary":{"R":%f,"G":0.5,"B":1},"Secondary":{"R":1,"G":%f,"B":0}}})"),
					Act, Beats, static_cast<double>(Act) / ActCount, static_cast<double>(Act) / ActCount));
		}

		constexpr int32 LaneCount = 2 * UE_ARRAY_COUNT(Groups);
		constexpr int32 ClipsALane = 2000 / LaneCount;
		constexpr double ClipBeats = static_cast<double>(LongestBeats) / ClipsALane;

		for (int32 Lane = 0; Lane < LaneCount; ++Lane)
		{
			const auto& [Group, Heads] = Groups[Lane % UE_ARRAY_COUNT(Groups)];
			const bool bIsWash = Lane < LaneCount / 2;
			TArray<FString> Clips;

			for (int32 Clip = 0; Clip < ClipsALane; ++Clip)
			{
				const TCHAR* const Reactions[] = {TEXT(""), TEXT(R"("Reaction":{"Kind":"Strike","Onset":"Hat","RingBeats":16},)"), TEXT(R"("Reaction":{"Kind":"Step","Onset":"Hat"},)"), TEXT(R"("Reaction":{"Kind":"Energy","QuietLevel":0.2,"LoudLevel":1},)")};
				const FString Entry =
					bIsWash
						? FString::Printf(
							  TEXT(R"({"Group":{"Group":"%s"},"Parameters":{"Color":{"Values":[{"Preset":"Key"},{"Preset":"Accent"}]},"Dimmer":{"Values":[0.3,0.8]},"Pan":{"Values":[-60,60]},"Tilt":{"Values":[20,40]},"Zoom":{"Values":[25]}}})"), Group)
						: FString::Printf(
							  TEXT(
								  R"({"Group":{"Group":"%s"},"Selection":{"Every":2},"Parameters":{"Dimmer":{"Phaser":{"Beats":4,"Phases":[0,360],"Steps":[{"Value":0},{"Value":1}]}},"Pan":{"Swing":{"Beats":8,"Phases":[0,180],"Steps":[{"Value":-20},{"Value":20}]}},"Color":{"Phaser":{"Beats":8,"Phases":[0,360],"Steps":[{"Value":{"Preset":"Key"}},{"Value":{"Preset":"Accent"}}]}}}},{"Group":{"Group":"%s"},"Index":{"Index":%d},"Parameters":{"Dimmer":{"Values":[1]}}})"),
							  Group, Group, Clip % Heads);
				Clips.Add(FString::Printf(TEXT(R"({"Id":"clip-%d-%d","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f,"FadeInBeats":4,"FadeOutBeats":%d,%s"Entries":[%s]})"), Lane, Clip, Clip * ClipBeats, ClipBeats, bIsWash ? 0 : 4,
					Reactions[bIsWash ? Clip % 2 : Clip % 4], *Entry));
			}

			Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), FString::Printf(TEXT(R"({"Kind":"Fixtures","Id":"lane-%d","Group":"%s","Clips":[%s]})"), Lane, Group, *FString::Join(Clips, TEXT(","))));
		}

		int32 Lane = LaneCount;

		for (const TCHAR* const Effect : {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets"), TEXT("SmokeColumns"), TEXT("SmokeBed")})
		{
			TArray<FString> Clips;
			// A smoke machine heats up for a minute between two bursts, which is 150 beats at the faster tempo.
			const int32 Every = FString(Effect).StartsWith(TEXT("Smoke")) ? FMath::CeilToInt32(152.0 / ClipBeats) : 1;

			for (int32 Clip = 0; Clip < ClipsALane; Clip += Every)
			{
				Clips.Add(FString::Printf(TEXT(R"({"Id":"clip-%d-%d","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":1})"), Lane, Clip, Clip * ClipBeats));
			}

			Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), FString::Printf(TEXT(R"({"Kind":"%s","Id":"lane-%d","Clips":[%s]})"), Effect, Lane, *FString::Join(Clips, TEXT(","))));
			++Lane;
		}

		// Its pieces still fall as the last of the moments that are measured comes.
		Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), LaneOf(TEXT("\"Confetti\""), TEXT("confetti"), {TEXT(R"({"Id":"confetti","bIsChangedByHand":false,"StartBeat":1980,"LengthBeats":2})")}));
		++Lane;

		for (const TCHAR* const Id : {TEXT("looks-over"), TEXT("looks-under")})
		{
			TArray<FString> Clips;

			for (int32 Clip = 0; Clip < ClipsALane; ++Clip)
			{
				Clips.Add(FString::Printf(TEXT(R"({"Id":"%s-%d","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f,"FadeInBeats":4,"FadeOutBeats":4,"Look":"%s"})"), Id, Clip, Clip * ClipBeats, ClipBeats, Clip % 2 == 0 ? TEXT("Low") : TEXT("High")));
			}

			Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), LaneOf(TEXT("\"Looks\""), Id, Clips));
			++Lane;
		}

		// The Screens come last: a Spec changes a Clip of the topmost Lane.
		for (const auto& [Kind, Entries] : OtherLanes)
		{
			const FStringView Named(Kind);
			const TCHAR* More = TEXT(R"("Reaction":{"Kind":"Strike","Onset":"Hat","RingBeats":16},)");
			TArray<FString> Clips;

			if (Named.Contains(TEXT("Screens")))
			{
				More = TEXT("\"Crossing\":\"Wipe\",");
			}
			else if (Named.Contains(TEXT("Rails")) || Named.Contains(TEXT("Flown")))
			{
				More = TEXT("");
			}

			for (int32 Clip = 0; Clip < ClipsALane; ++Clip)
			{
				Clips.Add(FString::Printf(TEXT(R"({"Id":"clip-%d-%d","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f,"FadeInBeats":4,"FadeOutBeats":0,%s"Entries":[%s]})"), Lane, Clip, Clip * ClipBeats, ClipBeats, More, Entries[Clip % 2]));
			}

			Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), FString::Printf(TEXT(R"({%s,"Id":"lane-%d","Clips":[%s]})"), Kind, Lane, *FString::Join(Clips, TEXT(","))));
			++Lane;
		}

		return {Music, Score};
	}
}

#endif
