#include "StageAssets.h"

#include "Algo/AnyOf.h"
#include "Misc/PackageName.h"

#include "VenueLayout.h"

namespace Perihelion::StageAssets
{
	namespace
	{
		/**
		 * The package of a generated asset of a kind.
		 */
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

	FString TypefacePath(const FStringView Name)
	{
		return GeneratedPath(TEXT("Typefaces"), Name);
	}

	FString SoundPath(const FStringView Name)
	{
		return GeneratedPath(TEXT("Sounds"), Name);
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

	FString TrussMesh(const VenueLayout::FTrussType& Type)
	{
		const int32 Centimetres = FMath::RoundToInt32(Type.Length * 100.0);

		switch (Type.Section)
		{
			case VenueLayout::ETrussSection::Standard:
				return FString::Printf(TEXT("SM_Truss_%d"), Centimetres);
			case VenueLayout::ETrussSection::Tower:
				return FString::Printf(TEXT("SM_TrussTower_%d"), Centimetres);
			case VenueLayout::ETrussSection::Stand:
				return FString::Printf(TEXT("SM_TrussStand_%d"), Centimetres);
		}

		checkNoEntry();

		return FString();
	}

	bool IsLaidOutOnFace(const FStringView Material)
	{
		/**
		 * Whether the name asked about is a material's.
		 */
		const auto Names = [Material](const TCHAR* const Candidate) {
			return Material.Equals(Candidate);
		};

		/**
		 * Whether the name asked about is that of a finish's material instance.
		 */
		const auto NamesFinish = [Material](const EFinish Finish) {
			return Material.Equals(FinishMaterial(Finish));
		};

		return Algo::AnyOf(FaceLayoutMaterials, Names) || Algo::AnyOf(FaceLayoutFinishes, NamesFinish);
	}

	FString DuctMesh(const bool bIsBlack)
	{
		return bIsBlack ? TEXT("SM_BlackDuct") : TEXT("SM_Duct");
	}

	FString DuctNozzleMesh(const bool bIsBlack)
	{
		return bIsBlack ? TEXT("SM_BlackDuctNozzle") : TEXT("SM_DuctNozzle");
	}

	FString DrapeMesh(const int32 Variant)
	{
		return FString::Printf(TEXT("SM_Drape_%d"), Variant);
	}

	FString CatwalkTurnMesh(const int32 Side)
	{
		return Side < 0 ? TEXT("SM_CatwalkTurnBack") : TEXT("SM_CatwalkTurnFront");
	}

	FString StairTowerMesh(const int32 Side)
	{
		return Side < 0 ? TEXT("SM_StairTowerLeft") : TEXT("SM_StairTowerRight");
	}

	bool IsEmissiveLightSource(const FStringView Mesh)
	{
		return Algo::AnyOf(EmissiveLightSourceMeshes, [Mesh](const TCHAR* const Candidate) {
			return Mesh.Equals(Candidate);
		});
	}
}
