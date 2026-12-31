#include "Light/HeadImages.h"

#include "Components/ActorComponent.h"
#include "Engine/Canvas.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/App.h"
#include "Misc/Paths.h"

#include "FixtureOptics.h"
#include "Light/ImageTiles.h"
#include "StageAssets.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the heads' images say of themselves: what the Generator has
	 * not written, and what of them the atlases have no room for.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionHeadImages, Log, All);

	/**
	 * Whether the heads' images' atlas is written to a file each time the rig draws into it, to look at.
	 */
	TAutoConsoleVariable<int32> ExportImages(TEXT("Perihelion.RigLights.ExportImages"), 0, TEXT("Writes the heads' images' atlas to Saved/Agent/FixtureImages.hdr each time the rig draws into it, to look at."));

	/**
	 * The slots of the engine's light function atlas, as many as it takes from
	 * `r.LightFunctionAtlas.Size` (2 to 16 a side, `LightFunctionAtlas.cpp`).
	 */
	int32 LightFunctionAtlasSlots()
	{
		const IConsoleVariable* const Size = IConsoleManager::Get().FindConsoleVariable(TEXT("r.LightFunctionAtlas.Size"));
		return Size ? FMath::Square(FMath::Clamp(Size->GetInt(), 2, 16)) : 0;
	}

	/**
	 * A material the Generator wrote; null, without a word in the log, where it has not.
	 */
	UMaterialInterface* Written(const TCHAR* const Name)
	{
		return LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}
}

bool UPerihelionHeadImages::CanDraw(const UActorComponent& Owner)
{
	const UWorld* const World = Owner.GetWorld();

	return World != nullptr && World->IsGameWorld() && FApp::CanEverRender();
}

UPerihelionHeadImages* UPerihelionHeadImages::MakeFor(UActorComponent& Owner)
{
	UMaterialInterface* const ImageParent = Written(FixtureOptics::ImageMaterial);
	UMaterialInterface* const LightFunctionParent = Written(FixtureOptics::LightFunctionMaterial);

	if (!ImageParent || !LightFunctionParent)
	{
		UE_LOGFMT(LogPerihelionHeadImages, Warning, "The heads draw no images: the Generator has not written {Image} and {LightFunction}.", FixtureOptics::ImageMaterial, FixtureOptics::LightFunctionMaterial);

		return nullptr;
	}

	// The canvas draws each image once, so what it draws with is ready before the first draw. A capture fails on an
	// error in the log, so none is taken of heads whose images would stay black.
	if (const TValueOrError<void, FString> Ready = CanvasMips::MakeReady(*ImageParent); Ready.HasError())
	{
		UE_LOGFMT(LogPerihelionHeadImages, Error, "The heads' images stay black where they read {Textures}, still compiling as the rig draws them.", Ready.GetError());
	}

	// A run of the editor's binary makes a material's shaders as it is first drawn, for .4 s at a stretch: the picture
	// would hang as the first head throws an image, and the pools have none until then.
	LightFunctionParent->EnsureIsComplete();

	UPerihelionHeadImages* const Made = NewObject<UPerihelionHeadImages>(&Owner, NAME_None, RF_Transient);

	// The atlas: half floats, so a filter's shares keep their steps, with mips the shaft and the pools read blurred.
	UTextureRenderTarget2D* const Atlas = NewObject<UTextureRenderTarget2D>(Made);
	Atlas->RenderTargetFormat = RTF_RGBA16f;
	Atlas->ClearColor = FLinearColor::Black;
	Atlas->bAutoGenerateMips = true;
	Atlas->MipsSamplerFilter = TF_Trilinear;
	Atlas->AddressX = TA_Clamp;
	Atlas->AddressY = TA_Clamp;
	Atlas->InitAutoFormat(FixtureOptics::ImageAtlasTiles * FixtureOptics::ImageTileTexels, FixtureOptics::ImageAtlasTiles * FixtureOptics::ImageTileTexels);
	Atlas->UpdateResourceImmediate(true);
	Made->Images = Atlas;

	for (int32 Tile = 0; Tile < FixtureOptics::ImageCount; ++Tile)
	{
		Made->ImageMaterials.Add(UMaterialInstanceDynamic::Create(ImageParent, Made));
		UMaterialInstanceDynamic* const Projection = UMaterialInstanceDynamic::Create(LightFunctionParent, Made);
		Projection->SetTextureParameterValue(FixtureOptics::ImagesParameter, Atlas);
		Projection->SetScalarParameterValue(FixtureOptics::TileParameter, static_cast<float>(Tile));
		Made->LightFunctions.Add(Projection);
	}

	return Made;
}

void UPerihelionHeadImages::Draw(const FImageTiles& Tiles)
{
	GuardLightFunctionSlots(Tiles);

	for (TConstSetBitIterator<> Reblurred(Tiles.Reblurred()); Reblurred; ++Reblurred)
	{
		const FixtureOptics::FPoolBlur& Blur = Tiles.BlurOf(Reblurred.GetIndex());
		LightFunctions[Reblurred.GetIndex()]->SetVectorParameterValue(FixtureOptics::PoolBlurParameter, FLinearColor(Blur.Defocus, Blur.FrostShare, Blur.FrostSpread));
	}

	if (Tiles.Redrawn().Contains(true))
	{
		DrawTiles(Tiles);
	}
}

void UPerihelionHeadImages::GuardLightFunctionSlots(const FImageTiles& Tiles)
{
	// The engine says nothing in the log where a light finds no slot and lights
	// unshaped, a gobo drawn as an open disc: the rig counts its own projected tiles.
	const int32 Projected = Tiles.InUse();
	const int32 Slots = LightFunctionAtlasSlots();

	if (!bSaidSlotsShort && Projected > Slots)
	{
		UE_LOGFMT(LogPerihelionHeadImages, Error, "The light function atlas has {Slots} slots for the heads' {Projected} projected images: the lights past them draw unshaped (r.LightFunctionAtlas.Size).", Slots, Projected);
		bSaidSlotsShort = true;
	}
}

void UPerihelionHeadImages::DrawTiles(const FImageTiles& Tiles)
{
	CanvasMips::Draw(*GetOuter(), *Images, ImageMips, [this, &Tiles](UCanvas& Canvas, const FVector2D&) {
		for (TConstSetBitIterator<> Redrawn(Tiles.Redrawn()); Redrawn; ++Redrawn)
		{
			const int32 Tile = Redrawn.GetIndex();
			UMaterialInstanceDynamic& Drawn = *ImageMaterials[Tile];
			const TConstArrayView<const TCHAR*> Names = FixtureOptics::ImageVectorNames();

			for (int32 Vector = 0; Vector < Names.Num(); ++Vector)
			{
				Drawn.SetVectorParameterValue(Names[Vector], Tiles.VectorsOf(Tile)[Vector]);
			}

			const int32 Column = Tile % FixtureOptics::ImageAtlasTiles;
			const int32 Row = Tile / FixtureOptics::ImageAtlasTiles;
			const FVector2D Corner(static_cast<double>(Column), static_cast<double>(Row));
			Canvas.K2_DrawMaterial(&Drawn, Corner * FixtureOptics::ImageTileTexels, FVector2D(FixtureOptics::ImageTileTexels), FVector2D::ZeroVector, FVector2D::UnitVector);
		}
	});

	if (ExportImages.GetValueOnGameThread() != 0)
	{
		UE_LOGFMT(LogPerihelionHeadImages, Display, "The rig drew {Count} images and writes its atlas to Saved/Agent/FixtureImages.", Tiles.Redrawn().CountSetBits());
		UKismetRenderingLibrary::ExportRenderTarget(GetOuter(), Images, FPaths::ProjectSavedDir() / TEXT("Agent"), TEXT("FixtureImages.hdr"));
	}
}

void UPerihelionHeadImages::BuildMips()
{
	CanvasMips::BuildDue(*Images, ImageMips);
}
