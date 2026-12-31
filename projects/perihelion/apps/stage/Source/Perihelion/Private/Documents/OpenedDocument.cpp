#include "Documents/OpenedDocument.h"

#include "Stage/CommandFields.h"

namespace Perihelion::OpenedDocument
{
	TValueOrError<TSharedRef<FJsonObject>, FRefusal> Of(const TConstArrayView<uint8> Bytes, const int32 MostBytes, const int32 Version, const StrictJson::FMemory& Memory)
	{
		TValueOrError<TSharedRef<FJsonObject>, FRefusal> Read = StrictJson::Read(Bytes, MostBytes, Memory);

		if (Read.HasError())
		{
			return Read;
		}

		const FString Field = TEXT("Version");
		const TSharedPtr<FJsonValue> Given = Read.GetValue()->TryGetField(Field);

		if (!Given)
		{
			return MakeError(Breaking(TEXT("version-first"), Field, TEXT(" is missing")));
		}

		if (Given->Type != EJson::Number)
		{
			return MakeError(Breaking(TEXT("version-first"), Field, FString::Printf(TEXT(" is %s, not a number"), CommandFields::KindOf(*Given))));
		}

		if (Given->AsNumber() != Version)
		{
			return MakeError(Breaking(TEXT("version-first"), Field, FString::Printf(TEXT(" is %.10g, and this stage reads version %d"), Given->AsNumber(), Version)));
		}

		return Read;
	}

	FRefusal Breaking(const TCHAR* const Rule, const FString& Field, const FString& Why)
	{
		return Refused(Field, FString::Printf(TEXT("%s (%s)."), *Why, Rule));
	}
}
