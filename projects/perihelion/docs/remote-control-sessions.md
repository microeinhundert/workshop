# Sessions with a running stage

What a running stage was sent and what it answered, as the tests of the docs' examples and of the client read it. What a change to the API has to keep is in [`remote-control.md`](remote-control.md).

Every call is a `PUT /remote/object/call` with the stage's `objectPath` and `"generateTransaction": false`, shown here by its function and parameters. The answers are pasted as the stage sent them, with their whitespace taken out.

## A session with the screens, the spreads and the phasers

Real requests and answers of a stage of version 10, but for two answers named below, sent from Node to a game started with `-game -RCWebControlEnable -PerihelionWarned -PerihelionView=Floor -PerihelionTime=2.8 -AgentMode` (Unreal 5.9.0, 27 December 2026), in one run: every example of the documentation, a `Release` between them, the words of more than one word, what is refused, and the drawings.

The answers to `GetApi` and to the stack of 25 pictures are given as version 11 words them, by its specs, and were not sent again: version 11 counts a posterised layer three times, so it refuses some stacks that version 10 took. The state's palette starts with the Show's own two colours, which change with the moment, before the presets a client stores.

An answer repeats its command with every field, so `…` stands for what was shown before: `"Command":…` for the form of a function, `"ScreenPresets":…` for the presets as they were stored. An answer longer than a line goes on in the lines below it:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":11,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":2.8666666701436041,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":6.1155555629730225,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetView {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
SetShow {"Command":{"Clock":{"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"R":1,"G":0.1,"B":0.05}}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"Preset":"","R":1,"G":0.10000000000000001,"B":0.050000000000000003}},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{},"Primary":{},"Secondary":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{},"SmokeColumns":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"SmokeBed":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},
  "Confetti":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"ConfettiPieces":{}},"bAreBafflesFlownIn":{}},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetColorPresets {"Command":{"Presets":[{"Name":"House red","Color":{"R":1,"G":0.1,"B":0.05}}]}}
→ 200 {"Command":{"Presets":[{"Name":"House red","Color":{"R":1,"G":0.10000000000000001,"B":0.050000000000000003}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreenPresets {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},
  "Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Rings","Generator":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[6],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{"Blend":"Screen"},
  "Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}]}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Index":{"Index":3},"Parameters":{"Pan":{"Values":[30]},"Tilt":{"Values":[45]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"Rails"},"Index":{"Index":3},"Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Parameters":{"Pan":{"Values":[30],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Tilt":{"Values":[45],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"MoveSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Dimmer":{"Values":[1],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Shutter":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"ShutterMode":{},
  "StrobeRate":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Cyan":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Magenta":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Yellow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Color":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Cto":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"ColorWheel":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Zoom":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"FocusDistance":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Iris":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"LightFrost":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"HeavyFrost":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RotatingGobo":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RotatingGoboAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RotatingGoboSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"StaticGobo":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"StaticGoboSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"AnimationWheel":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"AnimationWheelSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Prism":{},"PrismAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PrismSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Framing":[],"FramingRotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetTrusses {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10}}}],"Flown":[]}}
→ 200 {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Circle"},"Level":{"Values":[0.5]}}}]}}
→ 200 {"Command":{"Lasers":[{"Index":1,"Bank":{},"Gap":{},"Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Parameters":{"Pattern":{"Pattern":"Circle"},"Beams":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Pan":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Tilt":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Height":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Roll":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Color":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Level":{"Values":[0.5],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}}]}}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Mode":{"Mode":"Steady"},"Plates":{"Plates":0.3},"Color":{"Color":{"R":1,"G":0.1,"B":0}}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{},"Plates":{"Plates":0.29999999999999999},"Color":{"Color":{"Preset":"","R":1,"G":0.10000000000000001,"B":0}},"Segments":{},"Mode":{"Mode":"Steady"},"Rate":{},"FlashSeconds":{},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{},"Source":{},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"R":0.1,"G":0,"B":0.6},{"R":0,"G":1,"B":0.4}]}]}]}}
→ 200 {"Command":{"Uses":[{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"Preset":"","R":0.10000000000000001,"G":0,"B":0.59999999999999998},{"Preset":"","R":0,"G":1,"B":0.40000000000000002}],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},
  "RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Preset":"House rings","Surfaces":"Wall","Overrides":[{"Name":"Rings","Count":{"Values":[12]}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":4,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Programmer","ShowSource":"Programmer","FixturesSource":"Programmer","TrussesSource":"Programmer","LasersSource":"Programmer","StrobesSource":"Programmer","PixelLinesSource":"Programmer","ScreensSource":"Programmer","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.10000000149011612,"B":0.05000000074505806}},{"Name":"Accent","Color":{"R":0.0060488283634185791,"G":0.084376208484172821,"B":0.61049556732177734}},{"Name":"House red","Color":{"R":1,"G":0.10000000000000001,"B":0.050000000000000003}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains",
  "Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Rings","Generator":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[6],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{"Blend":"Screen"},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}}}]}],"ScreenDrawings":[],"Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"Preset":"","R":0.10000000000000001,"G":0,"B":0.59999999999999998},{"Preset":"","R":0,"G":1,"B":0.40000000000000002}],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},
  "Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},
  "RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1},{"Use":{"Surfaces":"Wall","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"House rings","Layers":[],"Overrides":[{"Name":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[12],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
RemoveScreenPresets {"Command":{"Names":["House rings"]}}
→ 200 {"Command":{"Names":["House rings"]}}
SetScreenPresets {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"Preset":"House red"}]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
RemoveColorPresets {"Command":{"Names":["House red"]}}
→ 200 {"Command":{"Names":["House red"]}}
Release {"Command":{"Channels":["Fixtures"]}}
→ 200 {"Command":{"Channels":["Fixtures"]}}
Release {"Command":{"Channels":["Fixtures"]}}
→ 200 {"Command":{"Channels":["Fixtures"]}}
NextAct {"Command":{}}
→ 200 {"Command":{}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Values":[5]},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Color":{"Values":[{"R":0,"G":1,"B":0}]},"Level":{"Values":[1]}}}]}}
→ 200 {"Command":…}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetView {"Command":{"View":"Crane"}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Tilt":{"Values":[15]},"Dimmer":{"Values":[1]},"Zoom":{"Values":[14]},"RotatingGobo":{"Values":[3]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"R":1,"G":0,"B":0},{"R":0,"G":0.2,"B":1}]}},"Selection":{"Groups":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Values":[1]},"Tilt":{"Values":[20,60],"Swing":{"Beats":8,"Steps":[{"Value":-10},{"Value":10}]}}},"Selection":{"Wings":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":0.4},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.1},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":0.40000000000000002},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.10000000000000001},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Phaser":{"Beats":4,"Phases":[0,360],"Steps":[{"Value":{"R":1,"G":0,"B":0},"Transition":0},{"Value":{"R":0,"G":0.2,"B":1},"Transition":0}]}}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Effects":{"Flames":{"StartSeconds":{"StartSeconds":61.25},"DurationSeconds":{"DurationSeconds":1.9}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetTrusses {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.2}}}]}}
→ 200 {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.20000000000000001}}}]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Clock":{"Tempo":{"Tempo":124},"Beat":{"Beat":32.5}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Wing"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Upper"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Gaps"},"Parameters":{"Level":{"Values":[0]}}},{"Index":0,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Level":{"Values":[1]},"Beams":{"Values":[5]},"Color":{"Values":[{"R":1,"G":0,"B":0}]}}},{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Level":{"Values":[1]},"Beams":{"Values":[5]},"Color":{"Values":[{"R":0,"G":1,"B":0}]}}}]}}
→ 200 {"Command":…}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"R":1,"G":0,"B":0},{"R":0,"G":0.2,"B":1}]}},"Selection":{"Order":"Lines"}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Pan":{"Values":[0]},"Tilt":{"Values":[15]},"Zoom":{"Values":[14]},"FocusDistance":{"Values":[17]},"Dimmer":{"Values":[1]},"Shutter":{"Values":[1]},"RotatingGobo":{"Values":[3]},"RotatingGoboAngle":{"Values":[30]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Values":[1]},"Pan":{"Values":[-60,0]},"Tilt":{"Values":[40]}},"Selection":{"Wings":2,"bIsPanMirrored":true}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Zoom":{"Values":[10]},"Color":{"Values":[{"R":1,"G":0,"B":0}]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Runner"},"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}},"SecondColor":{"SecondColor":{"R":0,"G":0,"B":0}},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.7}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{},"From":{},"To":{},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{"SecondColor":{"Preset":"","R":0,"G":0,"B":0}},"Source":{"Source":"Runner"},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.69999999999999996}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Phaser":{"Beats":8,"Phases":[0,360],"Steps":[{"Value":1},{"Value":0.1}]}}},"Selection":{"Wings":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{}}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05},"TailSeconds":{"TailSeconds":0.2}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{"TailSeconds":0.20000000000000001},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Id":{"Id":27},"Parameters":{"Dimmer":{"Values":[0.5]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"Seconds","access":"READ_ACCESS"}
→ 200 {"Seconds":9.4000000000000004}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Star","Generator":"Polygon","Scale":{"Values":[1],"Swing":{"Beats":8,"Steps":[{"Value":-0.3},{"Value":0.3}]}}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Clouds","Generator":"Smoke"}],"Crossing":{"Kind":"Cross","Beats":8,"Start":"Bar"}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Screens":{"Look":{"Look":"Rings"},"Motif":{"Motif":"Ripple"},"MotifLevel":{"MotifLevel":0.8},"BackdropLevel":{"BackdropLevel":0.3}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Flash","Generator":"Flash","Beats":{"Beats":8}}],"Surfaces":"Battens","Selection":{"Order":"Cells"},"Frame":"Panel","PhaseAcross":270}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Rings","Generator":"Rings","Effects":[{"Kind":"Glitch","Beats":{"Beats":2},"Angle":{"Values":[45]}}]}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Stars","Generator":"Starfield","Effects":[{"Kind":"Twirl","Amount":{"Values":[180]},"Size":{"Values":[3]}},{"Kind":"Split","Size":{"Values":[0.08]}}]}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Grid","Generator":"FloorGrid","Effects":[{"Kind":"ZoomPulse"},{"Kind":"HueShift"}]},{"Name":"Chase","Generator":"PanelChase"}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"ShutterMode":{"ShutterMode":"RandomStrobe"}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":9.4000000000000004,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":20.053333333333335,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Programmer","ShowSource":"Playback","FixturesSource":"Programmer","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Programmer","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":6,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":true,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":…,"ScreenDrawings":[],"Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,
  "bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Grid","Generator":"FloorGrid","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},
  "Effects":[{"Kind":"ZoomPulse","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}},{"Kind":"HueShift","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}}],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Chase","Generator":"PanelChase","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},
  "Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}],"bAreScreensHeldBack":true,"HeadsWithoutImage":0}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Clock":{"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"R":1,"G":0.1,"B":0.05}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Index":{"Index":3},"Parameters":{"Pan":{"Values":[30]},"Tilt":{"Values":[45]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Circle"},"Level":{"Values":[0.5]}}}]}}
→ 200 {"Command":…}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.04}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.040000000000000001},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{},"Source":{},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetTrusses {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10}}}],"Flown":[]}}
→ 200 {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":false}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":false},"bIsWarningGiven":{}}}
NextAct {"Command":{}}
→ 200 {"Command":{}}
SetView {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"Seconds","access":"READ_ACCESS"}
→ 200 {"Seconds":31.25}
SetFixtures {"Command":{"Fixtures":[{},{},{},{"Parameters":{"Pan":{"Values":[400]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[3].Parameters.Pan.Values[0] is 400, outside -270 to 270.","field":"Command.Fixtures[3].Parameters.Pan.Values[0]"}
SetFixtures {"Command":{"Fixtures":[{"Parameters":{"Dimmer":1}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Parameters.Dimmer is a number, not an object.","field":"Command.Fixtures[0].Parameters.Dimmer"}
SetFixtures {"Command":{"Fixtures":[{"Group":"Rails","Parameters":{"Dimmer":{"Values":[1]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Group is optional, so it is {} or {\"Group\": <value>}; a bare value is not read.","field":"Command.Fixtures[0].Group"}
SetFixtures {"Command":{"Fixtures":[{"Parameters":{"Dimmer":{"Dimmer":1}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Parameters.Dimmer.Dimmer is no field of PerihelionNumbers.","field":"Command.Fixtures[0].Parameters.Dimmer.Dimmer"}
SetView {"Command":{"View":"Balcony"}}
→ 403 {"errorMessage":"Command.View is no enumerator of EPerihelionView.","field":"Command.View"}
SetView {"Command":{"View":"Crane","Zoom":0.5}}
→ 403 {"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}
SetFixtures {"Command":{"Fixtures":[{},{"Group":{"Group":"Apron"},"Index":{"Index":55},"Parameters":{"Dimmer":{"Values":[1]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.","field":"Command.Fixtures[1].Index"}
K2_DestroyActor {}
→ 403 {"errorMessage":"K2_DestroyActor on /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not a function of the stage actor; only the stage actor's own functions are called."}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Stars","Generator":"Starfield","Effects":[{"Kind":"Split","Amount":{"Values":[0.5]}}]}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Effects[0].Amount is not read by the effect Split.","field":"Command.Uses[0].Layers[0].Effects[0].Amount"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Rings","Generator":"Rings","Effects":[{"Kind":"Echo","Count":{"Values":[8]}},{"Kind":"Glitch"}]},{"Name":"Plain","Generator":"Rings","Effects":[]}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers draws 25 pictures a texel with its overrides; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its light into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo.","field":"Command.Uses[0].Layers"}
SetScreens {"Command":{"Uses":[{"Preset":"Nobody stored this"}]}}
→ 403 {"errorMessage":"Command.Uses[0].Preset is Nobody stored this, and the desk holds no preset of that name.","field":"Command.Uses[0].Preset"}
SetScreens {"Command":{"Uses":[{"Surfaces":"Wall"}]}}
→ 403 {"errorMessage":"Command.Uses[0] shows nothing: it gives a Preset or Layers.","field":"Command.Uses[0]"}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"bHidden","access":"READ_ACCESS"}
→ 403 {"errorMessage":"bHidden of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
PUT /remote/batch {"Requests":[]}
→ 403 {"errorMessage":"/remote/batch is not served: the stage answers /remote/info, /remote/object/call and reads of /remote/object/property."}
GetState {}, Origin: https://example.com
→ 401 {"errorMessage":"Client origin https://example.com does not respect the allowed origin set in Remote Control Settings."}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

The forecasts depend on what the room did in the seconds before. These requests followed one another within moments, and many of them changed the room's light, so a wash that came right after the strobes was told `SomeHeldBack`. A `SetFlashes` had softened the flashes before the strobes were asked for three a second, so there were none to hold back. On a stage that softens nothing the limit holds some back, as version 8 answered the same request a day before (26 December 2026):

```json
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
```

Then a subscriber received the first push, whose `Extent` is `Whole`, and after it only what changed. The limit still counted the light of the requests before, so `FlashesHeldBack` rose as the show played on. A push came every tenth of a second:

```json
→ {"MessageName":"stage.subscribe","Parameters":{}}
← {"Type":"StageStateChanged","Extent":"Whole","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":10,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.049706578254699707,"B":0.009721219539642334}},{"Name":"Accent","Color":{"R":0.45641103386878967,"G":0.0012141093611717224,"B":0.048171818256378174}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.40000000000000002],
  "bIsStepped":false,"Phaser":{"Beats":4},"Swing":{"Beats":4}}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6],"Phaser":{"Beats":4}},"Blend":{"Blend":"Screen"}}]}],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":true,"HeadsWithoutImage":0}}
→ {"MessageName":"http","Parameters":{"RequestId":1,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}},"generateTransaction":false}}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.283333335071802,"bIsPlaying":true,"Beat":98.737777781486514,"Act":3,"FlashesHeldBack":11,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.43415364623069763,"B":0.088655583560466766}},{"Name":"Accent","Color":{"R":0.88792312145233154,"G":0.010960092768073082,"B":0.059511236846446991}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.383333340287209,"Beat":98.951111125946042,"FlashesHeldBack":12}}
→ {"MessageName":"http","Parameters":{"RequestId":2,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Zoom":0.5}},"generateTransaction":false}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.483333345502615,"Beat":99.164444470405584,"FlashesHeldBack":13}}
← {"RequestId":2,"ResponseCode":403,"ResponseBody":{"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.583333350718021,"Beat":99.377777814865112}}
→ {"MessageName":"batch","Parameters":{"Requests":[{"MessageName":"http","Parameters":{"RequestId":3,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}},"generateTransaction":false}}},{"MessageName":"http","Parameters":{"RequestId":4,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}},"generateTransaction":false}}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.683333355933428,"Beat":99.59111115932464,"FlashesHeldBack":14}}
← {"RequestId":3,"ResponseCode":200,"ResponseBody":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":16.25,"bIsPlaying":false,"Beat":34.666666666666664,"Act":1,"ColorPresets":[{"Name":"Key","Color":{"R":0.017641954123973846,"G":0.85499262809753418,"B":0.61720657348632812}},{"Name":"Accent","Color":{"R":0.0060488283634185791,"G":0.084376208484172821,"B":0.61049556732177734}}],"bAreScreensHeldBack":false}}
→ {"MessageName":"http","Parameters":{"RequestId":5,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetScreens","parameters":{"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora"}]}]}},"generateTransaction":false}}}
← {"RequestId":5,"ResponseCode":200,"ResponseBody":{"Command":{"Uses":[{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},
  "Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"ControlSource":"Programmer","ScreensSource":"Programmer","Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Layers":[{"Name":"Curtains","Generator":"Aurora"}],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}]}}
→ {"MessageName":"stage.unsubscribe","Parameters":{}}
```

The drawings came last: the lamp of the guide and a disc behind a dashed ring, what is refused before one is stored and after it is removed, a text, which the stage does not take, and the lamp as the mask of a layer. In the state, `…` stands for the fields that show nothing of the drawings:

```json
SetTransport {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Lamp"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Drawing"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Disc","Svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\">\n  <style>\n    .line { fill: none; stroke: #0af; stroke-width: 3; stroke-linecap: round }\n  </style>\n  <defs>\n    <radialGradient id=\"glow\">\n      <stop offset=\"0\" stop-color=\"white\" />\n      <stop offset=\"1\" stop-color=\"#0af\" stop-opacity=\"0\" />\n    </radialGradient>\n  </defs>\n  <circle id=\"disc\" cx=\"32\" cy=\"32\" r=\"20\" fill=\"url(#glow)\" />\n  <g id=\"ring\" transform=\"rotate(-90 32 32)\">\n    <circle class=\"line\" cx=\"32\" cy=\"32\" r=\"28\" stroke-dasharray=\"12 10\" />\n  </g>\n</svg>\n"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Glow":{"Values":[0.5]}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Draw":{"Phaser":{"Beats":8,"Steps":[{"Value":0},{"Value":1}]}},"DrawOrder":{"DrawOrder":"InTurn"}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Elements":[{"Id":"beam","Level":{"Values":[0.3]}},{"Id":"pool","Color":{"Color":{"R":1,"G":0.4,"B":0}}}]}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{…,"ScreenDrawings":[{"Name":"Lamp","Elements":["beam","pool"]},{"Name":"Disc","Elements":["disc","ring"]}],"Screens":[{"Use":{…,"Layers":[{"Name":"Logo","Generator":"Drawing",…,"Drawing":"Lamp",…,
  "Elements":[{"Id":"beam","Color":{},"Level":{"Values":[0.29999999999999999],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Id":"pool","Color":{"Color":{"Preset":"","R":1,"G":0.40000000000000002,"B":0}},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],…}],…},"Crossed":1}],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Disc"}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0] gives no Drawing to show: it names one that SetScreenDrawings stored.","field":"Command.Uses[0].Layers[0]"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>\n<g>\n<rect width='24' height='24'/>\n</g>\n<text id='t'>Lamp</text>\n</svg>"}]}}
→ 403 {"errorMessage":"Command.Drawings[0].Svg is refused at line 5, <text> \"t\": text is not taken, since the stage has no fonts; convert the lettering to outlines.","field":"Command.Drawings[0].Svg"}
RemoveScreenDrawings {"Command":{"Names":["Lamp"]}}
→ 200 {"Command":{"Names":["Lamp"]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Lamp"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Drawing"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Drawing":"Lamp"}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask.Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Mask.Drawing"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.1]}},{"Name":"Haze","Generator":"Plasma","Palette":[{"R":1,"G":0.25,"B":0.05},{"R":1,"G":0.05,"B":0.6}],"Width":{"Values":[1]},"Contrast":{"Values":[0.3]},"Mask":{"Drawing":"Lamp"}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Haze","Generator":"Plasma","Palette":[{"R":1,"G":0.25,"B":0.05},{"R":1,"G":0.05,"B":0.6}],"Width":{"Values":[1]},"Contrast":{"Values":[0.3]},"Mask":{"Drawing":"Lamp","bIsInverted":{"bIsInverted":true},"Scale":{"Phaser":{"Beats":2,"Steps":[{"Value":0.9},{"Value":1.1}]}},"Effects":[{"Kind":"Glitch","Amount":{"Values":[0.15]}}]}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Level":{"Values":[0.5]}}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask gives no Drawing to mask with: it names one that SetScreenDrawings stored.","field":"Command.Uses[0].Layers[0].Mask"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Drawing":"Lamp","Effects":[{"Kind":"HueShift"}]}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask.Effects[0].Kind is HueShift, which works on colours or light, and a mask has neither. It takes Pixelate, Twirl, Warp, Glitch, ZoomPulse and Echo.","field":"Command.Uses[0].Layers[0].Mask.Effects[0].Kind"}
RemoveScreenDrawings {"Command":{"Names":["Lamp"]}}
→ 200 {"Command":{"Names":["Lamp"]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

Over the WebSocket a drawing is stored by its own message, since an `http` message is answered at once:

```json
→ {"MessageName":"stage.setScreenDrawings","Parameters":{"Body":{"functionName":"SetScreenDrawings","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}},"RequestId":101,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":101,"ResponseCode":200,"ResponseBody":{"ReturnValue":{"FlashForecast":"NoneHeldBack"}}}
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"SetScreenDrawings","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}},"RequestId":102,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":102,"ResponseCode":403,"ResponseBody":{"errorMessage":"An http message is answered at once, and drawings take a while to build: send this call as a stage.setScreenDrawings message, with the same Parameters."}}
```

## A session with the Opening

Version 12, sent from Node to a game started with `npm run unreal:game -- --warned` (Unreal 5.9.0, 28 December 2026), in one run. The answer to `GetApi` is given as version 13 words it and was not sent again. The state's other fields are written as `…` where the answer before has them:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":13,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":5.1292066492140291,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":10.942307518323263,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
StartShow {"Command":{"Artist":{"Artist":"Nova Kestrel"},"bHasOpening":true}}
→ 200 {"Command":{"bHasOpening":true,"Artist":{"Artist":"Nova Kestrel"},"Announcement":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Opening","OpeningSecondsLeft":23.142313454300165,"Seconds":0,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":0,"Act":0,…,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.45078578591346741,"B":0.063010014593601227}},{"Name":"Accent","Color":{"R":0.53947949409484863,"G":0.031896032392978668,"B":0.0030352699104696512}}],…}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.67593083754182004,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":1.4419857867558827,"Act":0,…}}
SkipOpening {"Command":{}}
→ 200 {"Command":{}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.13399933278560638,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":0.2858652432759603,"Act":0,…}}
```

On the WebSocket, with the screen preset `House rings` stored, the Show held at 31.25 s and the View on the Crane:

```json
→ {"MessageName":"stage.subscribe","Parameters":{}}
← {"Type":"StageStateChanged","Extent":"Whole","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.049706578254699707,"B":0.009721219539642334}},{"Name":"Accent","Color":{"R":0.45641103386878967,"G":0.0012141093611717224,"B":0.048171818256378174}}],
  "ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Beats":4},"Swing":{"Beats":4}}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6],"Phaser":{"Beats":4}},"Blend":{"Blend":"Screen"}}]}],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"StartShow","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Artist":{"Artist":"Nova Kestrel"},"bHasOpening":true}}},"RequestId":1,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"bHasOpening":true,"Artist":{"Artist":"Nova Kestrel"},"Announcement":{}}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Phase":"Opening","OpeningSecondsLeft":26.094946622848511,"Seconds":0,"bIsPlaying":true,"Beat":0,"Act":0,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.45078578591346741,"B":0.063010014593601227}},{"Name":"Accent","Color":{"R":0.53947949409484863,"G":0.031896032392978668,"B":0.0030352699104696512}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":25.93571337684989}}
…
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"SkipOpening","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{}}},"RequestId":2,"URL":"/remote/object/call","Verb":"PUT"}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":25.24094308540225}}
← {"RequestId":2,"ResponseCode":200,"ResponseBody":{"Command":{}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":0.74677329659461833}}
…
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":0.095667877793310652}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.045068161934615603,"Beat":0.096145412127179947,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":0.18524757996201657,"Beat":0.39519483725230203}}
```

## A session with the transport's optional fields

Version 12, sent from Node to a game started with `npm run unreal:game -- --warned --resolution 1280x720` (Unreal 5.9.0, 29 December 2026), in one run: every `SetTransport` the guides and the landing page show. A rate of 0 stands until another is sent, so the Show that is told to play after it does not move.

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":12,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":10.549860927462579,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":22.506369978586836,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetTransport {"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":1,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true}}
→ 200 {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.0611199103295803,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":2.2637224753697711,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{"Rate":0.9375}}}
→ 200 {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{"Rate":0.9375}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.0410686989780515,"bIsPlaying":true,"Rate":0.9375,"Tempo":120,"Beat":2.2209465578198433,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.609349901555106,"bIsPlaying":false,"Rate":0.9375,"Tempo":120,"Beat":3.4332797899842262,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":{"Seconds":9.4},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":9.4000000000000004},"bIsPlaying":false,"Rate":{}}}
SetTransport {"Command":{"Seconds":{"Seconds":47.4},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":47.399999999999999},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":47.399999999999999,"bIsPlaying":false,"Rate":0,"Tempo":0,"Beat":101.11999999999999,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1,…}}
```

On the WebSocket, a batch and a single message, and then over HTTP again:

```json
→ {"MessageName":"batch","Parameters":{"Requests":[{"MessageName":"http","Parameters":{"RequestId":3,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}},"generateTransaction":false}}},{"MessageName":"http","Parameters":{"RequestId":4,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false}},"generateTransaction":false}}}]}}
← {"RequestId":3,"ResponseCode":200,"ResponseBody":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false,"Rate":{}}}}
→ {"MessageName":"http","Parameters":{"RequestId":1,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":{"Seconds":46.25},"bIsPlaying":true}},"generateTransaction":false}}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":{"Seconds":46.25},"bIsPlaying":true,"Rate":{}}}}
SetTransport {"Command":{"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":46.25,"bIsPlaying":false,"Rate":0,"Tempo":0,"Beat":98.666666666666671,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,…}}
```

## A session with the guides' last examples

Real requests and answers of a stage of version 11, sent from Node to a game started as `unreal:game` starts it, with `-PerihelionView=Floor -PerihelionTime=2.8 -AgentMode` and the confetti left out (`-ini:Engine:[ConsoleVariables]:Perihelion.Confetti.Show=0`) (Unreal 5.9.0, 29 December 2026), in one run: the examples that gave each request of the guides its JSON beside its command line, the show held at 2.8 s until the two of the transport. A game on the null driver cannot take them, since the engine starts Remote Control only where it can render.

`"Command":…` stands for the form of a function, shown above:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":11,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Zoom":{"Values":[45]},"HeavyFrost":{"Values":[1]},"Dimmer":{"Values":[0.4]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"ShutterMode":{"ShutterMode":"Strobe"},"StrobeRate":{"Values":[3]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Gaps"},"Parameters":{"Phase":{"Phaser":{"Beats":8,"Steps":[{"Value":0,"Transition":0,"Width":0.01},{"Value":360}]}}}}]}}
→ 200 {"Command":…}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Wave"},"Level":{"Level":0.05},"Color":{"Color":{"R":1,"G":0.1,"B":0}},"SecondColor":{"SecondColor":{"R":0.1,"G":0,"B":0.4}},"Length":{"Length":40},"Speed":{"Speed":5}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Screens"},"Level":{"Level":0.2}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{},"From":{},"To":{},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{},"SecondColor":{},"Source":{"Source":"Screens"},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Values":[0]}},"Selection":{"Every":2,"Offset":1}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Effects":{"Confetti":{"StartSeconds":{"StartSeconds":12}},"ConfettiPieces":{"ConfettiPieces":250000}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Sparkle"},"Density":{"Density":0.05},"Intensity":{"Intensity":0.6},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Steady"},"Plates":{"Plates":0.2},"Color":{"Color":{"R":1,"G":0.1,"B":0}}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"Primary":{"Primary":{"R":0,"G":0.6,"B":1}},"Secondary":{"Secondary":{"Preset":"Accent"}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"Primary":{"Primary":{"Preset":"Accent"}},"Secondary":{"Secondary":{"Preset":"Key"}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"WallLevel":{"WallLevel":0}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{"Channels":["Screens"]}}
→ 200 {"Command":{"Channels":["Screens"]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

## A session with the effects, a Cue and the lasers' patterns

Real requests and answers of a stage of version 11, sent from Node to a game started as `unreal:game` starts it, with `-PerihelionView=Floor -PerihelionTime=2.8 -AgentMode -PerihelionWarned` and the confetti left out as in the session above (Unreal 5.9.0, 29 December 2026), in one run: the sparks, the CO2 jets, the smoke machines, a Cue, the baffles, a laser tunnel and a laser wave.

`"Command":…` stands for the form of a function, shown above:

```json
SetShow {"Command":{"Effects":{"Sparks":{"StartSeconds":{"StartSeconds":12}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Effects":{"Jets":{"StartSeconds":{"StartSeconds":65}},"JetMask":{"JetMask":63}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Effects":{"SmokeColumns":{"StartSeconds":{"StartSeconds":20}},"SmokeBed":{"StartSeconds":{"StartSeconds":20}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Cue":{"Cue":{"Focus":{"Focus":"Cross"},"Laser":{"Laser":"Orbit"},"Gel":{"Gel":{"R":1,"G":0.4,"B":0.05}},"Motif":{"Motif":"Diamond"}},"Level":{"Level":1},"Beat":{"Beat":4}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"bAreBafflesFlownIn":{"bAreBafflesFlownIn":true}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Low"},"Parameters":{"Pattern":{"Pattern":"Circle"},"Beams":{"Values":[0]},"Width":{"Values":[28]},"Height":{"Values":[28]},"Tilt":{"Values":[5]},"Color":{"Values":[{"R":0,"G":1,"B":0.4}]},"Level":{"Values":[1]}}}]}}
→ 200 {"Command":…}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Low"},"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Values":[0]},"Width":{"Values":[40]},"Height":{"Values":[8]},"Tilt":{"Values":[-5]},"Color":{"Values":[{"R":1,"G":0,"B":0.5}]},"Level":{"Values":[1]}}}]}}
→ 200 {"Command":…}
```

## A session with a Track

Version 14, sent from Node to a game started as `unreal:game` starts it, with `-PerihelionWarned -ResX=1280 -ResY=720 -NonRealtimeAudio` and a server on `127.0.0.1` (Unreal 5.9.0, 31 December 2026). The Track is 150 seconds of clicks. The state is in the session with several Tracks.

```json
LoadTrack {"Command":{"Track":"59670125be8595581c9853b29aa6db8958f400c75f49abebe9cba1299b45aa38"}}
→ 200 {"Command":{"Track":"59670125be8595581c9853b29aa6db8958f400c75f49abebe9cba1299b45aa38","Music":{}}}
SetTransport {"Command":{"Seconds":{"Seconds":31.25},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":31.25},"bIsPlaying":false,"Rate":{}}}
SetView {"Command":{"View":"Crane","Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
UnloadTrack {"Command":{}}
→ 200 {"Command":{}}
```

## A session with a Score

Version 15, sent from Node to the game of `unreal:game -- --serve <folder> --warned --resolution 1280x720`, with `-NonRealtimeAudio`, over the folder of `unreal:examples` (Unreal 5.9.0, 31 December 2026). The example `tempo-change` is changed while it plays, then so that two Clips overlap.

```json
LoadTrack {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3"}}}
→ 200 {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3"}}}
StartShow {"Command":{"bHasOpening":false}}
→ 200 {"Command":{"bHasOpening":false,"Artist":{},"Announcement":{}}}
SetTransport {"Command":{"Seconds":{"Seconds":10},"bIsPlaying":true}}
→ 200 {"Command":{"Seconds":{"Seconds":10},"bIsPlaying":true,"Rate":{}}}
LoadTrack {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"0d5a3df1dec077f328ecf4a8d2b5614fdf62ecc27b5b8c662f0c93854b4fe7bd"}}}
→ 200 {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"0d5a3df1dec077f328ecf4a8d2b5614fdf62ecc27b5b8c662f0c93854b4fe7bd"}}}
SetTransport {"Command":{"Seconds":{"Seconds":24},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":24},"bIsPlaying":false,"Rate":{}}}
SetView {"Command":{"View":"Crane","Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
LoadTrack {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008"}}}
→ 200 {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008"}}}
LoadTrack {"Command":{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Score":{"Score":"48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008"}}}
→ 403 {"errorMessage":"Command.Music is missing: a Score lies over the music of its Track, so it comes with the music.","field":"Command.Music"}
```

## A session with several Tracks

Version 16, sent from Node to the game of `unreal:game -- --serve <folder> --warned --resolution 1280x720`, over the folder of `unreal:examples` (Unreal 5.9.0, 1 January 2027). Between two requests the Show plays on, so the states show the pause, the second Track and the end as the Show came to them. The last list names a Track that nobody serves.

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":16,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
LoadShow {"Command":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3"},"PauseSeconds":{"PauseSeconds":4}},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930"}]}}
→ 200 {"Command":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":{"Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3"},"Score":{"Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3"},"PauseSeconds":{"PauseSeconds":4}},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":{},"Score":{},"PauseSeconds":{}}]}}
StartShow {"Command":{"bHasOpening":false}}
→ 200 {"Command":{"bHasOpening":false,"Artist":{},"Announcement":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.91673177494472957,"LengthSeconds":32.909090909090907,"ShowSeconds":0.91673177494472957,"ShowLengthSeconds":52.700000000000003,
  "Show":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","StartSeconds":0,"LengthSeconds":32.899999999999999,"PauseSeconds":4,"Failure":""},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","StartSeconds":36.899999999999999,"LengthSeconds":15.800000000000001,"PauseSeconds":0,"Failure":""}],"TrackIndex":{"TrackIndex":0},"NextIndex":{"NextIndex":1},"bIsNextReady":true,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},
  "Track":{"Loaded":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},
  "bIsPlaying":true,"Rate":1,"Tempo":100,"Beat":1.5278862915745492,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,
  "ColorPresets":[{"Name":"Key","Color":{"R":0.89999997615814209,"G":0.60000002384185791,"B":0.30000001192092896}},{"Name":"Accent","Color":{"R":0.30000001192092896,"G":0.10000000149011612,"B":0.5}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
→ {"MessageName":"stage.subscribe","Parameters":{}}
← {"Type":"StageStateChanged","Extent":"Whole","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.048711711769996,"LengthSeconds":32.909090909090907,"ShowSeconds":1.048711711769996,"ShowLengthSeconds":52.700000000000003,
  "Show":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","StartSeconds":0,"LengthSeconds":32.899999999999999,"PauseSeconds":4},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","StartSeconds":36.899999999999999,"LengthSeconds":15.800000000000001,"PauseSeconds":0}],"TrackIndex":{"TrackIndex":0},"NextIndex":{"NextIndex":1},"bIsNextReady":true,"bIsLoading":false},
  "Track":{"Loaded":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3"},
  "bIsPlaying":true,"Rate":1,"Tempo":100,"Beat":1.7478528529499933,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,
  "ColorPresets":[{"Name":"Key","Color":{"R":0.89999997615814209,"G":0.60000002384185791,"B":0.30000001192092896}},{"Name":"Accent","Color":{"R":0.30000001192092896,"G":0.10000000149011612,"B":0.5}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetTransport {"Command":{"Seconds":{"Seconds":31.5},"bIsPlaying":true}}
→ 200 {"Command":{"TrackIndex":{},"Seconds":{"Seconds":31.5},"bIsPlaying":true,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Pause","OpeningSecondsLeft":0,"Seconds":32.909090909090907,"LengthSeconds":32.909090909090907,"ShowSeconds":34.044091707324554,"ShowLengthSeconds":52.700000000000003,
  "Show":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","StartSeconds":0,"LengthSeconds":32.899999999999999,"PauseSeconds":4,"Failure":""},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","StartSeconds":36.899999999999999,"LengthSeconds":15.800000000000001,"PauseSeconds":0,"Failure":""}],"TrackIndex":{"TrackIndex":0},"NextIndex":{"NextIndex":1},"bIsNextReady":true,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},
  "Track":{"Loaded":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},
  "bIsPlaying":true,"Rate":1,"Tempo":140,"Beat":63.93484848484848,"Act":1,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,
  "ColorPresets":[{"Name":"Key","Color":{"R":0,"G":0,"B":0}},{"Name":"Accent","Color":{"R":0,"G":0,"B":0}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetTransport {"Command":{"TrackIndex":{"TrackIndex":0},"bIsPlaying":true}}
→ 200 {"Command":{"TrackIndex":{"TrackIndex":0},"Seconds":{},"bIsPlaying":true,"Rate":{}}}
SetTransport {"Command":{"TrackIndex":{"TrackIndex":1},"Seconds":{"Seconds":8},"bIsPlaying":true}}
→ 200 {"Command":{"TrackIndex":{"TrackIndex":1},"Seconds":{"Seconds":8},"bIsPlaying":true,"Rate":{}}}
SetTransport {"Command":{"TrackIndex":{"TrackIndex":2},"bIsPlaying":true}}
→ 403 {"errorMessage":"Command.TrackIndex is 2, and the Show is played to 2 Tracks, counted from 0.","field":"Command.TrackIndex"}
LoadShow {"Command":{"Tracks":[]}}
→ 403 {"errorMessage":"Command.Tracks lists 0 Tracks; a Show is played to 1 to 100.","field":"Command.Tracks"}
LoadShow {"Command":{"Tracks":[{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930"},{"Track":"0000000000000000000000000000000000000000000000000000000000000000"}]}}
→ 200 {"Command":{"Tracks":[{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":{},"Score":{},"PauseSeconds":{}},{"Track":"0000000000000000000000000000000000000000000000000000000000000000","Music":{},"Score":{},"PauseSeconds":{}}]}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":8.3122169471306826,"LengthSeconds":15.818181818181818,"ShowSeconds":45.212216947130685,"ShowLengthSeconds":52.700000000000003,
  "Show":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","StartSeconds":0,"LengthSeconds":32.899999999999999,"PauseSeconds":4,"Failure":""},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","StartSeconds":36.899999999999999,"LengthSeconds":15.800000000000001,"PauseSeconds":0,"Failure":""}],"TrackIndex":{"TrackIndex":1},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":"Tracks[1] cannot be played: http://127.0.0.1:51400/tracks/0000000000000000000000000000000000000000000000000000000000000000/sound.wav answers with 404."},
  "Track":{"Loaded":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},
  "bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":17.732729487212122,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,
  "ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Over","OpeningSecondsLeft":0,"Seconds":15.818181818181818,"LengthSeconds":15.818181818181818,"ShowSeconds":52.700000000000003,"ShowLengthSeconds":52.700000000000003,
  "Show":{"Tracks":[{"Track":"9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c","Music":"e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3","Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","StartSeconds":0,"LengthSeconds":32.899999999999999,"PauseSeconds":4,"Failure":""},{"Track":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","StartSeconds":36.899999999999999,"LengthSeconds":15.800000000000001,"PauseSeconds":0,"Failure":""}],"TrackIndex":{"TrackIndex":1},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":"Tracks[1] cannot be played: http://127.0.0.1:51400/tracks/0000000000000000000000000000000000000000000000000000000000000000/sound.wav answers with 404."},
  "Track":{"Loaded":"4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},
  "bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":33.696969696969695,"Act":1,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,
  "ColorPresets":[{"Name":"Key","Color":{"R":0,"G":0,"B":0}},{"Name":"Accent","Color":{"R":0,"G":0,"B":0}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
UnloadTrack {"Command":{}}
→ 200 {"Command":{}}
```
