#include "Reporting/SentryReportCleaner.h"

#include "Containers/StringConv.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "Misc/Paths.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Writes JSON on one line, as a line of an envelope has to be.
		 */
		using FLineWriterFactory = TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>;

		/**
		 * The fields that describe the person or the machine: the person's account, the machine's name in a report and
		 * in a line of the log, and how the run was started.
		 */
		const TArray<FString> PersonalFields{TEXT("user"), TEXT("server_name"), TEXT("server.address"), TEXT("request"), TEXT("command_line")};

		/**
		 * The fields that hold the path of a file or a module, of which its name is all a fault needs.
		 */
		const TArray<FString> PathFields{TEXT("abs_path"), TEXT("code_file"), TEXT("debug_file"), TEXT("package")};

		/**
		 * The object a line of JSON holds, its numbers kept digit by digit; null where it holds none.
		 */
		TSharedPtr<FJsonObject> Read(const FString& Json)
		{
			TSharedPtr<FJsonObject> Object;
			FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Object, FJsonSerializer::EFlags::StoreNumbersAsStrings);

			return Object;
		}

		/**
		 * An object as one line of JSON.
		 */
		FString Write(const TSharedRef<FJsonObject>& Object)
		{
			FString Json;
			FJsonSerializer::Serialize(Object, FLineWriterFactory::Create(&Json));

			return Json;
		}

		/**
		 * The text of some bytes of an envelope.
		 */
		FString TextOf(const TConstArrayView<uint8> Bytes)
		{
			const FUTF8ToTCHAR Text(reinterpret_cast<const ANSICHAR*>(Bytes.GetData()), Bytes.Num());

			return FString::ConstructFromPtrSize(Text.Get(), Text.Length());
		}

		/**
		 * Adds a line to an envelope.
		 */
		void AddLine(TArray<uint8>& Envelope, const FString& Line)
		{
			const FTCHARToUTF8 Bytes(*Line);
			Envelope.Append(reinterpret_cast<const uint8*>(Bytes.Get()), Bytes.Length());
			Envelope.Add('\n');
		}

		/**
		 * Reads an envelope from its beginning to its end, piece by piece.
		 */
		class FEnvelopeReader
		{
		public:
			/**
			 * A reader at the beginning of an envelope that outlives it.
			 */
			explicit FEnvelopeReader(const TArray<uint8>& Envelope) : Envelope(Envelope)
			{
			}

			/**
			 * Whether nothing is left.
			 */
			bool IsAtEnd() const
			{
				return At >= Envelope.Num();
			}

			/**
			 * The bytes up to the end of the line.
			 */
			TConstArrayView<uint8> Line()
			{
				int32 End = At;

				while (End < Envelope.Num() && Envelope[End] != '\n')
				{
					++End;
				}

				return Take(End - At);
			}

			/**
			 * That many of the bytes, or all that are left where there are fewer.
			 */
			TConstArrayView<uint8> Bytes(const int32 Count)
			{
				return Take(FMath::Clamp(Count, 0, Envelope.Num() - At));
			}

		private:
			/**
			 * The next bytes, passing over the line's end behind them, which a report cut there has none of.
			 */
			TConstArrayView<uint8> Take(const int32 Count)
			{
				const TConstArrayView<uint8> Taken = TConstArrayView<uint8>(Envelope).Slice(At, Count);
				At = FMath::Min(At + Count + 1, Envelope.Num());

				return Taken;
			}

			/**
			 * The envelope.
			 */
			const TArray<uint8>& Envelope;

			/**
			 * How far it has been read.
			 */
			int32 At = 0;
		};
	}

	FSentryReportCleaner::FSentryReportCleaner(FTextCleaner Texts) : Texts(MoveTemp(Texts))
	{
	}

	void FSentryReportCleaner::CleanObject(FJsonObject& Object) const
	{
		for (const FString& Field : PersonalFields)
		{
			Object.RemoveField(Field);
		}

		/**
		 * A value without any of it, and all that lies in it.
		 */
		const auto CleanValue = [this](const auto& Self, const TSharedPtr<FJsonValue>& Value, const bool bIsPath) -> TSharedPtr<FJsonValue> {
			switch (Value.IsValid() ? Value->Type : EJson::None)
			{
				case EJson::String:
				{
					const FString Text = Value->AsString();

					return MakeShared<FJsonValueString>(Texts.Clean(bIsPath ? FPaths::GetCleanFilename(Text) : Text));
				}
				case EJson::Array:
				{
					TArray<TSharedPtr<FJsonValue>> Values;

					for (const TSharedPtr<FJsonValue>& Element : Value->AsArray())
					{
						Values.Add(Self(Self, Element, bIsPath));
					}

					return MakeShared<FJsonValueArray>(MoveTemp(Values));
				}
				case EJson::Object:
					CleanObject(*Value->AsObject());

					return Value;
				case EJson::None:
				case EJson::Null:
				case EJson::Number:
				case EJson::Boolean:
					return Value;
			}

			return Value;
		};

		for (auto& Field : Object.Values)
		{
			Field.Value = CleanValue(CleanValue, Field.Value, PathFields.Contains(FString(Field.Key)));
		}
	}

	TOptional<FString> FSentryReportCleaner::Clean(const FString& Json) const
	{
		const TSharedPtr<FJsonObject> Report = Read(Json);

		if (!Report.IsValid())
		{
			return {};
		}

		CleanObject(*Report);

		return Write(Report.ToSharedRef());
	}

	TOptional<TArray<uint8>> FSentryReportCleaner::CleanEnvelope(const TArray<uint8>& Envelope) const
	{
		FEnvelopeReader Reader(Envelope);
		const TOptional<FString> Header = Clean(TextOf(Reader.Line()));

		while (Header.IsSet() && !Reader.IsAtEnd())
		{
			const TSharedPtr<FJsonObject> Item = Read(TextOf(Reader.Line()));

			if (!Item.IsValid())
			{
				break;
			}

			int32 Length = 0;
			const TConstArrayView<uint8> Payload = Item->TryGetNumberField(TEXT("length"), Length) ? Reader.Bytes(Length) : Reader.Line();

			if (Item->GetStringField(TEXT("type")) != TEXT("event"))
			{
				continue;
			}

			const TOptional<FString> Event = Clean(TextOf(Payload));

			if (!Event.IsSet())
			{
				break;
			}

			TArray<uint8> Cleaned;
			AddLine(Cleaned, Header.GetValue());
			AddLine(Cleaned, FString::Printf(TEXT("{\"type\":\"event\",\"length\":%d}"), FTCHARToUTF8(*Event.GetValue()).Length()));
			AddLine(Cleaned, Event.GetValue());

			return Cleaned;
		}

		return {};
	}
}
