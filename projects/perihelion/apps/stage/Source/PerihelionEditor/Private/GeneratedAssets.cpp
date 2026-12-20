#include "GeneratedAssets.h"

#include "AssetCompilingManager.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Logging/StructuredLog.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionConstant3Vector.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Misc/PackageName.h"
#include "UObject/Package.h"
#include "UObject/SavePackage.h"

#include "PerihelionGenerateLog.h"
#include "ShaderDirectory.h"
#include "StageMeshBuilder.h"
#include "SurfaceLook.h"

namespace Perihelion::GeneratedAssets
{
	namespace
	{
		/** The parameter names of the surface material, one per field of `FSurfaceLook`. */
		const FName BaseColorParameter = TEXT("BaseColor");
		const FName EmissiveParameter = TEXT("Emissive");
		const FName MetallicParameter = TEXT("Metallic");
		const FName RoughnessParameter = TEXT("Roughness");

		/** The flags of an asset that lives in its own package and is saved with it. */
		constexpr EObjectFlags AssetFlags = RF_Public | RF_Standalone;

		/** A new package at a path such as `/Game/Generated/Meshes/Truss`, and the name of the asset inside it, the path's last part. */
		TPair<UPackage*, FName> CreateAssetPackage(const FString& PackageName)
		{
			return TPair<UPackage*, FName>(CreatePackage(*PackageName), FName(FPackageName::GetShortName(PackageName)));
		}

		/** Adds a vector parameter to a material and feeds the material property from it. */
		void AddVectorParameter(UMaterial& Material, const FName& Name, const FLinearColor& DefaultValue, const EMaterialProperty Property)
		{
			UMaterialExpressionVectorParameter* const Parameter = CastChecked<UMaterialExpressionVectorParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionVectorParameter::StaticClass()));
			Parameter->ParameterName = Name;
			Parameter->DefaultValue = DefaultValue;

			const bool bIsConnected = UMaterialEditingLibrary::ConnectMaterialProperty(Parameter, TEXT(""), Property);
			check(bIsConnected);
		}

		/** Adds a scalar parameter to a material and feeds the material property from it. */
		void AddScalarParameter(UMaterial& Material, const FName& Name, const float DefaultValue, const EMaterialProperty Property)
		{
			UMaterialExpressionScalarParameter* const Parameter = CastChecked<UMaterialExpressionScalarParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionScalarParameter::StaticClass()));
			Parameter->ParameterName = Name;
			Parameter->DefaultValue = DefaultValue;

			const bool bIsConnected = UMaterialEditingLibrary::ConnectMaterialProperty(Parameter, TEXT(""), Property);
			check(bIsConnected);
		}
	}

	UMaterial& CreateSurfaceMaterial(const FString& PackageName)
	{
		const FSurfaceLook Default;
		const TPair<UPackage*, FName> Package = CreateAssetPackage(PackageName);
		UMaterial* const Material = NewObject<UMaterial>(Package.Key, Package.Value, AssetFlags);

		AddVectorParameter(*Material, BaseColorParameter, Default.BaseColor, MP_BaseColor);
		AddVectorParameter(*Material, EmissiveParameter, Default.Emissive, MP_EmissiveColor);
		AddScalarParameter(*Material, MetallicParameter, Default.Metallic, MP_Metallic);
		AddScalarParameter(*Material, RoughnessParameter, Default.Roughness, MP_Roughness);
		UMaterialEditingLibrary::LayoutMaterialExpressions(Material);

		bool bNeedsRecompile = false;
		UMaterialEditingLibrary::SetMaterialUsage(Material, MATUSAGE_Nanite, bNeedsRecompile);
		UMaterialEditingLibrary::RecompileMaterial(Material);
		FAssetRegistryModule::AssetCreated(Material);

		return *Material;
	}

	UMaterial& CreateLedWallMaterial(const FString& PackageName, const FLinearColor& Colour)
	{
		const TPair<UPackage*, FName> Package = CreateAssetPackage(PackageName);
		UMaterial* const Material = NewObject<UMaterial>(Package.Key, Package.Value, AssetFlags);

		UMaterialExpressionConstant3Vector* const PanelColor = CastChecked<UMaterialExpressionConstant3Vector>(UMaterialEditingLibrary::CreateMaterialExpression(Material, UMaterialExpressionConstant3Vector::StaticClass()));
		PanelColor->Constant = FLinearColor(0.01f, 0.01f, 0.01f);
		const bool bIsBaseColorConnected = UMaterialEditingLibrary::ConnectMaterialProperty(PanelColor, TEXT(""), MP_BaseColor);
		check(bIsBaseColorConnected);

		UMaterialExpressionTextureCoordinate* const Coordinates = CastChecked<UMaterialExpressionTextureCoordinate>(UMaterialEditingLibrary::CreateMaterialExpression(Material, UMaterialExpressionTextureCoordinate::StaticClass()));
		UMaterialExpressionVectorParameter* const PixelColour = CastChecked<UMaterialExpressionVectorParameter>(UMaterialEditingLibrary::CreateMaterialExpression(Material, UMaterialExpressionVectorParameter::StaticClass()));
		PixelColour->ParameterName = EmissiveParameter;
		PixelColour->DefaultValue = Colour;

		UMaterialExpressionCustom* const Emission = CastChecked<UMaterialExpressionCustom>(UMaterialEditingLibrary::CreateMaterialExpression(Material, UMaterialExpressionCustom::StaticClass()));
		Emission->Description = TEXT("LedWallEmission");
		Emission->OutputType = CMOT_Float3;
		Emission->IncludeFilePaths = {FString::Printf(TEXT("%s/LedWall.ush"), ShaderDirectory)};
		Emission->Code = TEXT("return PerihelionLedWallEmission(Coordinates, Colour.rgb);");
		Emission->Inputs.SetNum(2);
		Emission->Inputs[0].InputName = TEXT("Coordinates");
		Emission->Inputs[0].Input.Connect(0, Coordinates);
		Emission->Inputs[1].InputName = TEXT("Colour");
		Emission->Inputs[1].Input.Connect(0, PixelColour);
		const bool bIsEmissiveConnected = UMaterialEditingLibrary::ConnectMaterialProperty(Emission, TEXT(""), MP_EmissiveColor);
		check(bIsEmissiveConnected);
		UMaterialEditingLibrary::LayoutMaterialExpressions(Material);

		bool bNeedsRecompile = false;
		UMaterialEditingLibrary::SetMaterialUsage(Material, MATUSAGE_Nanite, bNeedsRecompile);
		UMaterialEditingLibrary::RecompileMaterial(Material);
		FAssetRegistryModule::AssetCreated(Material);

		return *Material;
	}

	UMaterialInstanceConstant& CreateSurfaceInstance(const FString& PackageName, UMaterialInterface& SurfaceMaterial, const FSurfaceLook& Look)
	{
		const TPair<UPackage*, FName> Package = CreateAssetPackage(PackageName);
		UMaterialInstanceConstant* const Instance = NewObject<UMaterialInstanceConstant>(Package.Key, Package.Value, AssetFlags);

		Instance->SetParentEditorOnly(&SurfaceMaterial);
		Instance->SetVectorParameterValueEditorOnly(FMaterialParameterInfo(BaseColorParameter), Look.BaseColor);
		Instance->SetVectorParameterValueEditorOnly(FMaterialParameterInfo(EmissiveParameter), Look.Emissive);
		Instance->SetScalarParameterValueEditorOnly(FMaterialParameterInfo(MetallicParameter), Look.Metallic);
		Instance->SetScalarParameterValueEditorOnly(FMaterialParameterInfo(RoughnessParameter), Look.Roughness);
		Instance->PostEditChange();
		FAssetRegistryModule::AssetCreated(Instance);

		return *Instance;
	}

	TValueOrError<UStaticMesh*, FString> CreateNaniteMesh(const FString& PackageName, const FStageMeshBuilder& Builder, UMaterialInterface& Material)
	{
		const TPair<UPackage*, FName> Package = CreateAssetPackage(PackageName);
		UStaticMesh* const Mesh = NewObject<UStaticMesh>(Package.Key, Package.Value, AssetFlags);

		Mesh->SetStaticMaterials({FStaticMaterial(&Material, FStageMeshBuilder::SurfaceSlot, FStageMeshBuilder::SurfaceSlot)});

		FMeshNaniteSettings NaniteSettings = Mesh->GetNaniteSettings();
		NaniteSettings.bEnabled = true;
		NaniteSettings.FallbackTarget = ENaniteFallbackTarget::PercentTriangles;
		NaniteSettings.FallbackPercentTriangles = 1.0f;
		Mesh->SetNaniteSettings(NaniteSettings);

		FMeshRayTracingProxySettings RayTracingProxySettings = Mesh->GetRayTracingProxySettings();
		RayTracingProxySettings.FallbackTarget = ENaniteFallbackTarget::PercentTriangles;
		RayTracingProxySettings.FallbackPercentTriangles = 1.0f;
		Mesh->SetRayTracingProxySettings(RayTracingProxySettings);

		// The builder sets every normal itself, and nothing is baked, so the build neither recomputes normals nor lays out light map UVs.
		Mesh->SetNumSourceModels(1);
		FMeshBuildSettings& BuildSettings = Mesh->GetSourceModel(0).BuildSettings;
		BuildSettings.bGenerateLightmapUVs = false;
		BuildSettings.bRecomputeNormals = false;

		UStaticMesh::FBuildMeshDescriptionsParams BuildParameters;
		BuildParameters.bUseHashAsGuid = true;

		if (!Mesh->BuildFromMeshDescriptions({&Builder.GetDescription()}, BuildParameters))
		{
			return MakeError(FString::Printf(TEXT("The engine could not build the mesh %s."), *PackageName));
		}

		FAssetRegistryModule::AssetCreated(Mesh);

		return MakeValue(Mesh);
	}

	TValueOrError<void, FString> Save(UObject& Asset)
	{
		FAssetCompilingManager::Get().FinishAllCompilation();

		UPackage* const Package = Asset.GetPackage();
		const FString& Extension = Asset.IsA<UWorld>() ? FPackageName::GetMapPackageExtension() : FPackageName::GetAssetPackageExtension();
		const FString Filename = FPackageName::LongPackageNameToFilename(Package->GetName(), Extension);

		FSavePackageArgs Arguments;
		Arguments.TopLevelFlags = AssetFlags;

		if (!UPackage::SavePackage(Package, &Asset, *Filename, Arguments))
		{
			return MakeError(FString::Printf(TEXT("The engine could not save %s to %s."), *Package->GetName(), *Filename));
		}

		UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", Package->GetName());

		return MakeValue();
	}
}
