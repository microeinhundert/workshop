#include "Svg/SvgReader.h"

#include "Svg/SvgLimits.h"
#include "Svg/SvgMarkup.h"
#include "Svg/SvgPath.h"
#include "Svg/SvgScanner.h"
#include "Svg/SvgSheet.h"
#include "Svg/SvgStyle.h"
#include "Svg/SvgText.h"

namespace Perihelion::SvgReader
{
	namespace
	{
		/**
		 * The most colours of one gradient, which every texel of it looks through.
		 */
		constexpr int32 MostStops = 16;

		/**
		 * The most gradients one stands on, itself among them, each of which is asked for what those before leave open.
		 */
		constexpr int32 MostChain = 16;

		/**
		 * What the rules of the style sheets may take over the whole drawing, in tests of an element against a rule:
		 * what bounds the time, however many elements the rules are for.
		 */
		constexpr int32 MostWork = 1024 * 1024;

		/**
		 * What a declaration takes that a rule gives to an element,
		 * in such tests, besides one for each character of its value.
		 */
		constexpr int32 DeclarationWork = 16;

		/**
		 * How far the shape of a width and a height may be from the viewBox's to count as the same.
		 */
		constexpr double SameShape = 0.005;

		/**
		 * How close to its rim the point a radial gradient runs out from
		 * may lie, in radii: on the rim the colours would have no width.
		 */
		constexpr double MostFocus = 0.99;

		/**
		 * What an element is.
		 */
		enum class EKind : uint8
		{
			/**
			 * The outermost `svg`.
			 */
			Root,

			/**
			 * A `g`.
			 */
			Group,

			/**
			 * A form that is painted.
			 */
			Shape,

			/**
			 * A `defs`, whose content is painted only where something names it.
			 */
			Defs,

			/**
			 * A gradient.
			 */
			Gradient,

			/**
			 * One of its colours.
			 */
			Stop,

			/**
			 * A style sheet.
			 */
			Sheet,

			/**
			 * What no viewer paints: it is read past with all that lies in it.
			 */
			Note
		};

		/**
		 * An element that is taken, with the attributes it has besides those every element has.
		 */
		struct FElement
		{
			/**
			 * Its name.
			 */
			const TCHAR* Name;

			/**
			 * What it is.
			 */
			EKind Kind;

			/**
			 * The attributes, with a space round each.
			 */
			const TCHAR* Attributes;
		};

		/**
		 * All of them.
		 */
		constexpr FElement Elements[] = {
			{TEXT("svg"), EKind::Root, TEXT(" viewBox width height x y version baseProfile preserveAspectRatio contentScriptType contentStyleType zoomAndPan transform ")},
			{TEXT("g"), EKind::Group, TEXT(" transform ")},
			{TEXT("path"), EKind::Shape, TEXT(" d pathLength transform ")},
			{TEXT("rect"), EKind::Shape, TEXT(" x y width height rx ry pathLength transform ")},
			{TEXT("circle"), EKind::Shape, TEXT(" cx cy r pathLength transform ")},
			{TEXT("ellipse"), EKind::Shape, TEXT(" cx cy rx ry pathLength transform ")},
			{TEXT("line"), EKind::Shape, TEXT(" x1 y1 x2 y2 pathLength transform ")},
			{TEXT("polyline"), EKind::Shape, TEXT(" points pathLength transform ")},
			{TEXT("polygon"), EKind::Shape, TEXT(" points pathLength transform ")},
			{TEXT("defs"), EKind::Defs, TEXT(" transform ")},
			{TEXT("linearGradient"), EKind::Gradient, TEXT(" x1 y1 x2 y2 gradientUnits gradientTransform spreadMethod href xlink:href ")},
			{TEXT("radialGradient"), EKind::Gradient, TEXT(" cx cy r fx fy fr gradientUnits gradientTransform spreadMethod href xlink:href ")},
			{TEXT("stop"), EKind::Stop, TEXT(" offset ")},
			{TEXT("style"), EKind::Sheet, TEXT(" type media title ")},
			{TEXT("title"), EKind::Note, TEXT(" ")},
			{TEXT("desc"), EKind::Note, TEXT(" ")},
			{TEXT("metadata"), EKind::Note, TEXT(" ")},
		};

		/**
		 * An element of SVG that is refused by its name.
		 */
		struct FRefusedElement
		{
			/**
			 * Its name.
			 */
			const TCHAR* Name;

			/**
			 * What is wrong with it, and what to do about it.
			 */
			const TCHAR* Reason;
		};

		/**
		 * All that need their own advice.
		 */
		constexpr FRefusedElement RefusedElements[] = {
			{TEXT("text"), TEXT("text is not taken, since the stage has no fonts; convert the lettering to outlines.")},
			{TEXT("tspan"), TEXT("text is not taken, since the stage has no fonts; convert the lettering to outlines.")},
			{TEXT("textPath"), TEXT("text is not taken, since the stage has no fonts; convert the lettering to outlines.")},
			{TEXT("use"), TEXT("use is not taken; put a copy of the shape in its place.")},
			{TEXT("symbol"), TEXT("symbol is not taken; put the shapes where they are seen.")},
			{TEXT("clipPath"), TEXT("clipPath is not taken; cut the shapes themselves, or remove a clip that cuts nothing.")},
			{TEXT("mask"), TEXT("mask is not taken; cut the shapes themselves, or use a layer with the blend Mask.")},
			{TEXT("filter"), TEXT("filter is not taken; use the layer's glow or one of its effects.")},
			{TEXT("pattern"), TEXT("pattern is not taken; draw the repeated shapes, or repeat the layer.")},
			{TEXT("marker"), TEXT("marker is not taken; draw the arrowheads as shapes.")},
			{TEXT("image"), TEXT("an embedded picture is not taken; trace it into paths.")},
			{TEXT("foreignObject"), TEXT("foreignObject is not taken; draw what it holds as shapes.")},
			{TEXT("script"), TEXT("a script is not taken; use a phaser on the layer.")},
			{TEXT("animate"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("animateMotion"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("animateTransform"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("animateColor"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("set"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("switch"), TEXT("switch is not taken; keep the one of its elements that is meant.")},
			{TEXT("a"), TEXT("a link is not taken; use g in its place.")},
			{TEXT("view"), TEXT("view is not taken; give the svg the viewBox that is meant.")},
		};

		/**
		 * What an element makes of those within it.
		 */
		struct FState
		{
			/**
			 * What it is.
			 */
			EKind Kind = EKind::Note;

			/**
			 * How it looks.
			 */
			FSvgStyle Style;

			/**
			 * What takes its space to the drawing's.
			 */
			FSvgMatrix Matrix;

			/**
			 * The innermost group round it that fades as one, -1 for none.
			 */
			int32 Group = -1;

			/**
			 * Whether it is painted where it stands.
			 */
			bool bIsPainted = false;

			/**
			 * Its place among the drawing's names, -1 where it has none.
			 */
			int32 Name = -1;

			/**
			 * What a gradient paints with.
			 */
			FSvgPaint Paint;
		};

		/**
		 * Whether a style sheet is for a screen, by its `media`.
		 */
		bool IsForScreens(const FString& Media)
		{
			FSvgScanner Scanner(Media);
			bool bIsFor = TrimmedOf(Media).IsEmpty();

			while (!Scanner.IsAtEnd())
			{
				const FString One = SmallOf(TrimmedOf(Scanner.Until(TEXT(','))));
				Scanner.Skip(TEXT(','));
				bIsFor = bIsFor || One.Equals(TEXT("all")) || One.Equals(TEXT("screen"));
			}

			return bIsFor;
		}

		/**
		 * Whether a `preserveAspectRatio` says what holds without one: the whole viewBox in the middle.
		 */
		bool IsUsualFit(const FString& Text)
		{
			const FString Small = SmallOf(TrimmedOf(Text));
			FSvgScanner Scanner(Small);
			const bool bIsInMiddle = Scanner.Word().Equals(TEXT("xmidymid"));
			Scanner.SkipSpace();

			return bIsInMiddle && (Scanner.IsAtEnd() || TrimmedOf(Scanner.Until(TEXT('\0'))).Equals(TEXT("meet")));
		}

		/**
		 * Whether a name belongs to another vocabulary than SVG's, which no viewer paints.
		 */
		bool IsForeign(const FString& Name)
		{
			for (int32 Index = 0; Index < Name.Len(); ++Index)
			{
				if (Name[Index] == TEXT(':'))
				{
					return true;
				}
			}

			return false;
		}

		/**
		 * Whether a list of attributes with a space round each holds one.
		 */
		bool Lists(const FStringView List, const FString& Name)
		{
			FSvgScanner Scanner(List);
			Scanner.SkipSpace();

			while (!Scanner.IsAtEnd())
			{
				if (Scanner.Until(TEXT(' ')).Equals(Name))
				{
					return true;
				}

				Scanner.SkipSpace();
			}

			return false;
		}

		/**
		 * Whether an attribute says something every element may say.
		 */
		bool IsCommon(const FString& Name)
		{
			const FStringView View(Name);
			const bool bIsNote = View.StartsWith(TEXT("data-")) || View.StartsWith(TEXT("aria-")) || View.StartsWith(TEXT("xmlns"));
			const bool bIsForeign = IsForeign(Name) && !Name.Equals(TEXT("xlink:href")) && !Name.Equals(TEXT("xml:base"));

			return bIsNote || bIsForeign || Lists(TEXT(" id class style role lang tabindex focusable "), Name);
		}

		/**
		 * What a gradient shows past its ends, by its `spreadMethod`. Unset where it is none.
		 */
		TOptional<ESvgSpread> SpreadOf(const FString& Text)
		{
			if (Text.Equals(TEXT("pad")))
			{
				return ESvgSpread::Pad;
			}

			if (Text.Equals(TEXT("reflect")))
			{
				return ESvgSpread::Reflect;
			}

			return Text.Equals(TEXT("repeat")) ? ESvgSpread::Repeat : TOptional<ESvgSpread>();
		}

		/**
		 * One of the functions of a `transform`, by its name and its numbers. Unset where they do not belong together.
		 */
		TOptional<FSvgMatrix> MatrixOf(const FStringView Name, const TConstArrayView<double> Numbers)
		{
			const int32 Count = Numbers.Num();

			if (Name.Equals(TEXT("matrix")) && Count == 6)
			{
				return FSvgMatrix{.Across = FVector2D(Numbers[0], Numbers[1]), .Along = FVector2D(Numbers[2], Numbers[3]), .Origin = FVector2D(Numbers[4], Numbers[5])};
			}

			if (Name.Equals(TEXT("translate")) && (Count == 1 || Count == 2))
			{
				return FSvgMatrix{.Origin = FVector2D(Numbers[0], Count == 2 ? Numbers[1] : 0.0)};
			}

			if (Name.Equals(TEXT("scale")) && (Count == 1 || Count == 2))
			{
				return FSvgMatrix{.Across = FVector2D(Numbers[0], 0.0), .Along = FVector2D(0.0, Numbers[Count - 1])};
			}

			if (Name.Equals(TEXT("rotate")) && (Count == 1 || Count == 3))
			{
				const double Angle = FMath::DegreesToRadians(FMath::Fmod(Numbers[0], 360.0));
				const FVector2D About = Count == 3 ? FVector2D(Numbers[1], Numbers[2]) : FVector2D(0.0, 0.0);
				FSvgMatrix Turned{.Across = FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)), .Along = FVector2D(-FMath::Sin(Angle), FMath::Cos(Angle))};
				Turned.Origin = About - Turned.Turned(About);

				return Turned;
			}

			if (Name.Equals(TEXT("skewX")) && Count == 1)
			{
				return FSvgMatrix{.Along = FVector2D(FMath::Tan(FMath::DegreesToRadians(FMath::Fmod(Numbers[0], 180.0))), 1.0)};
			}

			if (Name.Equals(TEXT("skewY")) && Count == 1)
			{
				return FSvgMatrix{.Across = FVector2D(1.0, FMath::Tan(FMath::DegreesToRadians(FMath::Fmod(Numbers[0], 180.0))))};
			}

			return {};
		}

		/**
		 * The matrix of a `transform`. Unset where it is none.
		 */
		TOptional<FSvgMatrix> TransformOf(const FStringView Text)
		{
			FSvgMatrix Matrix;
			FSvgScanner Scanner(Text);
			Scanner.SkipSpace();

			while (!Scanner.IsAtEnd())
			{
				const FStringView Name = Scanner.Word();
				double Numbers[6] = {};
				int32 Count = 0;
				Scanner.SkipSpace();

				if (!Scanner.Skip(TEXT('(')))
				{
					return {};
				}

				Scanner.SkipSpace();

				while (!Scanner.Skip(TEXT(')')))
				{
					const TOptional<double> Number = Count < 6 ? Scanner.Number() : TOptional<double>();

					if (!Number.IsSet())
					{
						return {};
					}

					Numbers[Count] = Number.GetValue();
					++Count;
					Scanner.SkipComma();
				}

				const TOptional<FSvgMatrix> Next = MatrixOf(Name, TConstArrayView<double>(Numbers, Count));

				if (!Next.IsSet())
				{
					return {};
				}

				Matrix = Matrix.After(Next.GetValue());
				Scanner.SkipComma();
			}

			return Matrix;
		}

		/**
		 * Whether a paint leaves anything to see.
		 */
		bool IsSeen(const FSvgPaint& Paint)
		{
			return Paint.Kind != ESvgPaint::None && Paint.Color.Opacity > 0.0;
		}

		/**
		 * Makes a picture of a drawing's elements.
		 */
		class FReader
		{
		public:
			/**
			 * A reader of some elements.
			 */
			explicit FReader(TArray<FSvgNode>&& ItsNodes) : Nodes(MoveTemp(ItsNodes))
			{
			}

			/**
			 * Reads all of them.
			 */
			TValueOrError<FSvgPicture, FSvgRefusal> Read()
			{
				// A gradient may stand after the shape it paints, so how
				// everything looks is known before any shape is read.
				if (!ReadKinds() || !ReadNames() || !ReadSheets() || !ReadFrame() || !ReadStyles() || !ReadGradients())
				{
					return MakeError(MoveTemp(Refusal));
				}

				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					if (States[Index].Kind != EKind::Note && !ReadNode(Index))
					{
						return MakeError(MoveTemp(Refusal));
					}
				}

				if (!ReadGroups())
				{
					return MakeError(MoveTemp(Refusal));
				}

				return MakeValue(MoveTemp(Picture));
			}

		private:
			/**
			 * Refuses the drawing at an element.
			 */
			bool Refuse(const FSvgNode& Node, FSvgReason Reason)
			{
				Refusal = Node.Refused(MoveTemp(Reason));

				return false;
			}

			/**
			 * Where an element stands in the text.
			 */
			static FSvgSource SourceOf(const FSvgNode& Node)
			{
				const FSvgRefusal Named = Node.Refused({});

				return {.Element = Named.Element, .Id = Named.Id, .Line = Named.Line};
			}

			/**
			 * Tells what every element is, and holds it to where it may stand and to its attributes.
			 */
			bool ReadKinds()
			{
				States.SetNum(Nodes.Num());

				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					FSvgNode& Node = Nodes[Index];

					// SVG's own vocabulary may be written with its usual prefix.
					if (FStringView(Node.Name).StartsWith(TEXT("svg:")))
					{
						Node.Name = Node.Name.RightChop(4);
					}

					if (Node.Parent >= 0 && (States[Node.Parent].Kind == EKind::Note || IsForeign(Node.Name)))
					{
						continue;
					}

					if (!ReadKind(Index))
					{
						return false;
					}
				}

				return true;
			}

			/**
			 * The same for one element that is not within what is read past.
			 */
			bool ReadKind(const int32 Index)
			{
				const FSvgNode& Node = Nodes[Index];

				for (const FRefusedElement& Own : RefusedElements)
				{
					if (Node.Name.Equals(Own.Name))
					{
						return Refuse(Node, Own.Reason);
					}
				}

				const FElement* Element = nullptr;

				for (const FElement& Own : Elements)
				{
					Element = Node.Name.Equals(Own.Name) ? &Own : Element;
				}

				if ((Index == 0) != (Element != nullptr && Element->Kind == EKind::Root))
				{
					return Refuse(Node, Index == 0 ? TEXT("the text is not an SVG; its outermost element is <svg>.") : TEXT("a drawing within the drawing is not taken; put its shapes into a g with a transform."));
				}

				if (!Element)
				{
					return Refuse(Node, TEXT("this element is not known here; keep to shapes, groups and gradients."));
				}

				const EKind Around = Index == 0 ? EKind::Root : States[Node.Parent].Kind;
				const bool bIsPart = Element->Kind == EKind::Stop;

				if (Element->Kind != EKind::Note && (bIsPart ? Around != EKind::Gradient : Around != EKind::Root && Around != EKind::Group && Around != EKind::Defs))
				{
					return Refuse(Node, bIsPart ? TEXT("a stop stands outside a gradient.") : TEXT("this element may not stand within the one round it."));
				}

				States[Index].Kind = Element->Kind;

				return Element->Kind == EKind::Note || HoldAttributes(Node, *Element);
			}

			/**
			 * Holds an element to the attributes it may have.
			 */
			bool HoldAttributes(const FSvgNode& Node, const FElement& Element)
			{
				for (const FSvgAttribute& Attribute : Node.Attributes)
				{
					const FString& Name = Attribute.Name;

					if (Lists(Element.Attributes, Name) || SvgStyle::IsProperty(Name) || IsCommon(Name))
					{
						continue;
					}

					if (Name.Equals(TEXT("href")) || Name.Equals(TEXT("xlink:href")) || Name.Equals(TEXT("xml:base")))
					{
						return Refuse(Node, TEXT("a reference out of the drawing is not taken; put what it names into the drawing."));
					}

					if (FStringView(Name).StartsWith(TEXT("on")))
					{
						return Refuse(Node, TEXT("a script is not taken; use a phaser on the layer."));
					}

					return Refuse(Node, FSvgReason(TEXT("it has the attribute ")) + Name + TEXT(", which is not known here; remove it."));
				}

				return true;
			}

			/**
			 * Holds the elements to a name each.
			 */
			bool ReadNames()
			{
				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					const FString* const Id = States[Index].Kind == EKind::Note ? nullptr : Nodes[Index].Id();

					for (int32 Other = 0; Id && Other < Index; ++Other)
					{
						const FString* const Theirs = States[Other].Kind == EKind::Note ? nullptr : Nodes[Other].Id();

						if (Theirs && Theirs->Equals(*Id))
						{
							return Refuse(Nodes[Index], TEXT("another element has the same id; give each its own."));
						}
					}
				}

				return true;
			}

			/**
			 * Reads the style sheets, wherever they stand.
			 */
			bool ReadSheets()
			{
				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					if (States[Index].Kind != EKind::Sheet)
					{
						continue;
					}

					const FSvgNode& Node = Nodes[Index];
					const FString* const Media = Node.Find(TEXT("media"));
					const FString* const Type = Node.Find(TEXT("type"));

					if (Media && !IsForScreens(*Media))
					{
						return Refuse(Node, FSvgReason(TEXT("it is for the media \"")) + *Media + TEXT("\", not for the screen the panels are; take it out, or give it the media screen."));
					}

					if (Type && !TrimmedOf(*Type).IsEmpty() && !SmallOf(TrimmedOf(*Type)).Equals(TEXT("text/css")))
					{
						return Refuse(Node, FSvgReason(TEXT("its type is \"")) + *Type + TEXT("\"; write it in CSS, whose type is text/css."));
					}

					TOptional<FSvgReason> Wrong = SvgSheet::Add(Sheets, Node.Text);

					if (Wrong.IsSet())
					{
						return Refuse(Node, MoveTemp(Wrong.GetValue()));
					}
				}

				// Of two rules for an element the one that picks it more closely counts, and of two alike the later.
				Sheets.Rules.StableSort([](const FSvgRule& First, const FSvgRule& Second) {
					return First.Rank < Second.Rank;
				});

				return true;
			}

			/**
			 * Reads what of its space the drawing shows.
			 */
			bool ReadFrame()
			{
				const FSvgNode& Root = Nodes[0];
				const FString* const Box = Root.Find(TEXT("viewBox"));
				const FString* const Width = Root.Find(TEXT("width"));
				const FString* const Height = Root.Find(TEXT("height"));
				// A share in a hundred is of a page there is none of.
				const FVector2D Outer(Width ? LengthOf(*Width, 0.0).Get(0.0) : 0.0, Height ? LengthOf(*Height, 0.0).Get(0.0) : 0.0);
				double Numbers[4] = {};

				if (Box)
				{
					FSvgScanner Scanner(*Box);
					Scanner.SkipSpace();

					for (double& Number : Numbers)
					{
						const TOptional<double> Read = Scanner.Number();
						Scanner.SkipComma();

						if (!Read.IsSet())
						{
							return Refuse(Root, TEXT("its viewBox is not four numbers."));
						}

						Number = Read.GetValue();
					}

					if (!Scanner.IsAtEnd())
					{
						return Refuse(Root, TEXT("its viewBox is not four numbers."));
					}
				}
				else
				{
					Numbers[2] = Outer.X;
					Numbers[3] = Outer.Y;
				}

				Size = FVector2D(Numbers[2], Numbers[3]);

				if (!(Size.X > 1e-6) || !(Size.Y > 1e-6))
				{
					return Refuse(Root, TEXT("it says neither by a viewBox nor by a width and a height how large the drawing is."));
				}

				if (Size.X > SvgLimits::Aspect * Size.Y || Size.Y > SvgLimits::Aspect * Size.X)
				{
					return Refuse(Root, TEXT("its viewBox is more than 32 times as long one way as the other; cut it to the drawing."));
				}

				const FString* const Fit = Root.Find(TEXT("preserveAspectRatio"));
				const bool bIsOfItsShape = Outer.X <= 0.0 || Outer.Y <= 0.0 || FMath::Abs(Outer.X * Size.Y - Outer.Y * Size.X) <= SameShape * Outer.X * Size.Y;

				if (Fit && !bIsOfItsShape && !IsUsualFit(*Fit))
				{
					return Refuse(Root, TEXT("its preserveAspectRatio stretches or cuts the drawing to its width and height; remove the three and give the layer the size it should have."));
				}

				const double Scale = 2.0 / Size.Y;
				Frame = {.Across = FVector2D(Scale, 0.0), .Along = FVector2D(0.0, -Scale)};
				Frame.Origin = FVector2D(-Scale * (Numbers[0] + 0.5 * Size.X), Scale * (Numbers[1] + 0.5 * Size.Y));
				Picture.HalfWidth = Size.X / Size.Y;
				Picture.Source = SourceOf(Root);

				return true;
			}

			/**
			 * Works out how every element looks that is not read past, those round it before it.
			 */
			bool ReadStyles()
			{
				const FSvgStyle Fresh;

				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					if (States[Index].Kind != EKind::Note && !ReadStyle(Nodes[Index], States[Index].Style, Index == 0 ? Fresh : States[Nodes[Index].Parent].Style))
					{
						return false;
					}
				}

				return true;
			}

			/**
			 * Works out what every gradient paints with.
			 */
			bool ReadGradients()
			{
				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					if (States[Index].Kind == EKind::Gradient && !ReadGradient(Index, States[Index].Paint))
					{
						return false;
					}
				}

				return true;
			}

			/**
			 * Reads an element that is not read past, those round it before it.
			 */
			bool ReadNode(const int32 Index)
			{
				const FSvgNode& Node = Nodes[Index];
				FState& State = States[Index];
				const FState Outside{.Matrix = Frame, .bIsPainted = true};
				const FState& Around = Index == 0 ? Outside : States[Node.Parent];
				State.Matrix = Around.Matrix;
				State.Group = Around.Group;
				State.bIsPainted = Around.bIsPainted && !State.Style.bIsGone && State.Kind != EKind::Defs;
				const FString* const Transform = Node.Find(TEXT("transform"));

				if (Transform && Index == 0)
				{
					// CSS turns the outermost element about the middle of its box, not about the origin of its shapes.
					return Refuse(Node, TEXT("transform is not taken on the outermost svg; put the shapes into a g and give it the transform."));
				}

				if (Transform)
				{
					const TOptional<FSvgMatrix> Matrix = TransformOf(*Transform);

					if (!Matrix.IsSet())
					{
						return Refuse(Node, TEXT("its transform is not one; it takes matrix, translate, scale, rotate, skewX and skewY."));
					}

					State.Matrix = Around.Matrix.After(Matrix.GetValue());
				}

				const bool bIsSeen = State.bIsPainted && (State.Kind == EKind::Root || State.Kind == EKind::Group || State.Kind == EKind::Shape);
				const FString* const Id = Node.Id();

				if (Id && bIsSeen)
				{
					State.Name = Picture.Names.Num();
					Picture.Names.Add({.Id = *Id, .First = Picture.Shapes.Num()});
				}

				if (bIsSeen && State.Style.Opacity < 1.0)
				{
					Picture.Groups.Add({.Opacity = State.Style.Opacity, .Parent = Around.Group});
					GroupNodes.Add(Index);
					State.Group = Picture.Groups.Num() - 1;
				}

				return State.Kind != EKind::Shape || ReadShape(Index);
			}

			/**
			 * Works out how an element looks.
			 */
			bool ReadStyle(const FSvgNode& Node, FSvgStyle& Style, const FSvgStyle& Around)
			{
				const double Diagonal = Size.Size() / UE_DOUBLE_SQRT_2;
				Style = Around.Inherited();
				TArray<FSvgDeclaration> Declarations;

				for (const FSvgAttribute& Attribute : Node.Attributes)
				{
					if (SvgStyle::IsProperty(Attribute.Name))
					{
						Declarations.Add({.Property = Attribute.Name, .Value = FString(TrimmedOf(Attribute.Value))});
					}
				}

				const TArray<FStringView> Classes = SvgSheet::ClassesOf(Node);
				Work -= Sheets.Rules.Num() * (1 + Classes.Num());

				for (const FSvgRule& Rule : Sheets.Rules)
				{
					if (Work < 0)
					{
						return Refuse(Node, TEXT("the drawing's styles take too long to work out; give each element fewer rules and classes."));
					}

					if (SvgSheet::IsFor(Rule, Node, Classes))
					{
						const TArray<FSvgDeclaration>& Block = Sheets.Blocks[Rule.Block];
						Declarations.Append(Block);

						for (const FSvgDeclaration& Declaration : Block)
						{
							Work -= DeclarationWork + Declaration.Value.Len();
						}
					}
				}

				const FString* const Own = Node.Find(TEXT("style"));

				if (Own)
				{
					TValueOrError<TArray<FSvgDeclaration>, FSvgReason> Read = SvgSheet::DeclarationsOf(*Own);

					if (Read.HasError())
					{
						return Refuse(Node, Read.StealError());
					}

					Declarations.Append(Read.StealValue());
				}

				for (const FSvgDeclaration& Declaration : Declarations)
				{
					TOptional<FSvgReason> Wrong = Style.Take(Declaration, Around, Diagonal);

					if (Wrong.IsSet())
					{
						return Refuse(Node, MoveTemp(Wrong.GetValue()));
					}
				}

				return true;
			}

			/**
			 * Reads a length of an element: what it is where the element does not say, and what a share in a hundred is
			 * of. Refuses one that is none, and one below 0 where that has no meaning.
			 */
			bool ReadLength(const FSvgNode& Node, const TCHAR* const Name, const double Whole, double& Into, const bool bMayBeNegative)
			{
				const FString* const Text = Node.Find(Name);

				if (!Text)
				{
					return true;
				}

				const TOptional<double> Length = LengthOf(*Text, Whole);

				if (!Length.IsSet() || (!bMayBeNegative && Length.GetValue() < 0.0))
				{
					return Refuse(Node, FSvgReason(TEXT("its ")) + Name + TEXT(" is no length it can have."));
				}

				Into = Length.GetValue();

				return true;
			}

			/**
			 * Reads a point of an element by its two attributes.
			 */
			bool ReadPoint(const FSvgNode& Node, const TCHAR* const Across, const TCHAR* const Down, FVector2D& Into)
			{
				return ReadLength(Node, Across, Size.X, Into.X, true) && ReadLength(Node, Down, Size.Y, Into.Y, true);
			}

			/**
			 * Reads two lengths of an element that are not below 0.
			 */
			bool ReadSize(const FSvgNode& Node, const TCHAR* const Across, const TCHAR* const Down, FVector2D& Into)
			{
				return ReadLength(Node, Across, Size.X, Into.X, false) && ReadLength(Node, Down, Size.Y, Into.Y, false);
			}

			/**
			 * Reads the form of a shape as paths, none for one without a size.
			 */
			bool ReadForm(const FSvgNode& Node, TArray<FSvgContour>& Contours)
			{
				if (Node.Name.Equals(TEXT("path")))
				{
					const FString* const Text = Node.Find(TEXT("d"));
					TOptional<TArray<FSvgContour>> Read = Text && !Text->Equals(TEXT("none")) ? SvgPath::ContoursOf(*Text) : TArray<FSvgContour>();

					if (!Read.IsSet())
					{
						return Refuse(Node, TEXT("its d is not a path from start to end; save the drawing again."));
					}

					Contours = MoveTemp(Read.GetValue());

					return true;
				}

				if (Node.Name.Equals(TEXT("polyline")) || Node.Name.Equals(TEXT("polygon")))
				{
					const FString* const Text = Node.Find(TEXT("points"));
					TOptional<TArray<FSvgContour>> Read = Text ? SvgPath::PointsOf(*Text, Node.Name.Equals(TEXT("polygon"))) : TArray<FSvgContour>();

					if (!Read.IsSet())
					{
						return Refuse(Node, TEXT("its points are not pairs of numbers."));
					}

					Contours = MoveTemp(Read.GetValue());

					return true;
				}

				if (Node.Name.Equals(TEXT("line")))
				{
					FVector2D From(0.0, 0.0);
					FVector2D To(0.0, 0.0);

					if (!ReadPoint(Node, TEXT("x1"), TEXT("y1"), From) || !ReadPoint(Node, TEXT("x2"), TEXT("y2"), To))
					{
						return false;
					}

					Contours.Add(SvgPath::LineOf(From, To));

					return true;
				}

				return Node.Name.Equals(TEXT("rect")) ? ReadRect(Node, Contours) : ReadEllipse(Node, Contours);
			}

			/**
			 * Reads a rectangle.
			 */
			bool ReadRect(const FSvgNode& Node, TArray<FSvgContour>& Contours)
			{
				FVector2D Corner(0.0, 0.0);
				FVector2D Sides(0.0, 0.0);
				FVector2D Radii(0.0, 0.0);

				if (!ReadPoint(Node, TEXT("x"), TEXT("y"), Corner) || !ReadSize(Node, TEXT("width"), TEXT("height"), Sides) || !ReadRadii(Node, Radii))
				{
					return false;
				}

				if (Sides.X > 0.0 && Sides.Y > 0.0)
				{
					Contours.Add(SvgPath::RectOf(Corner, Sides, FVector2D(FMath::Min(Radii.X, 0.5 * Sides.X), FMath::Min(Radii.Y, 0.5 * Sides.Y))));
				}

				return true;
			}

			/**
			 * Reads the radii of an element, each of which answers for the other where only one is given.
			 */
			bool ReadRadii(const FSvgNode& Node, FVector2D& Radii)
			{
				const FString* const Across = Node.Find(TEXT("rx"));
				const FString* const Down = Node.Find(TEXT("ry"));
				const bool bHasAcross = Across != nullptr && !Across->Equals(TEXT("auto"));
				const bool bHasDown = Down != nullptr && !Down->Equals(TEXT("auto"));

				if ((bHasAcross && !ReadLength(Node, TEXT("rx"), Size.X, Radii.X, false)) || (bHasDown && !ReadLength(Node, TEXT("ry"), Size.Y, Radii.Y, false)))
				{
					return false;
				}

				Radii.X = bHasAcross ? Radii.X : Radii.Y;
				Radii.Y = bHasDown ? Radii.Y : Radii.X;

				return true;
			}

			/**
			 * Reads a circle or an ellipse.
			 */
			bool ReadEllipse(const FSvgNode& Node, TArray<FSvgContour>& Contours)
			{
				FVector2D Middle(0.0, 0.0);
				FVector2D Radii(0.0, 0.0);
				const bool bIsCircle = Node.Name.Equals(TEXT("circle"));

				if (!ReadPoint(Node, TEXT("cx"), TEXT("cy"), Middle) || (bIsCircle ? !ReadLength(Node, TEXT("r"), Size.Size() / UE_DOUBLE_SQRT_2, Radii.X, false) : !ReadRadii(Node, Radii)))
				{
					return false;
				}

				Radii.Y = bIsCircle ? Radii.X : Radii.Y;

				if (Radii.X > 0.0 && Radii.Y > 0.0)
				{
					Contours.Add(SvgPath::EllipseOf(Middle, Radii));
				}

				return true;
			}

			/**
			 * Reads a shape and adds it to the picture where it is seen.
			 */
			bool ReadShape(const int32 Index)
			{
				const FSvgNode& Node = Nodes[Index];
				const FState& State = States[Index];
				const FSvgStyle& Style = State.Style;
				FSvgShape Shape{.Matrix = State.Matrix, .bIsEvenOdd = Style.bIsEvenOdd, .Pen = Style.Pen, .Group = State.Group};
				Shape.Source = SourceOf(Node);
				double PathLength = -1.0;

				if (!ReadForm(Node, Shape.Contours) || !ReadLength(Node, TEXT("pathLength"), 0.0, PathLength, false))
				{
					return false;
				}

				Shape.Pen.PathLength = PathLength < 0.0 ? TOptional<double>() : PathLength;

				if (!ReadPaint(Node, Style, Style.Fill, Style.FillOpacity, Shape.Fill) || !ReadPaint(Node, Style, Style.Stroke, Style.StrokeOpacity, Shape.Stroke))
				{
					return false;
				}

				if (Shape.Pen.Width <= 0.0)
				{
					Shape.Stroke = FSvgPaint();
				}

				if (!State.bIsPainted || Style.bIsHidden || Shape.Contours.IsEmpty() || (!IsSeen(Shape.Fill) && !IsSeen(Shape.Stroke)))
				{
					return true;
				}

				if (Picture.Shapes.Num() >= SvgLimits::Shapes)
				{
					return Refuse(Node, TEXT("the drawing has more than 256 painted shapes; merge those of one colour into one path."));
				}

				Picture.Shapes.Add(MoveTemp(Shape));

				for (int32 Round = Index; Round >= 0; Round = Nodes[Round].Parent)
				{
					if (States[Round].Name >= 0)
					{
						++Picture.Names[States[Round].Name].Count;
					}
				}

				return true;
			}

			/**
			 * Looks up what a shape is painted with.
			 */
			bool ReadPaint(const FSvgNode& Node, const FSvgStyle& Style, const FSvgPaintText& Text, const double Opacity, FSvgPaint& Into)
			{
				if (!Text.Gradient.IsEmpty())
				{
					const int32 Gradient = GradientNamed(Text.Gradient);

					if (Gradient >= 0)
					{
						Into = States[Gradient].Paint;
						Into.Color.Opacity = Opacity;

						return true;
					}

					if (!Text.bHasFallback)
					{
						return Refuse(Node, FSvgReason(TEXT("it is painted with #")) + Text.Gradient + TEXT(", which is no gradient of the drawing."));
					}
				}

				if (Text.bIsCurrent || Text.Color.IsSet())
				{
					Into.Kind = ESvgPaint::Flat;
					Into.Color = Text.bIsCurrent ? Style.Color : Text.Color.GetValue();
					Into.Color.Opacity *= Opacity;
				}

				return true;
			}

			/**
			 * The gradient with an `id`, -1 where there is none.
			 */
			int32 GradientNamed(const FStringView Name) const
			{
				for (int32 Index = 0; Index < Nodes.Num(); ++Index)
				{
					const FString* const Id = States[Index].Kind == EKind::Gradient ? Nodes[Index].Id() : nullptr;

					if (Id && Name.Equals(*Id))
					{
						return Index;
					}
				}

				return -1;
			}

			/**
			 * The gradients one stands on, itself first: each may leave what it does not say to the one it names. Empty
			 * where one of them names itself or something that is no gradient, and where they are too many.
			 */
			TArray<int32> ChainOf(const int32 First)
			{
				TArray<int32> Chain;
				int32 Next = First;

				while (Next >= 0)
				{
					Chain.Add(Next);
					const FSvgNode& Node = Nodes[Next];
					const FString* const Plain = Node.Find(TEXT("href"));
					const FString* const Named = Plain ? Plain : Node.Find(TEXT("xlink:href"));
					Next = -1;

					if (!Named)
					{
						continue;
					}

					const FStringView Reference(*Named);
					Next = Reference.StartsWith(TEXT("#")) ? GradientNamed(Reference.Mid(1)) : -1;

					if (Next < 0 || Chain.Contains(Next))
					{
						Refuse(Node, Next < 0 ? TEXT("its href names no gradient of the drawing.") : TEXT("its href leads back to itself."));

						return {};
					}

					if (Chain.Num() >= MostChain)
					{
						Refuse(Node, TEXT("more than 16 gradients stand on each other by their href; write the colours into the one that is used."));

						return {};
					}
				}

				return Chain;
			}

			/**
			 * The first of a chain of gradients that says something, null where none does.
			 */
			const FSvgNode* SaysOf(const TConstArrayView<int32> Chain, const TCHAR* const Attribute) const
			{
				for (const int32 Index : Chain)
				{
					if (Nodes[Index].Find(Attribute))
					{
						return &Nodes[Index];
					}
				}

				return nullptr;
			}

			/**
			 * Reads a length of a gradient, in its box or in the shape's space.
			 */
			bool ReadGradientLength(const TConstArrayView<int32> Chain, const TCHAR* const Name, const bool bIsBoxed, const double Whole, double& Into)
			{
				const FSvgNode* const Node = SaysOf(Chain, Name);

				return Node == nullptr || ReadLength(*Node, Name, bIsBoxed ? 1.0 : Whole, Into, true);
			}

			/**
			 * Reads what a gradient paints with.
			 */
			bool ReadGradient(const int32 Index, FSvgPaint& Paint)
			{
				const TArray<int32> Chain = ChainOf(Index);

				if (Chain.IsEmpty())
				{
					return false;
				}

				const FSvgNode& Node = Nodes[Index];
				const FSvgNode* const Units = SaysOf(Chain, TEXT("gradientUnits"));
				const FSvgNode* const Spread = SaysOf(Chain, TEXT("spreadMethod"));
				const FSvgNode* const Transform = SaysOf(Chain, TEXT("gradientTransform"));
				const FString Unit = Units ? *Units->Find(TEXT("gradientUnits")) : FString(TEXT("objectBoundingBox"));
				const TOptional<ESvgSpread> Method = Spread ? SpreadOf(*Spread->Find(TEXT("spreadMethod"))) : ESvgSpread::Pad;
				const TOptional<FSvgMatrix> Matrix = Transform ? TransformOf(*Transform->Find(TEXT("gradientTransform"))) : FSvgMatrix();

				if (!Matrix.IsSet() || !Method.IsSet() || (!Unit.Equals(TEXT("objectBoundingBox")) && !Unit.Equals(TEXT("userSpaceOnUse"))))
				{
					return Refuse(Node, TEXT("its gradientUnits, spreadMethod or gradientTransform is none SVG knows."));
				}

				Paint.Kind = Node.Name.Equals(TEXT("linearGradient")) ? ESvgPaint::Linear : ESvgPaint::Radial;
				Paint.bIsBoxed = Unit.Equals(TEXT("objectBoundingBox"));
				Paint.Spread = Method.GetValue();

				if (!(Paint.Kind == ESvgPaint::Linear ? ReadLinear(Chain, Paint) : ReadRadial(Chain, Paint)) || !ReadStops(Chain, Paint))
				{
					return false;
				}

				Paint.Gradient = Matrix.GetValue().After(Paint.Gradient);

				return true;
			}

			/**
			 * Reads where a linear gradient runs.
			 */
			bool ReadLinear(const TConstArrayView<int32> Chain, FSvgPaint& Paint)
			{
				FVector2D From(0.0, 0.0);
				FVector2D To(Paint.bIsBoxed ? 1.0 : Size.X, 0.0);

				if (!ReadGradientLength(Chain, TEXT("x1"), Paint.bIsBoxed, Size.X, From.X) || !ReadGradientLength(Chain, TEXT("y1"), Paint.bIsBoxed, Size.Y, From.Y) || !ReadGradientLength(Chain, TEXT("x2"), Paint.bIsBoxed, Size.X, To.X) ||
					!ReadGradientLength(Chain, TEXT("y2"), Paint.bIsBoxed, Size.Y, To.Y))
				{
					return false;
				}

				const FVector2D Way = To - From;
				Paint.Gradient = {.Across = Way, .Along = FVector2D(-Way.Y, Way.X), .Origin = From};

				return true;
			}

			/**
			 * Reads where a radial gradient runs.
			 */
			bool ReadRadial(const TConstArrayView<int32> Chain, FSvgPaint& Paint)
			{
				const FVector2D Whole = Paint.bIsBoxed ? FVector2D(1.0, 1.0) : Size;
				const double Diagonal = Whole.Size() / UE_DOUBLE_SQRT_2;
				FVector2D Middle = 0.5 * Whole;
				double Radius = 0.5 * Diagonal;
				double Inner = 0.0;

				if (!ReadGradientLength(Chain, TEXT("cx"), Paint.bIsBoxed, Size.X, Middle.X) || !ReadGradientLength(Chain, TEXT("cy"), Paint.bIsBoxed, Size.Y, Middle.Y) || !ReadGradientLength(Chain, TEXT("r"), Paint.bIsBoxed, Diagonal, Radius) ||
					!ReadGradientLength(Chain, TEXT("fr"), Paint.bIsBoxed, Diagonal, Inner))
				{
					return false;
				}

				FVector2D Focus = Middle;

				if (!ReadGradientLength(Chain, TEXT("fx"), Paint.bIsBoxed, Size.X, Focus.X) || !ReadGradientLength(Chain, TEXT("fy"), Paint.bIsBoxed, Size.Y, Focus.Y))
				{
					return false;
				}

				if (Radius < 0.0 || Inner != 0.0)
				{
					return Refuse(Nodes[Chain[0]], TEXT("a radial gradient's r is not below 0 here and its fr is 0."));
				}

				Paint.Gradient = {.Across = FVector2D(Radius, 0.0), .Along = FVector2D(0.0, Radius), .Origin = Middle};

				if (Radius > 0.0)
				{
					Paint.Focus = 1.0 / Radius * (Focus - Middle);
					Paint.Focus = FMath::Min(1.0, MostFocus / FMath::Max(Paint.Focus.Size(), MostFocus)) * Paint.Focus;
				}

				return true;
			}

			/**
			 * Reads the colours of a chain of gradients: those of the first that has any.
			 */
			bool ReadStops(const TConstArrayView<int32> Chain, FSvgPaint& Paint)
			{
				for (const int32 Gradient : Chain)
				{
					for (int32 Index = Gradient + 1; Index < Nodes.Num() && Nodes[Index].Parent >= Gradient; ++Index)
					{
						const bool bIsItsStop = States[Index].Kind == EKind::Stop && Nodes[Index].Parent == Gradient;

						if (bIsItsStop && !ReadStop(Nodes[Index], States[Index].Style, Paint))
						{
							return false;
						}
					}

					if (!Paint.Stops.IsEmpty())
					{
						return true;
					}
				}

				return true;
			}

			/**
			 * Reads a stop and adds it to a gradient.
			 */
			bool ReadStop(const FSvgNode& Node, const FSvgStyle& Style, FSvgPaint& Paint)
			{
				const FString* const Text = Node.Find(TEXT("offset"));
				const TOptional<double> Offset = Text ? ShareOf(*Text) : TOptional<double>(0.0);

				if (!Offset.IsSet() || Paint.Stops.Num() >= MostStops)
				{
					return Refuse(Node, Offset.IsSet() ? TEXT("its gradient has more than 16 stops; take out those that change little.") : TEXT("its offset is no number from 0 to 1."));
				}

				FSvgColor Color = Style.StopColor.bIsCurrent ? Style.Color : Style.StopColor.Color.Get(FSvgColor());
				Color.Opacity *= Style.StopOpacity;
				// A stop never lies before the one it follows.
				const double Least = Paint.Stops.IsEmpty() ? 0.0 : Paint.Stops.Last().Offset;
				Paint.Stops.Add({.Offset = FMath::Clamp(Offset.GetValue(), Least, 1.0), .Color = Color});

				return true;
			}

			/**
			 * Counts the surfaces and lines of each group, and gives the opacity of one with a single one to that.
			 */
			TArray<int32> LightenGroups()
			{
				TArray<int32> Painted;
				Painted.Init(0, Picture.Groups.Num());

				for (const FSvgShape& Shape : Picture.Shapes)
				{
					if (Shape.Group >= 0)
					{
						Painted[Shape.Group] += (IsSeen(Shape.Fill) ? 1 : 0) + (IsSeen(Shape.Stroke) ? 1 : 0);
					}
				}

				// A group comes after the one round it, so from the last on each is counted whole before its own.
				for (int32 Index = Picture.Groups.Num() - 1; Index >= 0; --Index)
				{
					const FSvgGroup& Group = Picture.Groups[Index];

					if (Group.Parent >= 0)
					{
						Painted[Group.Parent] += Painted[Index];
					}

					if (Painted[Index] != 1)
					{
						continue;
					}

					for (FSvgShape& Shape : Picture.Shapes)
					{
						if (Shape.Group == Index)
						{
							Shape.Fill.Color.Opacity *= Group.Opacity;
							Shape.Stroke.Color.Opacity *= Group.Opacity;
							Shape.Group = Group.Parent;
						}
					}
				}

				return Painted;
			}

			/**
			 * Keeps the groups that fade more than one surface or line as
			 * one, and holds them to how deep they may stand in each other.
			 */
			bool ReadGroups()
			{
				const TArray<int32> Painted = LightenGroups();
				TArray<FSvgGroup> Kept;
				TArray<int32> Places;

				for (int32 Index = 0; Index < Picture.Groups.Num(); ++Index)
				{
					Places.Add(-1);

					if (Painted[Index] < 2)
					{
						continue;
					}

					FSvgGroup Group = Picture.Groups[Index];
					Group.Parent = Group.Parent < 0 ? -1 : Places[Group.Parent];
					Group.Depth = Group.Parent < 0 ? 0 : Kept[Group.Parent].Depth + 1;

					if (Group.Depth >= ScreenText::StageDrawingGroupDepth)
					{
						return Refuse(Nodes[GroupNodes[Index]], TEXT("groups with an opacity stand in each other more than 4 deep; give the opacity to the shapes."));
					}

					Places[Index] = Kept.Num();
					Kept.Add(Group);
				}

				for (FSvgShape& Shape : Picture.Shapes)
				{
					Shape.Group = Shape.Group < 0 ? -1 : Places[Shape.Group];
				}

				Picture.Groups = MoveTemp(Kept);

				return true;
			}

			/**
			 * The elements.
			 */
			TArray<FSvgNode> Nodes;

			/**
			 * What each of them makes of those within it.
			 */
			TArray<FState> States;

			/**
			 * What the style sheets say, the rules that count for more after the others.
			 */
			FSvgSheets Sheets;

			/**
			 * What is left of the work their rules may take.
			 */
			int32 Work = MostWork;

			/**
			 * The element each group of the picture is.
			 */
			TArray<int32> GroupNodes;

			/**
			 * The view box's width and height.
			 */
			FVector2D Size = FVector2D(1.0, 1.0);

			/**
			 * What takes the view box to the drawing's space.
			 */
			FSvgMatrix Frame;

			/**
			 * What has been read.
			 */
			FSvgPicture Picture;

			/**
			 * Why the drawing is refused, once it is.
			 */
			FSvgRefusal Refusal;
		};
	}

	TValueOrError<FSvgPicture, FSvgRefusal> PictureOf(const FStringView Text)
	{
		TValueOrError<TArray<FSvgNode>, FSvgRefusal> Nodes = SvgMarkup::NodesOf(Text);

		return Nodes.HasError() ? MakeError(Nodes.StealError()) : FReader(Nodes.StealValue()).Read();
	}
}
