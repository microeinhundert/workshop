#include "Materials/Material.h"

#include "Finish.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "Surfaces/ScreenLuminance.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::FinishMaterials
{
	namespace
	{
		/** A texture the finish master samples: its parameter's name and the baked texture it starts with. */
		struct FFinishTexture
		{
			const TCHAR* Parameter;
			const TCHAR* Texture;
		};

		/** The textures of the finish master. */
		constexpr FFinishTexture FinishTextures[] = {
			{TEXT("Grain"), SurfaceTextures::Grain},
			{TEXT("Brushed"), SurfaceTextures::BrushedRelief},
			{TEXT("Perforation"), SurfaceTextures::Perforation},
			{TEXT("PerforationRelief"), SurfaceTextures::PerforationRelief},
			{TEXT("Lens"), SurfaceTextures::Lens},
			{TEXT("LensRelief"), SurfaceTextures::LensRelief},
		};

		/** `1 + Amount * (2 * Value - 1)`: a factor around 1 that a grain channel varies by `Amount` either way. */
		FMaterialValue Varied(FMaterialGraph& Graph, const FMaterialValue Value, const FMaterialValue Amount)
		{
			const FMaterialValue Centred = Graph.Subtract(Graph.Multiply(Value, Graph.Constant(2.0f)), Graph.Constant(1.0f));

			return Graph.Add(Graph.Constant(1.0f), Graph.Multiply(Amount, Centred));
		}

		/** The light a finish gives off, in nits: a lit control's colour, a marker in the act's colours, a lens lit by its fixture, a small screen's content, else none. */
		FMaterialValue FinishEmission(FMaterialGraph& Graph, const FMaterialValue Coordinates)
		{
			const FMaterialValue Nits = Graph.Scalar(TEXT("EmissiveNits"), ScreenLuminance::LitControl);
			const FMaterialValue Lit = Graph.Multiply(Graph.Colour(TEXT("EmissiveColor"), FLinearColor::White), Nits);

			const FMaterialValue ActColour = Graph.Lerp(Graph.ShowColour(ShowParameters::Secondary), Graph.ShowColour(ShowParameters::Primary), Graph.Constant(0.5f));
			const FMaterialValue Tinted = Graph.Multiply(Graph.Add(Graph.Multiply(ActColour, Graph.Constant(0.75f)), Graph.Constant(0.25f)), Nits);

			// The fixture that owns a lens writes its light, colour times nits, into the instance's first three custom floats.
			const FMaterialValue LensLight = Graph.PerInstanceCustomData3(0);

			const TArray<TPair<FName, FMaterialValue>> Inputs = {{TEXT("Coordinates"), Coordinates}};
			const TArray<TPair<FName, FMaterialValue>> WaveformInputs = {{TEXT("Coordinates"), Coordinates}, {TEXT("Across"), Graph.Mask(SurfaceGraph::PlanPoint(Graph), true, false)}};
			const FMaterialValue Waveform = Graph.Multiply(Graph.Custom(TEXT("Waveform"), CMOT_Float3, TEXT("return StageWaveform(Coordinates, Across, Show);"), WaveformInputs, {TEXT("StageFinish.ush")}), Nits);
			const FMaterialValue Meter = Graph.Multiply(Graph.Custom(TEXT("MeterBars"), CMOT_Float3, TEXT("return StageMeterBars(Coordinates, Show);"), Inputs, {TEXT("StageFinish.ush")}), Nits);

			const FMaterialValue Dark = Graph.Constant(FLinearColor::Black);
			const FMaterialValue Screens = Graph.Switch(TEXT("IsWaveform"), false, Waveform, Graph.Switch(TEXT("IsMeter"), false, Meter, Dark));

			return Graph.Switch(TEXT("IsLuminous"), false, Lit, Graph.Switch(TEXT("IsStageTinted"), false, Tinted, Graph.Switch(TEXT("IsLens"), false, LensLight, Screens)));
		}

		/**
		 * The finish master: a colour, metal and roughness on the mesh's first texture coordinate, varied by a grain, with what a finish turns on: brushed streaks, a perforated plate, a
		 * Fresnel lens with its collar, and its light. A finish that is clear-coated draws with the clear coat model, whose coat the master's custom data carry.
		 */
		TValueOrError<void, FString> BuildFinish(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			TMap<FString, UTexture*> Textures;

			for (const FFinishTexture& Texture : FinishTextures)
			{
				const TValueOrError<UTexture*, FString> Found = SurfaceGraph::FindTexture(Context, Texture.Texture);

				if (Found.HasError())
				{
					return MakeError(Found.GetError());
				}

				Textures.Add(Texture.Parameter, Found.GetValue());
			}

			const FMaterialValue Coordinates = Graph.TextureCoordinate(0);
			const FMaterialValue Cells = Graph.Divide(Graph.Append(Graph.Scalar(TEXT("CellsAcross"), 88.0f), Graph.Scalar(TEXT("CellsDown"), 32.0f)), Graph.Constant(static_cast<float>(SurfaceTextures::PerforationCells)));
			const FMaterialValue PlateCoordinates = Graph.Multiply(Coordinates, Cells);

			const FMaterialValue Grain = Graph.Texture(TEXT("Grain"), *Textures[TEXT("Grain")], SAMPLERTYPE_Masks, Graph.Multiply(Coordinates, Graph.Scalar(TEXT("GrainTiles"), 4.0f)));
			const FMaterialValue Brushed = Graph.Texture(TEXT("Brushed"), *Textures[TEXT("Brushed")], SAMPLERTYPE_Normal, Graph.Multiply(Coordinates, Graph.Scalar(TEXT("BrushedTiles"), 8.0f)));
			const FMaterialValue Plate = Graph.Texture(TEXT("Perforation"), *Textures[TEXT("Perforation")], SAMPLERTYPE_Masks, PlateCoordinates);
			const FMaterialValue PlateRelief = Graph.Texture(TEXT("PerforationRelief"), *Textures[TEXT("PerforationRelief")], SAMPLERTYPE_Normal, PlateCoordinates);
			const FMaterialValue Lens = Graph.Texture(TEXT("Lens"), *Textures[TEXT("Lens")], SAMPLERTYPE_Masks, Coordinates);
			const FMaterialValue LensRelief = Graph.Texture(TEXT("LensRelief"), *Textures[TEXT("LensRelief")], SAMPLERTYPE_Normal, Coordinates);

			const FMaterialValue OnPlate = Graph.Switch(TEXT("IsPerforated"), false, FMaterialGraph::Channel(Plate, TextureChannel::Red), Graph.Constant(1.0f));
			const FMaterialValue Collar = Graph.Switch(TEXT("IsLens"), false, FMaterialGraph::Channel(Lens, TextureChannel::Green), Graph.Constant(0.0f));

			const FMaterialValue Grained = Graph.Multiply(Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)), Varied(Graph, FMaterialGraph::Channel(Grain, TextureChannel::Red), Graph.Scalar(TEXT("GrainAlbedo"), 0.08f)));
			const FMaterialValue Holed = Graph.Multiply(Grained, Graph.Lerp(Graph.Scalar(TEXT("HoleDarkness"), 0.05f), Graph.Constant(1.0f), OnPlate));
			Graph.Connect(MP_BaseColor, Graph.Lerp(Holed, Graph.Colour(TEXT("CollarColor"), FLinearColor(0.012f, 0.012f, 0.013f)), Collar));

			const FMaterialValue GrainRoughness = Graph.Multiply(Graph.Scalar(TEXT("GrainRoughness"), 0.04f), Graph.Subtract(Graph.Multiply(FMaterialGraph::Channel(Grain, TextureChannel::Green), Graph.Constant(2.0f)), Graph.Constant(1.0f)));
			const FMaterialValue Rough = Graph.Add(Graph.Scalar(TEXT("Roughness"), 0.5f), GrainRoughness);
			Graph.Connect(MP_Roughness, Graph.Saturate(Graph.Lerp(Rough, Graph.Scalar(TEXT("CollarRoughness"), 0.45f), Collar)));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.5f));

			const FMaterialValue Flat = Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f));
			const FMaterialValue LensNormal = Graph.Switch(TEXT("IsLens"), false, LensRelief, Flat);
			const FMaterialValue BrushedNormal = Graph.Switch(TEXT("IsBrushed"), false, Brushed, LensNormal);
			Graph.Connect(MP_Normal, Graph.Switch(TEXT("IsPerforated"), false, PlateRelief, BrushedNormal));

			Graph.Connect(MP_CustomData0, Graph.Scalar(TEXT("ClearCoat"), 1.0f));
			Graph.Connect(MP_CustomData1, Graph.Scalar(TEXT("ClearCoatRoughness"), 0.1f));
			Graph.Connect(MP_EmissiveColor, FinishEmission(Graph, Coordinates));

			return MakeValue();
		}

		/** A finish's values. */
		FMaterialInstanceSpec FinishSpec(const EFinish Finish)
		{
			switch (Finish)
			{
				case EFinish::CoatedBody:
					return {
						.Scalars = {{TEXT("Roughness"), 0.32f}, {TEXT("Specular"), 0.54f}, {TEXT("ClearCoat"), 0.5f}, {TEXT("ClearCoatRoughness"), 0.14f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.022f, 0.023f, 0.026f)}}, .ShadingModel = MSM_ClearCoat};
				case EFinish::MachinedTrim:
					return {.Scalars = {{TEXT("Roughness"), 0.155f}, {TEXT("Metallic"), 1.0f}, {TEXT("GrainRoughness"), 0.06f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.52f, 0.56f, 0.63f)}}, .Switches = {{TEXT("IsBrushed"), true}}};
				case EFinish::Matte:
					return {.Scalars = {{TEXT("Roughness"), 0.54f}, {TEXT("Specular"), 0.33f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.012f, 0.012f, 0.014f)}}};
				case EFinish::PerforatedGrille:
					return {.Scalars = {{TEXT("Roughness"), 0.54f}, {TEXT("CellsAcross"), 88.0f}, {TEXT("CellsDown"), 32.0f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.021f)}}, .Switches = {{TEXT("IsPerforated"), true}}};
				case EFinish::LitControlCyan:
					return {.Scalars = {{TEXT("Roughness"), 0.25f}}, .Vectors = {{TEXT("EmissiveColor"), FLinearColor(0.04f, 0.66f, 0.92f)}}, .Switches = {{TEXT("IsLuminous"), true}}};
				case EFinish::LitControlAmber:
					return {.Scalars = {{TEXT("Roughness"), 0.25f}}, .Vectors = {{TEXT("EmissiveColor"), FLinearColor(1.0f, 0.19f, 0.022f)}}, .Switches = {{TEXT("IsLuminous"), true}}};
				case EFinish::LitControlGreen:
					return {.Scalars = {{TEXT("Roughness"), 0.25f}}, .Vectors = {{TEXT("EmissiveColor"), FLinearColor(0.06f, 0.98f, 0.32f)}}, .Switches = {{TEXT("IsLuminous"), true}}};
				case EFinish::StageTintedMarker:
					return {.Scalars = {{TEXT("Roughness"), 0.4f}, {TEXT("EmissiveNits"), ScreenLuminance::Marker}}, .Switches = {{TEXT("IsStageTinted"), true}}};
				case EFinish::LensGlass:
					return {
						.Scalars = {{TEXT("Roughness"), 0.064f}, {TEXT("Specular"), 0.76f}, {TEXT("ClearCoat"), 1.0f}, {TEXT("ClearCoatRoughness"), 0.02f}},
						.Vectors = {{TEXT("BaseColor"), FLinearColor(0.01f, 0.01f, 0.012f)}},
						.Switches = {{TEXT("IsLens"), true}},
						.ShadingModel = MSM_ClearCoat,
					};
				case EFinish::WaveformScreen:
					return {
						.Scalars = {{TEXT("Roughness"), 0.08f}, {TEXT("Specular"), 0.6f}, {TEXT("EmissiveNits"), ScreenLuminance::SmallScreen}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.005f, 0.005f, 0.006f)}}, .Switches = {{TEXT("IsWaveform"), true}}};
				case EFinish::MeterBars:
					return {.Scalars = {{TEXT("Roughness"), 0.1f}, {TEXT("Specular"), 0.6f}, {TEXT("EmissiveNits"), ScreenLuminance::SmallScreen}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.005f, 0.005f, 0.006f)}}, .Switches = {{TEXT("IsMeter"), true}}};
				case EFinish::RedAnodised:
					return {.Scalars = {{TEXT("Roughness"), 0.28f}, {TEXT("Metallic"), 1.0f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.43f, 0.008f, 0.006f)}}};
				case EFinish::BrushedAluminium:
					return {.Scalars = {{TEXT("Roughness"), 0.26f}, {TEXT("Metallic"), 1.0f}, {TEXT("GrainRoughness"), 0.1f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.6f, 0.62f, 0.65f)}}, .Switches = {{TEXT("IsBrushed"), true}}};
				case EFinish::DarkComposite:
					return {.Scalars = {{TEXT("Roughness"), 0.4f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.014f, 0.015f, 0.02f)}}};
				case EFinish::FineGrille:
					return {.Scalars = {{TEXT("Roughness"), 0.54f}, {TEXT("CellsAcross"), 141.0f}, {TEXT("CellsDown"), 130.0f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.021f)}}, .Switches = {{TEXT("IsPerforated"), true}}};
				case EFinish::Brass:
					return {.Scalars = {{TEXT("Roughness"), 0.155f}, {TEXT("Metallic"), 1.0f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.75f, 0.56f, 0.22f)}}};
			}

			checkNoEntry();
			return {};
		}

		/** Writes the master and every finish's instance. */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const FMaterialSettings Settings = {.Usages = {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Master = MaterialAssetWriter::WriteGraphMaterial(Context, StageAssets::FinishMaterialParent, Settings, [&Context](FMaterialGraph& Graph) {
				return BuildFinish(Context, Graph);
			});

			if (Master.HasError())
			{
				return MakeError(Master.GetError());
			}

			for (int32 Index = 0; Index < FinishCount; ++Index)
			{
				const EFinish Finish = static_cast<EFinish>(Index);
				const TValueOrError<UMaterialInstanceConstant*, FString> Instance = MaterialAssetWriter::WriteMaterialInstance(Context, StageAssets::FinishMaterial(Finish), StageAssets::FinishMaterialParent, FinishSpec(Finish));

				if (Instance.HasError())
				{
					return MakeError(Instance.GetError());
				}
			}

			return MakeValue();
		}
	}
}

// The finishes of the stage's equipment: one lit master and an instance per finish, which each mesh's material slot of that finish draws with.
PERIHELION_GENERATOR_STEP(FinishMaterials, Perihelion::StepOrder::Materials)
{
	return Perihelion::FinishMaterials::Write(Context);
}
