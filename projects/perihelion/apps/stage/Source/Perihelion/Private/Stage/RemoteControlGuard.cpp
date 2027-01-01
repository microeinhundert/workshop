#include "Stage/RemoteControlGuard.h"

#include "Dom/JsonObject.h"
#include "HttpRequestHandler.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "IWebRemoteControlModule.h"
#include "Logging/StructuredLog.h"
#include "Misc/WildcardString.h"
#include "Modules/ModuleManager.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "RCAllowedRemoteFunctionCall.h"
#include "RCAllowedRemoteFunctionCallUtilities.h"
#include "RemoteControlSettings.h"
#include "RemoteControlWebsocketRoute.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "UObject/StructOnScope.h"
#include "UObject/UnrealType.h"

#include "PerihelionStage.h"
#include "Stage/CommandFields.h"
#include "Stage/CommandRules.h"
#include "Stage/DrawingMessage.h"
#include "Stage/DrawingQueue.h"
#include "Stage/StageLog.h"
#include "Stage/StoredPresets.h"

namespace Perihelion::RemoteControlGuard
{
	using CommandFields::FieldOf;
	using CommandFields::FJsonEntry;
	using CommandFields::NumberOf;
	using CommandFields::Read;
	using CommandFields::RefusalOfValue;

	namespace
	{
		/**
		 * The route that lists Remote Control's routes, which a client
		 * may read. Beside this one it reaches only the two below.
		 */
		const FStringView InfoRoute = TEXTVIEW("/remote/info");

		/**
		 * The route that calls a function of an object, which a client may use on the stage actor (`RefusalOfCall`).
		 */
		const FStringView CallRoute = TEXTVIEW("/remote/object/call");

		/**
		 * The route that reads a property of an object, which a
		 * client may use for the stage's state (`RefusalOfProperty`).
		 */
		const FStringView PropertyRoute = TEXTVIEW("/remote/object/property");

		/**
		 * The WebSocket messages that reach objects without passing Remote Control's router
		 * (`WebSocketMessageHandler.cpp`, `RegisterRoutes`).
		 */
		constexpr const TCHAR* UnroutedMessages[] = {
			TEXT("object.call"),
			TEXT("preset.property.modify"),
			TEXT("preset.register"),
			TEXT("preset.unregister"),
			TEXT("preset.transient.autodestroy"),
			TEXT("actors.register"),
			TEXT("actors.unregister"),
			TEXT("transaction.begin"),
			TEXT("transaction.end"),
		};

		/**
		 * The header Remote Control marks a request with that a WebSocket
		 * message or a batch wraps (WebRemoteControlInternalUtils.h).
		 */
		const FString WrappedRequestHeader = TEXT("UE-Wrapped-Request");

		/**
		 * The handle of the preprocessor while it is registered.
		 */
		FDelegateHandle PreprocessorHandle;

		TSharedRef<FJsonObject> WithoutDefaults(const UStruct& Struct, const FJsonObject& Object);

		/**
		 * A field's value without what says nothing in it: the fields of an
		 * object and of a list's objects that hold what their struct starts with.
		 */
		TSharedRef<FJsonValue> WithoutDefaults(const FProperty& Field, const TSharedRef<FJsonValue>& Value)
		{
			const TSharedPtr<FJsonObject>* Object = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field); Struct && Value->Type == EJson::Object && Value->TryGetObject(Object))
			{
				return MakeShared<FJsonValueObject>(WithoutDefaults(*Struct->Struct, **Object));
			}

			if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field); Array && Value->Type == EJson::Array && Value->TryGetArray(Entries))
			{
				TArray<TSharedPtr<FJsonValue>> Kept;

				for (const TSharedPtr<FJsonValue>& Entry : *Entries)
				{
					Kept.Add(WithoutDefaults(*Array->Inner, Entry.ToSharedRef()));
				}

				return MakeShared<FJsonValueArray>(Kept);
			}

			return Value;
		}

		/**
		 * Whether a field's value, without the defaults in it, is what the field holds where it is left out: an empty
		 * list, an empty name, an empty object, or the number or the truth value its struct starts with.
		 */
		bool IsDefault(const FProperty& Field, const FJsonValue& Value, const void* const Defaults)
		{
			const TSharedPtr<FJsonObject>* Object = nullptr;

			switch (Value.Type)
			{
				case EJson::String:
					return Field.IsA<FStrProperty>() && Value.AsString().IsEmpty();
				case EJson::Array:
					return Field.IsA<FArrayProperty>() && Value.AsArray().IsEmpty();
				case EJson::Object:
					return (Field.IsA<FStructProperty>() || Field.IsA<FOptionalProperty>()) && Value.TryGetObject(Object) && (*Object)->Values.IsEmpty();
				case EJson::Boolean:
				{
					const FBoolProperty* const Bool = CastField<FBoolProperty>(&Field);

					return Bool != nullptr && Bool->GetPropertyValue_InContainer(Defaults) == Value.AsBool();
				}
				case EJson::Number:
				{
					const FNumericProperty* const Numeric = CastField<FNumericProperty>(&Field);

					if (!Numeric)
					{
						return false;
					}

					return Value.AsNumber() == NumberOf(*Numeric, Defaults);
				}
				default:
					return false;
			}
		}

		/**
		 * An object that stands for a struct without the fields that hold what they hold where they are left out. The
		 * stage writes every field of what it reports, so what it reported can be sent back.
		 */
		TSharedRef<FJsonObject> WithoutDefaults(const UStruct& Struct, const FJsonObject& Object)
		{
			const FStructOnScope Defaults(&Struct);
			const TSharedRef<FJsonObject> Kept = MakeShared<FJsonObject>();

			for (const FJsonEntry& Entry : Object.Values)
			{
				const FProperty* const Field = FieldOf(Struct, FString(*Entry.Key));
				const TSharedRef<FJsonValue> Value = Field ? WithoutDefaults(*Field, Entry.Value.ToSharedRef()) : Entry.Value.ToSharedRef();

				if (!Field || !IsDefault(*Field, *Value, Defaults.GetStructMemory()))
				{
					Kept->Values.Add(Entry.Key, Value);
				}
			}

			return Kept;
		}

		/**
		 * A request's body as a JSON object, none where it is not one.
		 */
		TSharedPtr<FJsonObject> ObjectOf(const FStringView Body)
		{
			TSharedPtr<FJsonObject> Object;
			FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::CreateFromView(Body), Object);

			return Object;
		}

		/**
		 * Whether a property is part of the stage actor's own state: declared
		 * on the stage actor itself and readable, never writable, from outside.
		 */
		bool IsStageState(const FProperty& Property)
		{
			return Property.GetOwnerClass() == APerihelionStage::StaticClass() && Property.HasAllPropertyFlags(CPF_BlueprintVisible | CPF_BlueprintReadOnly);
		}

		/**
		 * The names of the stage actor's state, as a refusal lists them: `Seconds, View and ControlSource`.
		 */
		FString StageStateNames()
		{
			TArray<FString> Names;

			for (TFieldIterator<FProperty> Property(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Property; ++Property)
			{
				if (IsStageState(**Property))
				{
					Names.Add(Property->GetName());
				}
			}

			const FString Last = Names.Num() > 1 ? Names.Pop() : FString();

			return Last.IsEmpty() ? FString::Join(Names, TEXT(", ")) : FString::Join(Names, TEXT(", ")) + TEXT(" and ") + Last;
		}

		/**
		 * Why a property request may not go on: it writes, or it reads anything but the stage actor's own state.
		 */
		TOptional<FRefusal> RefusalOfProperty(const FJsonObject& Request)
		{
			FString Access;
			bool bIsReset = false;

			if (Request.HasField(TEXT("propertyValue")) || (Request.TryGetStringField(TEXT("access"), Access) && Access != TEXT("READ_ACCESS") && Access != TEXT("NO_ACCESS")) || (Request.TryGetBoolField(TEXT("resetToDefault"), bIsReset) && bIsReset))
			{
				return Refused(TEXT("A property is only read through Remote Control: the stage is driven by its functions."));
			}

			FString ObjectPath;
			FString PropertyName;
			Request.TryGetStringField(TEXT("objectPath"), ObjectPath);
			Request.TryGetStringField(TEXT("propertyName"), PropertyName);
			const UObject* const Object = ObjectPath.IsEmpty() ? nullptr : StaticFindObject(UObject::StaticClass(), nullptr, *ObjectPath);
			// Without a property name Remote Control answers every property of the object, so a read names one.
			const FProperty* const Property = Object && Object->IsA<APerihelionStage>() && !PropertyName.IsEmpty() ? FindFProperty<FProperty>(APerihelionStage::StaticClass(), FName(PropertyName)) : nullptr;

			if (!Property || !IsStageState(*Property))
			{
				return Refused(FString::Printf(TEXT("%s of %s is not the stage's state: only the stage actor's %s are read."), PropertyName.IsEmpty() ? TEXT("Every property") : *PropertyName, *ObjectPath, *StageStateNames()));
			}

			return {};
		}

		/**
		 * The entries a command lists in a field, none where it leaves the
		 * field out; the field checks took them, so each is an object.
		 */
		TConstArrayView<TSharedPtr<FJsonValue>> EntriesOf(const FJsonObject& Parameters, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonObject>* Command = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			return Parameters.TryGetObjectField(TEXT("Command"), Command) && (*Command)->TryGetArrayField(Field, Entries) ? TConstArrayView<TSharedPtr<FJsonValue>>(*Entries) : TConstArrayView<TSharedPtr<FJsonValue>>();
		}

		/**
		 * The first refusal among the entries a command lists in a field, each by its path.
		 */
		template <typename RuleType> TOptional<FRefusal> RefusalAmong(const FJsonObject& Parameters, const TCHAR* const Field, const RuleType& Rule)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Entries = EntriesOf(Parameters, Field);

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				if (TOptional<FRefusal> Refusal = Rule(*Entries[Entry]->AsObject(), FString::Printf(TEXT("Command.%s[%d]"), Field, Entry)))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why the entries of a `SetFixtures` command may not reach the desk, checked
		 * after the field checks: what they name first, and then their selections.
		 */
		TOptional<FRefusal> RefusalOfFixtures(const FJsonObject& Parameters)
		{
			const TOptional<FRefusal> Refusal = RefusalAmong(Parameters, TEXT("Fixtures"), &CommandFields::RefusalOfFixturePlace);

			return Refusal ? Refusal : RefusalAmong(Parameters, TEXT("Fixtures"), &CommandFields::RefusalOfFixtureSelection);
		}

		/**
		 * Why the entries of a `SetLasers` command may not, checked the same way.
		 */
		TOptional<FRefusal> RefusalOfLasers(const FJsonObject& Parameters)
		{
			const TOptional<FRefusal> Refusal = RefusalAmong(Parameters, TEXT("Lasers"), &CommandFields::RefusalOfLaserPlace);

			return Refusal ? Refusal : RefusalAmong(Parameters, TEXT("Lasers"), &CommandFields::RefusalOfLaserSelection);
		}

		/**
		 * What the entries of a command that stores presets or drawings give, by the field of what they store.
		 */
		TArray<CommandRules::FGivenEntry> GivenEntries(const FJsonObject& Parameters, const TCHAR* const List, const TCHAR* const Content)
		{
			TArray<CommandRules::FGivenEntry> Given;

			for (const TSharedPtr<FJsonValue>& Entry : EntriesOf(Parameters, List))
			{
				const FJsonObject& Fields = *Entry->AsObject();
				CommandRules::FGivenEntry& Each = Given.AddDefaulted_GetRef();
				Fields.TryGetStringField(TEXT("Name"), Each.Name);
				Each.bHasContent = Fields.HasField(Content);
			}

			return Given;
		}

		/**
		 * The command among a function's parameters as the desk gets it. The field checks took it.
		 */
		template <typename CommandType> CommandType CommandOf(const FJsonObject& Parameters)
		{
			const TSharedPtr<FJsonObject>* Command = nullptr;

			return Parameters.TryGetObjectField(TEXT("Command"), Command) ? Read<CommandType>(**Command) : CommandType();
		}

		/**
		 * Whether the project's list lets a client call a function of the stage
		 * (`Config/DefaultRemoteControl.ini`), as the engine checks it for every call it makes itself.
		 */
		bool IsListed(const APerihelionStage& Stage, const UFunction& Function)
		{
			const UE::RemoteControl::FRCRemoteFunctionCallParams Call = UE::RemoteControl::MakeRemoteFunctionCallParams(&Stage, &Function);

			return GetDefault<URemoteControlSettings>()->CustomAllowedRemoteFunctionCalls.ContainsByPredicate([&Call](const FRCAllowedRemoteFunctionCall& Allowed) {
				return UE::RemoteControl::IsRemoteFunctionCallAllowed(Call, Allowed);
			});
		}

		/**
		 * The command that stores drawings, of the parameters that were found to hold one.
		 * It is not read as the other commands are, which would copy each text three times.
		 */
		FPerihelionScreenDrawings DrawingsOf(const FJsonObject& Parameters)
		{
			FPerihelionScreenDrawings Command;

			for (const TSharedPtr<FJsonValue>& Entry : EntriesOf(Parameters, TEXT("Drawings")))
			{
				FPerihelionScreenDrawing& Drawing = Command.Drawings.AddDefaulted_GetRef();
				Entry->AsObject()->TryGetStringField(TEXT("Name"), Drawing.Name);
				Entry->AsObject()->TryGetStringField(TEXT("Svg"), Drawing.Svg);
			}

			return Command;
		}

		/**
		 * What becomes of a call: it is refused where it is not one of the stage actor's own functions on the stage
		 * actor or its parameters may not reach it, and kept from the engine where it stores drawings.
		 */
		FJudgement JudgementOfCall(const FJsonObject& Request, const EHttpServerRequestVerbs Verb)
		{
			FString ObjectPath;
			FString FunctionName;
			Request.TryGetStringField(TEXT("objectPath"), ObjectPath);
			Request.TryGetStringField(TEXT("functionName"), FunctionName);
			UObject* const Object = ObjectPath.IsEmpty() ? nullptr : StaticFindObject(UObject::StaticClass(), nullptr, *ObjectPath);
			const UFunction* const Function = Object && Object->IsA<APerihelionStage>() ? Object->FindFunction(FName(FunctionName)) : nullptr;

			if (!Function || Function->GetOuterUClass() != APerihelionStage::StaticClass())
			{
				return MakeError(Refused(FString::Printf(TEXT("%s on %s is not a function of the stage actor; only the stage actor's own functions are called."), *FunctionName, *ObjectPath)));
			}

			const bool bIsStoring = Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenDrawings);
			// Every other command that is left out stands as its struct starts, which the desk takes.
			const bool bNeedsCommand = bIsStoring || Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadTrack) || Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadShow);
			const TSharedPtr<FJsonObject>* Parameters = nullptr;

			if (!bNeedsCommand && !Request.HasField(TEXT("parameters")))
			{
				return MakeValue();
			}

			if (!Request.TryGetObjectField(TEXT("parameters"), Parameters))
			{
				return MakeError(Refused(TEXT("parameters is not an object.")));
			}

			APerihelionStage& Stage = *CastChecked<APerihelionStage>(Object);

			if (TOptional<FRefusal> Refusal = RefusalOf(*Function, **Parameters, Stage.StoredPresets()))
			{
				return MakeError(MoveTemp(*Refusal));
			}

			if (Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetTransport))
			{
				const TOptional<int32> TrackIndex = CommandOf<FPerihelionTransport>(**Parameters).TrackIndex;

				if (TrackIndex && *TrackIndex >= Stage.TrackCount())
				{
					return MakeError(Refused(TEXT("Command.TrackIndex"), FString::Printf(TEXT(" is %d, and the Show is played to %d Tracks, counted from 0."), *TrackIndex, Stage.TrackCount())));
				}
			}

			if (!bIsStoring)
			{
				return MakeValue();
			}

			// The engine's own checks of a call, which this one never gets to.
			if (Verb != EHttpServerRequestVerbs::VERB_PUT)
			{
				return MakeError(Refused(TEXT("SetScreenDrawings is called with PUT.")));
			}

			if (!IsListed(Stage, *Function))
			{
				return MakeError(Refused(TEXT("SetScreenDrawings is not on the project's list of functions a client may call.")));
			}

			return MakeValue(FStoring{.Stage = &Stage, .Command = DrawingsOf(**Parameters)});
		}

		/**
		 * An origin as the engine's origin check compares it:
		 * without its scheme, a leading `www.` and a trailing slash.
		 */
		FString SimplifiedOrigin(FString Origin)
		{
			for (const TCHAR* const Prefix : {TEXT("https://www."), TEXT("http://www."), TEXT("https://"), TEXT("http://")})
			{
				Origin.RemoveFromStart(Prefix);
			}

			Origin.RemoveFromEnd(TEXT("/"));

			return Origin;
		}

		/**
		 * Whether a request's origin passes the engine's origin check
		 * (RemoteControlDefaultPreprocessors.cpp, IPValidationPreprocessor): a request without
		 * one, or with one that matches the allowed origin, or any where the engine checks none.
		 */
		bool IsOriginAllowed(const FHttpServerRequest& Request)
		{
			const URemoteControlSettings& Settings = *GetDefault<URemoteControlSettings>();
			const TArray<FString>* const Origins = Request.Headers.Find(TEXT("Origin"));

			if (!Settings.bRestrictServerAccess || !Origins)
			{
				return true;
			}

			if (Origins->Num() != 1 || (*Origins)[0].Contains(TEXT(",")))
			{
				return false;
			}

			const FString Origin = (*Origins)[0].TrimStartAndEnd();

			if (Origin.IsEmpty() || Origin.Contains(TEXT(" ")) || Origin.Contains(TEXT("\t")))
			{
				return false;
			}

			return Settings.AllowedOrigin == TEXT("*") || FWildcardString(SimplifiedOrigin(Settings.AllowedOrigin)).IsMatch(SimplifiedOrigin(Origin));
		}

		/**
		 * What becomes of a request of Remote Control's router, whose
		 * body is decoded only where it is no longer than any command.
		 */
		FJudgement JudgementOfRequest(const FHttpServerRequest& Request)
		{
			// A request a WebSocket message or a batch wraps carries its body as the engine's own characters, every
			// other request as UTF-8 (WebRemoteControlInternalUtils.h, DeserializeRequest).
			if (Request.Headers.Contains(WrappedRequestHeader))
			{
				return JudgementOf(Request.RelativePath.GetPath(), Request.Verb, FStringView(reinterpret_cast<const TCHAR*>(Request.Body.GetData()), Request.Body.Num() / static_cast<int32>(sizeof(TCHAR))));
			}

			const UTF8CHAR* const Bytes = reinterpret_cast<const UTF8CHAR*>(Request.Body.GetData());

			// A character takes a byte at least, so only a longer body is counted.
			if (Request.Body.Num() > MostCharacters)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfLength(FPlatformString::ConvertedLength<TCHAR>(Bytes, Request.Body.Num())))
				{
					return MakeError(MoveTemp(*Refusal));
				}
			}

			const FUTF8ToTCHAR Body(Bytes, Request.Body.Num());

			return JudgementOf(Request.RelativePath.GetPath(), Request.Verb, FStringView(Body.Get(), Body.Length()));
		}

		/**
		 * An answer over HTTP with a body of JSON. Where the page that asked may read it, it
		 * carries the headers the engine's own answers carry
		 * (WebRemoteControlInternalUtils.cpp, AddCORSHeaders), which the module keeps private.
		 */
		TUniquePtr<FHttpServerResponse> AnswerWith(const EHttpServerResponseCodes Code, const FString& Body, const bool bIsReadable)
		{
			TUniquePtr<FHttpServerResponse> Answer = FHttpServerResponse::Create(Body, TEXT("application/json"));
			Answer->Code = Code;

			if (bIsReadable)
			{
				const URemoteControlSettings& Settings = *GetDefault<URemoteControlSettings>();
				Answer->Headers.Add(TEXT("Access-Control-Allow-Origin"), {Settings.bRestrictServerAccess ? Settings.AllowedOrigin : FString(TEXT("*"))});
				Answer->Headers.Add(TEXT("Access-Control-Allow-Methods"), {TEXT("PUT, POST, GET, OPTIONS")});
				Answer->Headers.Add(TEXT("Access-Control-Allow-Headers"), {TEXT("Origin, X-Requested-With, Content-Type, Accept")});
				Answer->Headers.Add(TEXT("Access-Control-Max-Age"), {TEXT("600")});
			}

			return Answer;
		}

		/**
		 * Why the drawings of a request of Remote Control's router are not built, though the command is as it should
		 * be: the request cannot be answered later, or the engine's checks of one, which this never gets to, refuse it.
		 */
		TOptional<FRefusal> RefusalOfAsking(const FHttpServerRequest& Request)
		{
			if (Request.Headers.Contains(WrappedRequestHeader))
			{
				return Refused(FString::Printf(TEXT("An http message is answered at once, and drawings take a while to build: send this call as a %s message, with the same Parameters."), FDrawingMessage::Name));
			}

			const TArray<FString>* const Types = Request.Headers.Find(TEXT("Content-Type"));

			if (!Types || !Types->ContainsByPredicate([](const FString& Type) {
				return Type.StartsWith(TEXT("application/json"));
			}))
			{
				return Refused(TEXT("The Content-Type is not application/json."));
			}

			if (!IsOriginAllowed(Request))
			{
				return Refused(TEXT("The origin is not the one Remote Control allows."));
			}

			return {};
		}
	}

	bool Preprocess(const FHttpServerRequest& Request, const FHttpResultCallback& OnComplete)
	{
		FJudgement Judgement = JudgementOfRequest(Request);
		TOptional<FRefusal> Refusal;

		if (Judgement.HasError())
		{
			Refusal = Judgement.StealError();
		}
		else if (!Judgement.GetValue())
		{
			return false;
		}
		else
		{
			Refusal = RefusalOfAsking(Request);
		}

		if (!Refusal)
		{
			// The engine lets an answer come frames later, and drops one whose
			// connection has closed by then (HttpConnection.cpp, ProcessRequest).
			Refusal = Take(MoveTemp(*Judgement.GetValue()), [OnComplete, bIsReadable = IsOriginAllowed(Request)](const FDrawingQueue::FOutcome& Outcome) {
				OnComplete(Outcome.HasError() ? AnswerWith(EHttpServerResponseCodes::Forbidden, BodyOf(Outcome.GetError()), bIsReadable) : AnswerWith(EHttpServerResponseCodes::Ok, BodyOf(Outcome.GetValue()), bIsReadable));
			});
		}

		if (Refusal)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "Remote Control refused {Route}: {Refusal}", Request.RelativePath.GetPath(), Refusal->Message);
			OnComplete(AnswerOf(*Refusal, Request));
		}

		return true;
	}

	TOptional<FRefusal> Take(FStoring&& Storing, FDrawingQueue::FAnswer Answer)
	{
		FDrawingQueue* const Queue = Storing.Stage->DrawingQueue();

		return Queue ? Queue->Take(MoveTemp(Storing.Command), MoveTemp(Answer)) : Refused(TEXT("The stage has ended."));
	}

	FString BodyOf(const FPerihelionAnswer& Answer)
	{
		return FString::Printf(TEXT("{\"ReturnValue\":{\"FlashForecast\":\"%s\"}}"), *StaticEnum<EPerihelionFlashForecast>()->GetNameStringByValue(static_cast<int64>(Answer.FlashForecast)));
	}

	FString BodyOf(const FRefusal& Refusal)
	{
		const TSharedRef<FJsonObject> Error = MakeShared<FJsonObject>();
		Error->SetStringField(TEXT("errorMessage"), Refusal.Message);

		if (Refusal.Field)
		{
			Error->SetStringField(TEXT("field"), *Refusal.Field);
		}

		FString Json;
		FJsonSerializer::Serialize(Error, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));

		return Json;
	}

	TUniquePtr<FHttpServerResponse> AnswerOf(const FRefusal& Refusal, const FHttpServerRequest& Request)
	{
		return AnswerWith(EHttpServerResponseCodes::Forbidden, BodyOf(Refusal), IsOriginAllowed(Request));
	}

	TOptional<FRefusal> RefusalOfLength(const int32 Characters)
	{
		if (Characters <= MostCharacters)
		{
			return {};
		}

		return Refused(FString::Printf(TEXT("The body holds %d characters; the stage takes %d at most."), Characters, MostCharacters));
	}

	FJudgement JudgementOf(const FStringView Route, const EHttpServerRequestVerbs Verb, const FStringView Body)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfLength(Body.Len()))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		return JudgementOf(Route, Verb, ObjectOf(Body));
	}

	FJudgement JudgementOf(FStringView Route, const EHttpServerRequestVerbs Verb, const TSharedPtr<FJsonObject>& Body)
	{
		// The engine's own handler answers a preflight with the CORS
		// headers only, after its origin check refused a foreign origin.
		if (Verb == EHttpServerRequestVerbs::VERB_OPTIONS)
		{
			return MakeValue();
		}

		Route.RemoveSuffix(Route.EndsWith(TEXT('/')) ? 1 : 0);

		if (Route.Equals(InfoRoute, ESearchCase::IgnoreCase) && Verb == EHttpServerRequestVerbs::VERB_GET)
		{
			return MakeValue();
		}

		const bool bIsCall = Route.Equals(CallRoute, ESearchCase::IgnoreCase);

		if (!bIsCall && !Route.Equals(PropertyRoute, ESearchCase::IgnoreCase))
		{
			return MakeError(Refused(FString::Printf(TEXT("%.*s is not served: the stage answers /remote/info, /remote/object/call and reads of /remote/object/property."), Route.Len(), Route.GetData())));
		}

		if (!Body)
		{
			return MakeError(Refused(TEXT("The body is not a JSON object.")));
		}

		if (bIsCall)
		{
			return JudgementOfCall(*Body, Verb);
		}

		TOptional<FRefusal> Refusal = RefusalOfProperty(*Body);

		return Refusal ? FJudgement(MakeError(MoveTemp(*Refusal))) : FJudgement(MakeValue());
	}

	TOptional<FRefusal> RefusalOf(const FStringView Route, const EHttpServerRequestVerbs Verb, const FStringView Body)
	{
		FJudgement Judgement = JudgementOf(Route, Verb, Body);

		return Judgement.HasError() ? TOptional<FRefusal>(Judgement.StealError()) : TOptional<FRefusal>();
	}

	TOptional<FRefusal> RefusalOf(const UFunction& Function, const FJsonObject& Given, const FStoredPresets& Presets)
	{
		const bool bIsOfScreens = Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreens) || Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenPresets);
		const FJsonObject Parameters = bIsOfScreens ? *WithoutDefaults(Function, Given) : Given;

		for (const FJsonEntry& Entry : Parameters.Values)
		{
			const FString Key(*Entry.Key);
			const FProperty* const Parameter = FieldOf(Function, Key);

			if (!Parameter || !Parameter->HasAnyPropertyFlags(CPF_Parm) || Parameter->HasAnyPropertyFlags(CPF_ReturnParm) || (Parameter->HasAnyPropertyFlags(CPF_OutParm) && !Parameter->HasAnyPropertyFlags(CPF_ConstParm)))
			{
				return Refused(Key, FString::Printf(TEXT(" is no parameter of %s."), *Function.GetName()));
			}

			if (TOptional<FRefusal> Refusal = RefusalOfValue(*Parameter, *Entry.Value, Parameter->GetName(), Function.GetName() + TEXT(".") + Parameter->GetName(), {.Presets = Presets}))
			{
				return Refusal;
			}
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetFixtures))
		{
			return RefusalOfFixtures(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetLasers))
		{
			return RefusalOfLasers(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetStrobes))
		{
			return RefusalAmong(Parameters, TEXT("Strobes"), &CommandFields::RefusalOfStrobePlace);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetPixelLines))
		{
			return RefusalAmong(Parameters, TEXT("Lines"), &CommandFields::RefusalOfPixelLinePlace);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetColorPresets))
		{
			return CommandRules::RefusalOfColorPresets(GivenEntries(Parameters, TEXT("Presets"), TEXT("Color")), Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenPresets))
		{
			return CommandRules::RefusalOfScreenPresets(CommandOf<FPerihelionScreenPresets>(Parameters).Presets, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreens))
		{
			return CommandRules::RefusalOfScreenUses(CommandOf<FPerihelionScreens>(Parameters).Uses, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenDrawings))
		{
			return CommandRules::RefusalOfScreenDrawings(GivenEntries(Parameters, TEXT("Drawings"), TEXT("Svg")), Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadTrack))
		{
			return CommandRules::RefusalOfTrack(CommandOf<FPerihelionTrackLoad>(Parameters), TEXT("Command"), Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadShow))
		{
			return CommandRules::RefusalOfShow(CommandOf<FPerihelionShowLoad>(Parameters), Presets);
		}

		return {};
	}

	void Start()
	{
		// The engine's list of functions any client may call, filled in the settings'
		// constructor (RemoteControlCommon/Private/RemoteControlSettings.cpp) and read from
		// the class default object by every call's check (WebRemoteControlInternalUtils.cpp,
		// ValidateFunctionCall): emptied, so the project's list is the only one.
		GetMutableDefault<URemoteControlSettings>()->AllowedRemoteFunctionCalls.Reset();

		IWebRemoteControlModule* const Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			return;
		}

		PreprocessorHandle = Module->RegisterRequestPreprocessor(FHttpRequestHandler::CreateStatic(&Preprocess));

		for (const TCHAR* const Message : UnroutedMessages)
		{
			Module->UnregisterWebsocketRoute({FString(), Message, FWebSocketMessageDelegate()});
		}
	}

	void Stop()
	{
		IWebRemoteControlModule* const Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (Module && PreprocessorHandle.IsValid())
		{
			Module->UnregisterRequestPreprocessor(PreprocessorHandle);
		}

		PreprocessorHandle.Reset();
	}
}
