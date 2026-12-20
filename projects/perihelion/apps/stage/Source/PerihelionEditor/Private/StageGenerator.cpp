#include "StageGenerator.h"

#include "Engine/StaticMesh.h"
#include "HAL/FileManager.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Misc/Paths.h"

#include "GeneratedAssets.h"
#include "StageMap.h"
#include "StageMapAssets.h"
#include "StageMeshBuilder.h"
#include "SurfaceLook.h"

namespace Perihelion::StageGenerator
{
	namespace
	{
		/** The folders under `Content/` the Generator writes and owns: its assets and its maps. */
		const TArray<const TCHAR*> GeneratedFolders = {TEXT("Generated"), TEXT("Maps")};

		/** Round segments of a truss chord and of a brace: enough that neither shows facets from the audience. */
		constexpr int32 ChordSegments = 12;
		constexpr int32 BraceSegments = 8;

		/**
		 * Appends a box truss spanning along Y around the origin: four chords at the corners of its square section and, on each side, a straight brace at every bay's end and a diagonal across
		 * every bay, alternating in direction.
		 */
		void AppendBoxTruss(FStageMeshBuilder& Builder, const float Length, const float Width, const float BayLength)
		{
			const float HalfWidth = Width / 2.0f;
			const float ChordRadius = 2.4f;
			const float BraceRadius = 1.2f;
			const int32 Bays = FMath::RoundToInt(Length / BayLength);
			const float StartY = -Length / 2.0f;

			const TArray<FVector2f> Chords = {FVector2f(-HalfWidth, -HalfWidth), FVector2f(HalfWidth, -HalfWidth), FVector2f(HalfWidth, HalfWidth), FVector2f(-HalfWidth, HalfWidth)};

			// A point on a chord, at a distance along the span.
			const auto OnChord = [](const FVector2f& Chord, const float Y) {
				return FVector3f(Chord.X, Y, Chord.Y);
			};

			for (int32 Side = 0; Side < Chords.Num(); ++Side)
			{
				const FVector2f& Chord = Chords[Side];
				const FVector2f& NextChord = Chords[(Side + 1) % Chords.Num()];

				Builder.AppendTube(OnChord(Chord, StartY), OnChord(Chord, -StartY), ChordRadius, ChordSegments);

				for (int32 Bay = 0; Bay < Bays; ++Bay)
				{
					const float BayStart = StartY + BayLength * static_cast<float>(Bay);
					const float BayEnd = BayStart + BayLength;
					const bool bIsRising = Bay % 2 == 0;

					Builder.AppendTube(OnChord(Chord, BayStart), OnChord(NextChord, BayStart), BraceRadius, BraceSegments);
					Builder.AppendTube(OnChord(bIsRising ? Chord : NextChord, BayStart), OnChord(bIsRising ? NextChord : Chord, BayEnd), BraceRadius, BraceSegments);
				}

				Builder.AppendTube(OnChord(Chord, -StartY), OnChord(NextChord, -StartY), BraceRadius, BraceSegments);
			}
		}
	}

	TValueOrError<void, FString> Generate()
	{
		// A run starts from nothing: an asset of an earlier run would linger once the code stops writing it, and the engine refuses to save a new package over a file it has not loaded.
		for (const TCHAR* const Folder : GeneratedFolders)
		{
			const FString Path = FPaths::Combine(FPaths::ProjectContentDir(), Folder);

			if (!IFileManager::Get().DeleteDirectory(*Path, false, true))
			{
				return MakeError(FString::Printf(TEXT("The Generator could not clear %s."), *Path));
			}
		}

		UMaterial& Surface = GeneratedAssets::CreateSurfaceMaterial(TEXT("/Game/Generated/Materials/Surface"));
		UMaterial& LedWallMaterial = GeneratedAssets::CreateLedWallMaterial(TEXT("/Game/Generated/Materials/LedWall"), FLinearColor(0.25f, 0.5f, 1.0f) * 4.0f);
		UMaterialInstanceConstant& FloorMaterial = GeneratedAssets::CreateSurfaceInstance(TEXT("/Game/Generated/Materials/Floor"), Surface, {.BaseColor = FLinearColor(0.02f, 0.02f, 0.022f), .Roughness = 0.12f});
		UMaterialInstanceConstant& SteelMaterial = GeneratedAssets::CreateSurfaceInstance(TEXT("/Game/Generated/Materials/Steel"), Surface, {.BaseColor = FLinearColor(0.56f, 0.57f, 0.58f), .Metallic = 1.0f, .Roughness = 0.35f});
		UMaterialInstanceConstant& CabinetMaterial = GeneratedAssets::CreateSurfaceInstance(TEXT("/Game/Generated/Materials/Cabinet"), Surface, {.BaseColor = FLinearColor(0.03f, 0.03f, 0.03f), .Roughness = 0.7f});

		FStageMeshBuilder FloorGeometry;
		FloorGeometry.AppendBevelledBox(FVector3f::ZeroVector, FVector3f(2500.0f, 3000.0f, 10.0f), 2.0f);

		FStageMeshBuilder LedWallGeometry;
		LedWallGeometry.AppendBevelledBox(FVector3f::ZeroVector, FVector3f(15.0f, 1300.0f, 850.0f), 3.0f);

		FStageMeshBuilder PillarGeometry;
		PillarGeometry.AppendTube(FVector3f::ZeroVector, FVector3f(0.0f, 0.0f, 600.0f), 40.0f, 32);

		FStageMeshBuilder SpeakerGeometry;
		SpeakerGeometry.AppendBevelledBox(FVector3f(0.0f, 0.0f, 150.0f), FVector3f(100.0f, 80.0f, 150.0f), 4.0f);

		FStageMeshBuilder TrussGeometry;
		AppendBoxTruss(TrussGeometry, 2400.0f, 50.0f, 100.0f);

		const TValueOrError<UStaticMesh*, FString> Floor = GeneratedAssets::CreateNaniteMesh(TEXT("/Game/Generated/Meshes/Floor"), FloorGeometry, FloorMaterial);
		const TValueOrError<UStaticMesh*, FString> LedWall = GeneratedAssets::CreateNaniteMesh(TEXT("/Game/Generated/Meshes/LedWall"), LedWallGeometry, LedWallMaterial);
		const TValueOrError<UStaticMesh*, FString> Pillar = GeneratedAssets::CreateNaniteMesh(TEXT("/Game/Generated/Meshes/Pillar"), PillarGeometry, SteelMaterial);
		const TValueOrError<UStaticMesh*, FString> Speaker = GeneratedAssets::CreateNaniteMesh(TEXT("/Game/Generated/Meshes/Speaker"), SpeakerGeometry, CabinetMaterial);
		const TValueOrError<UStaticMesh*, FString> Truss = GeneratedAssets::CreateNaniteMesh(TEXT("/Game/Generated/Meshes/Truss"), TrussGeometry, SteelMaterial);

		for (const TValueOrError<UStaticMesh*, FString>* const Mesh : {&Floor, &LedWall, &Pillar, &Speaker, &Truss})
		{
			if (Mesh->HasError())
			{
				return MakeError(Mesh->GetError());
			}
		}

		const TArray<UObject*> Assets = {&Surface, &LedWallMaterial, &FloorMaterial, &SteelMaterial, &CabinetMaterial, Floor.GetValue(), LedWall.GetValue(), Pillar.GetValue(), Speaker.GetValue(), Truss.GetValue()};

		for (UObject* const Asset : Assets)
		{
			TValueOrError<void, FString> Saved = GeneratedAssets::Save(*Asset);

			if (Saved.HasError())
			{
				return MakeError(Saved.StealError());
			}
		}

		return StageMap::Generate(TEXT("/Game/Maps/Stage"), {*Floor.GetValue(), *LedWall.GetValue(), *Pillar.GetValue(), *Speaker.GetValue(), *Truss.GetValue()});
	}
}
