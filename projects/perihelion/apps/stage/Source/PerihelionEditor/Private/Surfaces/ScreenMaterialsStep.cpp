#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "Surfaces/ScreenLuminance.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::ScreenMaterials
{
	namespace
	{
		/** The settings of a screen drawn on the stage's meshes: opaque and lit, so its face catches the stage's light, its content emitted on top. */
		FMaterialSettings ScreenSettings()
		{
			return {.Usages = {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes}};
		}

		/** The black face a screen's light sits on: dark, satin, catching the stage's light like any surface. */
		void ConnectFace(FMaterialGraph& Graph, const FMaterialValue BaseColor, const float Roughness)
		{
			Graph.Connect(MP_BaseColor, BaseColor);
			Graph.Connect(MP_Roughness, Graph.Scalar(TEXT("Roughness"), Roughness));
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.35f));
		}

		/** A screen whose content one function of `StageScreens.ush` computes from the given inputs, emitted at `Nits` on a black face. */
		TValueOrError<void, FString> BuildContentScreen(FMaterialGraph& Graph, const TCHAR* Function, const TArray<TPair<FName, FMaterialValue>>& Inputs, const float Nits)
		{
			TArray<FString> Arguments;

			for (const TPair<FName, FMaterialValue>& Input : Inputs)
			{
				Arguments.Add(Input.Key.ToString());
			}
			Arguments.Add(TEXT("Show"));

			const FString Body = FString::Printf(TEXT("return %s(%s);"), Function, *FString::Join(Arguments, TEXT(", ")));
			const FMaterialValue Content = Graph.Custom(Function, CMOT_Float3, Body, Inputs, {TEXT("StageScreens.ush")});

			ConnectFace(Graph, Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)), 0.3f);
			Graph.Connect(MP_EmissiveColor, Graph.Multiply(Content, Graph.Scalar(TEXT("Nits"), Nits)));

			return MakeValue();
		}

		/** A dot matrix of `PerMetre` diodes per metre over a point of a plane: each diode as bright as the matrix's mean luminance over its fill. */
		FMaterialValue DiodeMatrix(FMaterialGraph& Graph, UTexture& Diode, const FMaterialValue Point, const double PerMetre)
		{
			const FMaterialValue Coordinates = Graph.Multiply(Point, Graph.Constant(FVector2D(PerMetre, -PerMetre)));
			const FMaterialValue Light = FMaterialGraph::Channel(Graph.Texture(TEXT("Diode"), Diode, SAMPLERTYPE_Masks, Coordinates), TextureChannel::Red);

			return Graph.Multiply(Light, Graph.Constant(static_cast<float>(1.0 / SurfaceTextures::LedDiodeFill())));
		}

		/**
		 * The LED wall and its wings: the act's look and the cue's trace, computed per point of the plan's across and up so the wings continue the wall, emitted through 43 diodes per metre in
		 * modules of half a metre.
		 */
		TValueOrError<void, FString> BuildLed(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TValueOrError<UTexture*, FString> Turbulence = SurfaceGraph::FindTexture(Context, SurfaceTextures::Turbulence);
			const TValueOrError<UTexture*, FString> Diode = SurfaceGraph::FindTexture(Context, SurfaceTextures::LedDiode);
			const TValueOrError<UTexture*, FString> Module = SurfaceGraph::FindTexture(Context, SurfaceTextures::LedModule);

			for (const TValueOrError<UTexture*, FString>* const Found : {&Turbulence, &Diode, &Module})
			{
				if (Found->HasError())
				{
					return MakeError(Found->GetError());
				}
			}

			const FMaterialValue Point = SurfaceGraph::PlanFacingAudience(Graph);
			const TArray<TPair<FName, FMaterialValue>> Inputs = {{TEXT("Point"), Point}, {TEXT("Turbulence"), Graph.TextureObject(*Turbulence.GetValue())}};
			const FMaterialValue Content = Graph.Custom(TEXT("LedContent"), CMOT_Float3, TEXT("return StageLedContent(Point, Turbulence, TurbulenceSampler, Show);"), Inputs, {TEXT("StageLed.ush")});

			const double ModulesPerMetre = 1.0 / SurfaceTextures::LedModuleMetres;
			const FMaterialValue ModuleCoordinates = Graph.Multiply(Point, Graph.Constant(FVector2D(ModulesPerMetre, -ModulesPerMetre)));
			const FMaterialValue Seams = FMaterialGraph::Channel(Graph.Texture(TEXT("Module"), *Module.GetValue(), SAMPLERTYPE_Masks, ModuleCoordinates), TextureChannel::Red);
			const FMaterialValue Diodes = DiodeMatrix(Graph, *Diode.GetValue(), Point, SurfaceTextures::LedDiodesPerMetre);

			// The diodes' lenses read pale against the black face when the wall is dark.
			const FMaterialValue Face =
				Graph.Lerp(Graph.Colour(TEXT("FaceColor"), FLinearColor(0.008f, 0.008f, 0.009f)), Graph.Colour(TEXT("LensColor"), FLinearColor(0.08f, 0.08f, 0.08f)), Graph.Multiply(Diodes, Graph.Constant(static_cast<float>(SurfaceTextures::LedDiodeFill()))));
			ConnectFace(Graph, Face, 0.45f);

			const FMaterialValue Luminance = Graph.Multiply(Graph.Multiply(Content, Graph.Scalar(TEXT("Nits"), ScreenLuminance::LedWall)), Graph.Multiply(Diodes, Seams));
			Graph.Connect(MP_EmissiveColor, Luminance);

			return MakeValue();
		}

		/** The canopy over the hall: a dot matrix of six per metre in the plan's across and toward, lit as the act's canopy level. */
		TValueOrError<void, FString> BuildCanopy(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TValueOrError<UTexture*, FString> Diode = SurfaceGraph::FindTexture(Context, SurfaceTextures::LedDiode);

			if (Diode.HasError())
			{
				return MakeError(Diode.GetError());
			}

			const FMaterialValue Point = SurfaceGraph::PlanPoint(Graph);
			const FMaterialValue Content = Graph.Custom(TEXT("Canopy"), CMOT_Float3, TEXT("return StageCanopy(Point, Show);"), {{TEXT("Point"), Point}}, {TEXT("StageScreens.ush")});
			const FMaterialValue Dots = DiodeMatrix(Graph, *Diode.GetValue(), Graph.Mask(Point, true, false, true), 6.0);

			ConnectFace(Graph, Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)), 0.6f);
			Graph.Connect(MP_EmissiveColor, Graph.Multiply(Graph.Multiply(Content, Dots), Graph.Scalar(TEXT("Nits"), ScreenLuminance::Canopy)));

			return MakeValue();
		}

		/** The LED strips: the act's two colours mixed, pumping with the kick. */
		TValueOrError<void, FString> BuildStrip(FMaterialGraph& Graph)
		{
			const FMaterialValue Mixed = Graph.Add(Graph.Multiply(Graph.ShowColour(ShowParameters::Primary), Graph.Constant(0.32f)), Graph.Multiply(Graph.ShowColour(ShowParameters::Secondary), Graph.Constant(0.23f)));
			const FMaterialValue Pump = Graph.Add(Graph.Constant(0.35f), Graph.ShowScalar(ShowParameters::Pulse));

			ConnectFace(Graph, Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)), 0.3f);
			Graph.Connect(MP_EmissiveColor, Graph.Multiply(Graph.Multiply(Mixed, Pump), Graph.Scalar(TEXT("Nits"), ScreenLuminance::Strip)));

			return MakeValue();
		}

		/** The wash curtains: unlit fans of light added over what is behind them. */
		TValueOrError<void, FString> BuildWashCurtain(FMaterialGraph& Graph)
		{
			const FMaterialValue Content = Graph.Custom(TEXT("WashCurtain"), CMOT_Float3, TEXT("return StageWashCurtain(Coordinates, Show);"), {{TEXT("Coordinates"), Graph.TextureCoordinate(0)}}, {TEXT("StageScreens.ush")});
			Graph.Connect(MP_EmissiveColor, Graph.Multiply(Content, Graph.Scalar(TEXT("Nits"), ScreenLuminance::WashCurtain)));

			return MakeValue();
		}

		/** Writes one screen, passing on its failure. */
		TValueOrError<void, FString> WriteScreen(FGeneratorContext& Context, const TCHAR* Name, const FMaterialSettings& Settings, MaterialAssetWriter::FBuildGraph Build)
		{
			const TValueOrError<UMaterial*, FString> Written = MaterialAssetWriter::WriteGraphMaterial(Context, Name, Settings, Build);

			if (Written.HasError())
			{
				return MakeError(Written.GetError());
			}

			return MakeValue();
		}

		/** Writes every screen. */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const FMaterialSettings Curtain = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .bIsTwoSided = true, .Usages = {MATUSAGE_InstancedStaticMeshes}};

			const TPair<const TCHAR*, TFunction<TValueOrError<void, FString>(FMaterialGraph&)>> Screens[] = {
				{StageAssets::LedMaterial,
					[&Context](FMaterialGraph& Graph) {
				return BuildLed(Context, Graph);
			}},
				{StageAssets::RibbonMaterial,
					[](FMaterialGraph& Graph) {
				return BuildContentScreen(Graph, TEXT("StageRibbon"), {{TEXT("Coordinates"), Graph.TextureCoordinate(0)}, {TEXT("Point"), SurfaceGraph::PlanPoint(Graph)}}, ScreenLuminance::Ribbon);
			}},
				{StageAssets::EdgeLightMaterial,
					[](FMaterialGraph& Graph) {
				return BuildContentScreen(Graph, TEXT("StageEdgeLight"), {{TEXT("Point"), SurfaceGraph::PlanPoint(Graph)}}, ScreenLuminance::EdgeLight);
			}},
				{StageAssets::SpineLedMaterial,
					[](FMaterialGraph& Graph) {
				return BuildContentScreen(Graph, TEXT("StageSpineLed"), {{TEXT("Point"), SurfaceGraph::PlanPoint(Graph)}}, ScreenLuminance::SpineLed);
			}},
				{StageAssets::CanopyMaterial,
					[&Context](FMaterialGraph& Graph) {
				return BuildCanopy(Context, Graph);
			}},
				{StageAssets::StripMaterial,
					[](FMaterialGraph& Graph) {
				return BuildStrip(Graph);
			}},
			};

			for (const TPair<const TCHAR*, TFunction<TValueOrError<void, FString>(FMaterialGraph&)>>& Screen : Screens)
			{
				const TValueOrError<void, FString> Written = WriteScreen(Context, Screen.Key, ScreenSettings(), Screen.Value);

				if (Written.HasError())
				{
					return MakeError(Written.GetError());
				}
			}

			return WriteScreen(Context, StageAssets::WashCurtainMaterial, Curtain, [](FMaterialGraph& Graph) {
				return BuildWashCurtain(Graph);
			});
		}
	}
}

// The stage's light sources drawn as screens: the LED wall, the ribbons, the edge lights, the spine, the canopy, the strips and the wash curtains.
PERIHELION_GENERATOR_STEP(ScreenMaterials, Perihelion::StepOrder::Materials)
{
	return Perihelion::ScreenMaterials::Write(Context);
}
