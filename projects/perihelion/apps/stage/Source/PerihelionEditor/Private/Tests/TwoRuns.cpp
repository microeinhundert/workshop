#include "Tests/TwoRuns.h"

#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"

#include "Kernel/GeneratorContext.h"

namespace Perihelion::TwoRuns
{
	FString FileOf(const FString& PackageName)
	{
		return FPackageName::LongPackageNameToFilename(PackageName, FPackageName::GetAssetPackageExtension());
	}

	TArray<TArray<uint8>> SavedBytes(FAutomationTestBase& Test, const TConstArrayView<FString> Files, const TFunctionRef<void(FGeneratorContext&)>& Write)
	{
		FGeneratorContext Run;
		Write(Run);

		if (const TValueOrError<void, FString> Saved = Run.SaveAll(); Saved.HasError())
		{
			Test.AddError(Saved.GetError());
		}

		TArray<TArray<uint8>> Bytes;

		for (const FString& File : Files)
		{
			FFileHelper::LoadFileToArray(Bytes.AddDefaulted_GetRef(), *File, FILEREAD_Silent);
		}

		return Bytes;
	}

	void TestSameBytes(FAutomationTestBase& Test, const FString& What, const TArray<uint8>& First, const TArray<uint8>& Second)
	{
		if (!Test.TestTrue(FString::Printf(TEXT("%s was saved"), *What), !First.IsEmpty()))
		{
			return;
		}

		int32 Differs = INDEX_NONE;

		for (int32 Byte = 0; Byte < FMath::Min(First.Num(), Second.Num()) && Differs == INDEX_NONE; ++Byte)
		{
			Differs = First[Byte] == Second[Byte] ? INDEX_NONE : Byte;
		}

		Test.TestEqual(FString::Printf(TEXT("%s's size"), *What), Second.Num(), First.Num());
		Test.TestEqual(FString::Printf(TEXT("%s's first byte that differs"), *What), Differs, static_cast<int32>(INDEX_NONE));
	}
}
