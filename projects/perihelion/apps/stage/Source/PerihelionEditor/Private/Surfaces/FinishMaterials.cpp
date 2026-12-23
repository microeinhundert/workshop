#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"

#include "Finish.h"
#include "FixturePersonality.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "LensLight.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Surfaces/MaterialSets.h"
#include "Surfaces/ScreenLuminance.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::FinishMaterials
{
	namespace
	{
		/**
		 * The textures of the finish master, in the order `BuildFinish` reads them.
		 */
		constexpr const TCHAR* FinishTextures[] = {SurfaceTextures::Grain, SurfaceTextures::Smudge, SurfaceTextures::BrushedRelief, SurfaceTextures::Perforation, SurfaceTextures::PerforationRelief, SurfaceTextures::RubberRelief};

		/**
		 * The brightest a lens is drawn, nits: past the camera's white by many stops at any show exposure, and within
		 * what the engine's half-float scene colour holds.
		 */
		constexpr double LensLuminanceLimit = 500000.0;

		/**
		 * The light a moving head's optics scatter toward a viewer outside its beam (`LensLight`), as its lens shows it
		 * (`StageLensGlow`): a small core and the zoom's lens group behind the front glass, which shift as the viewer
		 * moves. The head is modelled with its lens looking along the plan's +z, so the plan's axes in the mesh's own
		 * frame give the point of the glass and the view; the light its fixture writes is dark on every other thing
		 * dressed in the glass.
		 */
		FGraphValue LensEmission(FMaterialGraph& Graph)
		{
			const FVector PlanAxes[] = {StageSpace::Direction(FVector::XAxisVector), StageSpace::Direction(FVector::YAxisVector), StageSpace::Direction(FVector::ZAxisVector)};
			const FGraphValue Local = Graph.LocalPosition();
			const FGraphValue Camera = Graph.CameraVector();

			/**
			 * A direction as a constant of the graph.
			 */
			const auto Vector = [&Graph](const FVector& Axis) {
				return Graph.Constant(FLinearColor(static_cast<float>(Axis.X), static_cast<float>(Axis.Y), static_cast<float>(Axis.Z)));
			};

			/**
			 * How far the point of the glass lies along one of the plan's axes from the head's pivot, centimetres.
			 */
			const auto Across = [&Graph, &Local, &PlanAxes, &Vector](const int32 Axis) {
				return Graph.Dot(Local, Vector(PlanAxes[Axis]));
			};

			/**
			 * How much of the way to the viewer runs along one of the plan's axes as the head has turned it.
			 */
			const auto Toward = [&Graph, &Camera, &PlanAxes, &Vector](const int32 Axis) {
				return Graph.Dot(Camera, Graph.InstanceToWorld(Vector(PlanAxes[Axis])));
			};

			const FGraphValue OnGlass = Graph.Append(Across(0), Across(1));
			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("OnGlass"), OnGlass},
				{TEXT("PixelWidth"), Graph.Max(Graph.Length(Graph.Ddx(OnGlass)), Graph.Length(Graph.Ddy(OnGlass)))},
				{TEXT("Toward"), Graph.Append(Graph.Append(Toward(0), Toward(1)), Toward(2))},
				{TEXT("Radius"), Graph.Constant(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre)},
				{TEXT("FieldSine"), Graph.PerInstanceCustomData(LensLight::FieldSineIndex, 0.0f)},
				{TEXT("Frost"), Graph.PerInstanceCustomData(LensLight::FrostIndex, 0.0f)},
			};
			const TCHAR* const Glow = TEXT("return StageLensGlow(OnGlass / Radius, normalize(Toward), Radius, PixelWidth / Radius, FieldSine, Frost);");
			const FGraphValue Seen = Graph.Custom(TEXT("LensGlow"), CMOT_Float1, Glow, Inputs, {TEXT("StageLens.ush")});

			return Graph.Min(Graph.PerInstanceCustomData3(LensLight::ScatteredIndex, FLinearColor::Black) * Seen, Graph.Constant(LensLuminanceLimit));
		}

		/**
		 * The light a finish gives off, in nits: a lit key's colour, a marker in the act's colours, a lens lit by its
		 * fixture, a small screen's content, else none.
		 */
		FGraphValue FinishEmission(FMaterialGraph& Graph)
		{
			const FGraphValue Coordinates = Graph.TextureCoordinate(0);
			const FGraphValue Nits = Graph.Scalar(TEXT("EmissiveNits"), ScreenLuminance::LitControl);
			const FGraphValue Lit = Graph.Colour(TEXT("EmissiveColor"), FLinearColor::White) * Nits;

			const FGraphValue ActColour = Graph.Lerp(Graph.ShowColour(ShowParameters::Secondary), Graph.ShowColour(ShowParameters::Primary), Graph.Constant(0.5));
			const FGraphValue Tinted = (ActColour * 0.75 + 0.25) * Nits;

			// The small screens keep their 0 to 1 coordinates, v downward, as every screen does.
			const TPair<FName, FGraphValue> WaveformInputs[] = {{TEXT("Coordinates"), Coordinates}, {TEXT("Across"), SurfaceGraph::PlanPoint(Graph).X()}};
			const TPair<FName, FGraphValue> MeterInputs[] = {{TEXT("Coordinates"), Coordinates}};
			const FGraphValue Waveform = Graph.Custom(TEXT("Waveform"), CMOT_Float3, TEXT("return StageWaveform(Coordinates, Across, Show);"), WaveformInputs, {TEXT("StageFinish.ush")}) * Nits;
			const FGraphValue Meter = Graph.Custom(TEXT("MeterBars"), CMOT_Float3, TEXT("return StageMeterBars(Coordinates, Show);"), MeterInputs, {TEXT("StageFinish.ush")}) * Nits;

			const FGraphValue Sheet = Graph.Custom(TEXT("DeskSheet"), CMOT_Float3, TEXT("return StageDeskSheet(Coordinates, Across, Show);"), WaveformInputs, {TEXT("StageDeskSheet.ush")}) * Nits;

			const FGraphValue Dark = Graph.Constant(FLinearColor::Black);
			const FGraphValue Screens = Graph.Switch(TEXT("IsWaveform"), false, Waveform, Graph.Switch(TEXT("IsMeter"), false, Meter, Graph.Switch(TEXT("IsDeskSheet"), false, Sheet, Dark)));

			return Graph.Switch(TEXT("IsLuminous"), false, Lit, Graph.Switch(TEXT("IsStageTinted"), false, Tinted, Graph.Switch(TEXT("IsLens"), false, LensEmission(Graph), Screens)));
		}

		/**
		 * The finish master: a colour, metal and roughness on the mesh's first texture coordinate in metres, weathered
		 * (`SurfaceGraph::Weathered`), with what a finish turns on: brushed streaks, a perforated plate over the black
		 * cloth behind it, a powder coat's orange peel, a lens's light, and a lit key's or a screen's light.
		 */
		TValueOrError<void, FString> BuildFinish(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, FinishTextures);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const TArray<UTexture*>& Textures = Found.GetValue();
			UTexture& Grain = *Textures[0];
			UTexture& Smudge = *Textures[1];
			const FGraphValue Metres = Graph.TextureCoordinate(SurfaceGraph::MetresChannel);

			// A perforated plate's holes on a staggered pitch, two pitches to the texture's tile.
			const FGraphValue PlateCoordinates = Metres / (Graph.Scalar(TEXT("HolePitch"), 0.006f) * SurfaceTextures::PerforationCells);
			const FGraphValue Plate = Graph.Texture(TEXT("Perforation"), *Textures[3], SAMPLERTYPE_LinearGrayscale, PlateCoordinates).Channel(TextureChannel::Red);
			const FGraphValue OnPlate = Graph.Switch(TEXT("IsPerforated"), false, Plate, Graph.Constant(1.0));

			const SurfaceGraph::FSurfaceLook Weathered = SurfaceGraph::Weathered(Graph, Grain, Smudge, Metres,
				{
					.BaseColor = Graph.Colour(TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.035f)),
					.Roughness = Graph.Scalar(TEXT("Roughness"), 0.5f),
					.Metallic = Graph.Scalar(TEXT("Metallic"), 0.0f),
				});

			// Through a hole the black acoustic cloth behind the plate shows, matte.
			Graph.Connect(MP_BaseColor, Graph.Lerp(Graph.Colour(TEXT("HoleColor"), FLinearColor(0.012f, 0.012f, 0.012f)), Weathered.BaseColor, OnPlate));
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Constant(0.9), Weathered.Roughness, OnPlate));
			Graph.Connect(MP_Metallic, *Weathered.Metallic * OnPlate);
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.5f));
			Graph.Connect(MP_Anisotropy, Graph.Scalar(TEXT("Anisotropy"), 0.0f));

			const FGraphValue Flat = Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f));
			const FGraphValue Brushed = Graph.Texture(TEXT("Brushed"), *Textures[2], SAMPLERTYPE_Normal, Metres / SurfaceTextures::BrushedMetres);
			const FGraphValue PlateRelief = Graph.Texture(TEXT("PerforationRelief"), *Textures[4], SAMPLERTYPE_Normal, PlateCoordinates);
			const FGraphValue Peel = Graph.Texture(TEXT("OrangePeelRelief"), *Textures[5], SAMPLERTYPE_Normal, Metres / SurfaceTextures::RubberMetres);
			const FGraphValue Base = Graph.Switch(TEXT("IsPerforated"), false, PlateRelief, Graph.Switch(TEXT("IsBrushed"), false, Brushed, Flat));
			Graph.Connect(MP_Normal, SurfaceGraph::DetailedNormal(Graph, Base, Peel, Graph.Scalar(TEXT("OrangePeel"), 0.0f)));

			Graph.Connect(MP_CustomData0, Graph.Scalar(TEXT("ClearCoat"), 1.0f));
			Graph.Connect(MP_CustomData1, Graph.Scalar(TEXT("ClearCoatRoughness"), 0.03f));
			Graph.Connect(MP_EmissiveColor, FinishEmission(Graph));

			return MakeValue();
		}

		/**
		 * A finish's instance: its real material's colour, metal and roughness and what its life does to it.
		 */
		FMaterialInstanceSpec FinishSpec(const EFinish Finish)
		{
			// Black textured powder coat, the paint of fixture covers, truss fittings and girders: a 3.5% albedo,
			// satin, its orange peel catching a grazing light, dusty on top, scuffed.
			FMaterialInstanceSpec PowderCoat = {
				.Scalars = {{TEXT("Roughness"), 0.45f}, {TEXT("OrangePeel"), 0.35f}, {TEXT("DustAmount"), 0.5f}, {TEXT("ScratchAmount"), 0.35f}, {TEXT("SmudgeAmount"), 0.25f}},
				.Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}},
			};

			/**
			 * Bare aluminium (F0 0.91), machined or brushed, its streaks running along the part.
			 */
			const auto Aluminium = [](const float Roughness, const float Anisotropy) {
				return FMaterialInstanceSpec{
					.Scalars = {{TEXT("Roughness"), Roughness}, {TEXT("Metallic"), 1.0f}, {TEXT("Anisotropy"), Anisotropy}, {TEXT("DustAmount"), 0.3f}, {TEXT("SmudgeAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.2f}},
					.Vectors = {{TEXT("BaseColor"), FLinearColor(0.913f, 0.922f, 0.924f)}, {TEXT("ScratchColor"), FLinearColor(0.75f, 0.75f, 0.76f)}},
					.Switches = {{TEXT("IsBrushed"), true}},
				};
			};

			/**
			 * A grille of black powder-coated perforated steel, half open, over black acoustic cloth.
			 */
			const auto Grille = [&PowderCoat](const float HolePitch) {
				FMaterialInstanceSpec Spec = PowderCoat;
				Spec.Scalars.Add(TEXT("HolePitch"), HolePitch);
				Spec.Scalars.Add(TEXT("OrangePeel"), 0.0f);
				Spec.Switches.Add(TEXT("IsPerforated"), true);

				return Spec;
			};

			/**
			 * A key of translucent silicone, milky when dark, lit from behind by an RGB LED.
			 */
			const auto LitKey = [](const FLinearColor& Colour) {
				return FMaterialInstanceSpec{
					.Scalars = {{TEXT("Roughness"), 0.55f}, {TEXT("SmudgeAmount"), 0.6f}, {TEXT("EmissiveNits"), ScreenLuminance::LitControl}},
					.Vectors = {{TEXT("BaseColor"), FLinearColor(0.2f, 0.2f, 0.2f)}, {TEXT("EmissiveColor"), Colour}},
					.Switches = {{TEXT("IsLuminous"), true}},
				};
			};

			/**
			 * A display under glass: black when dark, glossy, fingerprinted.
			 */
			const auto Display = [](const TCHAR* const Switch, const float Nits = ScreenLuminance::SmallScreen) {
				return FMaterialInstanceSpec{
					.Scalars = {{TEXT("Roughness"), 0.06f}, {TEXT("Specular"), 0.5f}, {TEXT("SmudgeAmount"), 0.5f}, {TEXT("EmissiveNits"), Nits}},
					.Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.02f)}},
					.Switches = {{Switch, true}},
				};
			};

			switch (Finish)
			{
				case EFinish::CoatedBody:
					return PowderCoat;
				case EFinish::MachinedTrim:
					return Aluminium(0.32f, 0.4f);
				case EFinish::Matte:
					// Moulded black ABS with a fine spark-eroded texture: matte, and smudged where hands touch it.
					return {.Scalars = {{TEXT("Roughness"), 0.62f}, {TEXT("DustAmount"), 0.5f}, {TEXT("SmudgeAmount"), 0.5f}, {TEXT("ScratchAmount"), 0.15f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.031f)}}};
				case EFinish::PerforatedGrille:
					return Grille(0.006f);
				case EFinish::LitControlCyan:
					return LitKey(FLinearColor(0.04f, 0.66f, 0.92f));
				case EFinish::LitControlAmber:
					return LitKey(FLinearColor(1.0f, 0.19f, 0.022f));
				case EFinish::LitControlGreen:
					return LitKey(FLinearColor(0.06f, 0.98f, 0.32f));
				case EFinish::StageTintedMarker:
					// An opal acrylic lens over a low LED step light.
					return {.Scalars = {{TEXT("Roughness"), 0.15f}, {TEXT("DustAmount"), 0.6f}, {TEXT("EmissiveNits"), ScreenLuminance::Marker}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.45f, 0.45f, 0.45f)}}, .Switches = {{TEXT("IsStageTinted"), true}}};
				case EFinish::LensGlass:
					// Coated optical glass over the fixture's dark optics: a polished coat on a dark interior, lit by
					// the fixture (`LensLight`).
					return {
						.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("ClearCoat"), 1.0f}, {TEXT("ClearCoatRoughness"), 0.02f}, {TEXT("DustAmount"), 0.15f}},
						.Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.021f)}},
						.Switches = {{TEXT("IsLens"), true}},
						.ShadingModel = MSM_ClearCoat,
					};
				case EFinish::WaveformScreen:
					return Display(TEXT("IsWaveform"));
				case EFinish::MeterBars:
					return Display(TEXT("IsMeter"));
				case EFinish::DeskSheet:
					return Display(TEXT("IsDeskSheet"), ScreenLuminance::DeskScreen);
				case EFinish::RedAnodised:
					// Red anodised aluminium: the dyed oxide colours the metal's reflection.
					return {.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("Metallic"), 1.0f}, {TEXT("SmudgeAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.2f}},
						.Vectors = {{TEXT("BaseColor"), FLinearColor(0.6f, 0.07f, 0.05f)}, {TEXT("ScratchColor"), FLinearColor(0.75f, 0.75f, 0.76f)}}};
				case EFinish::BrushedAluminium:
					return Aluminium(0.26f, 0.7f);
				case EFinish::DarkComposite:
					// Glass-filled black nylon: a dark grey, satin.
					return {.Scalars = {{TEXT("Roughness"), 0.4f}, {TEXT("DustAmount"), 0.4f}, {TEXT("SmudgeAmount"), 0.3f}, {TEXT("ScratchAmount"), 0.1f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.04f, 0.041f, 0.045f)}}};
				case EFinish::FineGrille:
					return Grille(0.0025f);
				case EFinish::Brass:
					// Polished brass (F0 0.91, 0.78, 0.42), tarnished a little by hands.
					return {.Scalars = {{TEXT("Roughness"), 0.2f}, {TEXT("Metallic"), 1.0f}, {TEXT("SmudgeAmount"), 0.6f}, {TEXT("ScratchAmount"), 0.15f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.91f, 0.78f, 0.42f)}}};
			}

			checkNoEntry();
			return {};
		}
	}

	TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written)
	{
		const FMaterialSettings Settings = {.Usages = {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes}};
		TValueOrError<UMaterial*, FString> Master = MaterialAssetWriter::WriteGraphMaterial(Context, StageAssets::FinishMaterialParent, Settings, [&Context](FMaterialGraph& Graph) {
			return BuildFinish(Context, Graph);
		});

		if (Master.HasError())
		{
			return MakeError(Master.StealError());
		}

		Written.Add(Master.GetValue());

		for (int32 Index = 0; Index < FinishCount; ++Index)
		{
			const EFinish Finish = static_cast<EFinish>(Index);
			TValueOrError<UMaterialInstanceConstant*, FString> Instance = MaterialAssetWriter::WriteMaterialInstance(Context, StageAssets::FinishMaterial(Finish), StageAssets::FinishMaterialParent, FinishSpec(Finish));

			if (Instance.HasError())
			{
				return MakeError(Instance.StealError());
			}

			Written.Add(Instance.GetValue());
		}

		return MakeValue();
	}
}
