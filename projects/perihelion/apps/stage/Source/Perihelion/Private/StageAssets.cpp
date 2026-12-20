#include "StageAssets.h"

#include "Misc/PackageName.h"

namespace Perihelion::StageAssets
{
	namespace
	{
		/** The package of a generated asset of a kind. */
		FString GeneratedPath(const TCHAR* Kind, const FStringView Name)
		{
			return FString::Printf(TEXT("/Game/Generated/%s/%.*s"), Kind, Name.Len(), Name.GetData());
		}
	}

	FString MeshPath(const FStringView Name)
	{
		return GeneratedPath(TEXT("Meshes"), Name);
	}

	FString MaterialPath(const FStringView Name)
	{
		return GeneratedPath(TEXT("Materials"), Name);
	}

	FString TexturePath(const FStringView Name)
	{
		return GeneratedPath(TEXT("Textures"), Name);
	}

	FString ObjectPath(const FStringView PackagePath)
	{
		const FString Package(PackagePath);

		return FString::Printf(TEXT("%s.%s"), *Package, *FPackageName::GetShortName(Package));
	}

	FString FinishMaterial(const EFinish Finish)
	{
		return FString::Printf(TEXT("MI_Finish_%s"), FinishName(Finish));
	}

	FString DancerMesh(const int32 Variant)
	{
		return FString::Printf(TEXT("SM_Dancer_%03d"), Variant);
	}

	FString TrussMesh(const double LengthMetres)
	{
		return FString::Printf(TEXT("SM_Truss_%d"), FMath::RoundToInt32(LengthMetres * 100.0));
	}
}
