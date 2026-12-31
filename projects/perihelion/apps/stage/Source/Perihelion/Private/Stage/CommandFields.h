#pragma once

#include "Backends/JsonStructDeserializerBackend.h"
#include "Containers/UnrealString.h"
#include "Dom/JsonObject.h"
#include "Misc/CString.h"
#include "Misc/Optional.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Serialization/MemoryReader.h"
#include "StructDeserializer.h"

#include "Stage/Refusal.h"

class FNumericProperty;
class FProperty;
class UStruct;

namespace Perihelion
{
	struct FStoredPresets;
}

/**
 * The JSON of the stage's commands, held to the structs that stand for them before anything reads it: a key that names
 * no field, a value of the wrong kind, an optional field as a bare value, and all that `CommandRules` refuses. The
 * guard of Remote Control checks what a program sends this way, and the reader of a Score the entries, the presets and
 * the drawings in it, which are the same JSON. A refusal names the field by its path, below the path it is asked for.
 */
namespace Perihelion::CommandFields
{
	/**
	 * One field of a JSON object as the engine keeps it: its key in the engine's shared string, and its value.
	 */
	using FJsonEntry = TPair<FJsonObject::FStringType, TSharedPtr<FJsonValue>>;

	/**
	 * What the fields are checked against beside their structs.
	 */
	struct FTerms
	{
		/**
		 * The presets and drawings a field may name.
		 */
		const FStoredPresets& Presets;

		/**
		 * Whether a key and an enumerator's name may have other capitals than the
		 * struct and the enum give them, as Remote Control takes them.
		 */
		ESearchCase::Type Capitals = ESearchCase::IgnoreCase;

		/**
		 * Whether the refusal of an unknown field, a preset's name or a drawing's ends with the rule of the Score that
		 * it breaks (`projects/perihelion/packages/score/READING.md`), as all that a reader of a Score refuses does.
		 */
		bool bNamesRules = false;

		/**
		 * The objects that are known to be right, which are not looked into again; null where none is.
		 */
		const TSet<const FJsonObject*>* KnownRight = nullptr;
	};

	/**
	 * A JSON value's kind, as an answer names it: `a string`.
	 */
	const TCHAR* KindOf(const FJsonValue& Value);

	/**
	 * The field of a struct a JSON key names; null where it names none.
	 */
	const FProperty* FieldOf(const UStruct& Struct, const FString& Key, ESearchCase::Type Capitals = ESearchCase::IgnoreCase);

	/**
	 * The number a numeric field of a struct holds.
	 */
	double NumberOf(const FNumericProperty& Field, const void* Struct);

	/**
	 * Why a JSON value may not stand for a field, naming the field by its path. The
	 * pattern is the field's as `CommandRanges` declares it: `SetFixtures.Command.Fixtures[].Index`.
	 */
	TOptional<FRefusal> RefusalOfValue(const FProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms);

	/**
	 * Why a JSON value may not stand for a struct: it is no object, or not one of the struct's.
	 */
	TOptional<FRefusal> RefusalOfStruct(const UStruct& Struct, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms);

	/**
	 * Why an entry of a `SetFixtures` command names no head, or gives one more framing
	 * blades than it has. Its fields were found to be well formed, here and below.
	 */
	TOptional<FRefusal> RefusalOfFixturePlace(const FJsonObject& Entry, const FString& Path);

	/**
	 * Why the selection of an entry of a `SetFixtures` command picks no head.
	 */
	TOptional<FRefusal> RefusalOfFixtureSelection(const FJsonObject& Entry, const FString& Path);

	/**
	 * Why an entry of a `SetLasers` command names no projector, or one in two ways. One without an `Index`
	 * would reach the desk as projector 0, the field's default, so only its JSON tells that it has none.
	 */
	TOptional<FRefusal> RefusalOfLaserPlace(const FJsonObject& Entry, const FString& Path);

	/**
	 * Why the selection of an entry of a `SetLasers` command picks no projector.
	 */
	TOptional<FRefusal> RefusalOfLaserSelection(const FJsonObject& Entry, const FString& Path);

	/**
	 * Why an entry of a `SetStrobes` command names its strobes in two ways.
	 */
	TOptional<FRefusal> RefusalOfStrobePlace(const FJsonObject& Entry, const FString& Path);

	/**
	 * Why an entry of a `SetPixelLines` command names no tube.
	 */
	TOptional<FRefusal> RefusalOfPixelLinePlace(const FJsonObject& Entry, const FString& Path);

	/**
	 * A command or a part of one as the desk gets it, by the engine's own reader
	 * of what Remote Control is sent. The field checks took what it reads.
	 */
	template <typename StructType> StructType Read(const FJsonObject& Fields)
	{
		FString Json;
		FJsonSerializer::Serialize(MakeShared<FJsonObject>(Fields), TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));
		const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*Json), Json.Len() * static_cast<int32>(sizeof(TCHAR)));
		FMemoryReader Reader(Bytes);
		FJsonStructDeserializerBackend Backend(Reader);
		StructType Given;
		ensure(FStructDeserializer::Deserialize(Given, Backend));

		return Given;
	}
}
