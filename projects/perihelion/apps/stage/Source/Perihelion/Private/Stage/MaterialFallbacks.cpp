#include "Stage/MaterialFallbacks.h"

#include "Components/PrimitiveComponent.h"
#include "EngineUtils.h"
#include "MaterialShared.h"
#include "Materials/MaterialInterface.h"
#include "RHIShaderPlatform.h"
#include "SceneInterface.h"

namespace Perihelion::MaterialFallbacks
{
	namespace
	{
		/**
		 * Where a material resource's shaders stand: a failed compile leaves the resource finished and holding its
		 * errors (`FShaderCompilingManager::ProcessCompiledShaderMaps`). Whether the game thread's shader map is
		 * finalized says nothing here: in a `-game` run of the editor's binary a map that draws stays unfinalized.
		 */
		ECompile CompileOf(const FMaterialResource& Resource)
		{
			if (!Resource.IsCompilationFinished())
			{
				return ECompile::Pending;
			}

			return Resource.GetCompileErrors().IsEmpty() ? ECompile::Compiled : ECompile::Failed;
		}
	}

	TArray<FString> NewlyFailed(const TConstArrayView<TPair<FString, ECompile>> Materials, TSet<FString>& Reported)
	{
		TArray<FString> Failed;

		for (const TPair<FString, ECompile>& Material : Materials)
		{
			bool bWasReported = false;

			if (Material.Value == ECompile::Failed)
			{
				Reported.Add(Material.Key, &bWasReported);

				if (!bWasReported)
				{
					Failed.Add(Material.Key);
				}
			}
		}

		Failed.Sort();

		return Failed;
	}

	TArray<TPair<FString, ECompile>> MaterialsOf(const UWorld& World)
	{
		// The platform the world's scene renders with, whose resources the renderer draws from.
		const EShaderPlatform Platform = World.Scene ? World.Scene->GetShaderPlatform() : GMaxRHIShaderPlatform;
		TSet<const UMaterialInterface*> Seen;
		TArray<UMaterialInterface*> Used;
		TArray<TPair<FString, ECompile>> Materials;

		for (TActorIterator<AActor> Actor(&World); Actor; ++Actor)
		{
			Actor->ForEachComponent<UPrimitiveComponent>(false, [&](const UPrimitiveComponent* const Primitive) {
				Used.Reset();
				Primitive->GetUsedMaterials(Used);

				for (const UMaterialInterface* const Material : Used)
				{
					bool bWasSeen = true;

					if (Material)
					{
						Seen.Add(Material, &bWasSeen);
					}

					// An instance without static switches of its own answers its parent's resource.
					const FMaterialResource* const Resource = bWasSeen ? nullptr : Material->GetMaterialResource(Platform);

					if (Resource)
					{
						Materials.Emplace(Material->GetPathName(), CompileOf(*Resource));
					}
				}
			});
		}

		return Materials;
	}
}
