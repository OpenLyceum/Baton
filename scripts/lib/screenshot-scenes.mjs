// Catalog defaults. An explicit --screen always wins. Each setup runs inside
// Chromium against the same model or controls the learner manipulates.
export const screenshotScenes = {
  WheatstoneBridge: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.configurationProperty.value = "half";
      model.configurationProperty.value = "full";
    },
  },
  ThinFilmInterference: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.lightProperty.value = "white";
      model.sampleNumberProperty.value = 2;
      model.probeThicknessProperty.value = 390;
      model.check();
    },
  },
  NeutrinoOscillations: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      for (const [energy, distance] of [
        [3, 250],
        [3, 500],
        [3, 1000],
        [3, 1500],
        [2, 1000],
        [2, 1250],
        [2, 1475],
        [4, 400],
        [4, 1000],
      ]) {
        model.energyProperty.value = energy;
        model.distanceProperty.value = distance;
        model.measure();
      }
      model.axisProperty.value = "ratio";
      model.check();
      model.timer.isPlayingProperty.value = false;
    },
  },
  LaserCooling: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.detuningProperty.value = -5;
      model.rightPowerProperty.value = 100;
      for (const [velocity, time] of [
        [10, 4.1],
        [-10, 4.1],
        [7, 4.1],
        [-6, 1],
      ]) {
        model.startVelocityProperty.value = velocity;
        model.release();
        for (let i = 0; i < time / 0.05; i++) {
          model.advance(0.05);
        }
      }
      model.check();
      model.timer.isPlayingProperty.value = false;
    },
  },
  FranckHertz: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.retardingVoltageProperty.value = 0.5;
      model.sweep();
      model.retardingVoltageProperty.value = 1.5;
      model.sweep();
      model.voltageProperty.value = 18;
      for (let i = 0; i < 200; i++) {
        model.advance(0.05);
      }
      model.lossCountProperty.value = 3;
      model.check();
      model.timer.isPlayingProperty.value = false;
    },
  },
  HallEffect: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.widthProperty.value = 8;
      model.currentProperty.value = 20;
      model.advance(1);
      model.isFieldOnProperty.value = true;
      for (let i = 0; i < 100; i++) {
        model.advance(0.05);
      }
      model.estimateProperty.value = 31;
      model.check();
      model.timer.isPlayingProperty.value = false;
    },
  },
  BellInequality: {
    screen: 3,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.run();
      model.run();
      model.aPrimeProperty.value = 45;
      model.run();
      model.bProperty.value = 22.5;
      model.bPrimeProperty.value = 67.5;
      for (let i = 0; i < 6; i++) model.run();
      model.answerProperty.value = "excludesCards";
      model.check();
    },
  },
  TaylorSeries: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      const ends = { 1: 0.85, 3: 1.65, 5: 2.45, 7: 3.2 };
      for (const [degree, end] of Object.entries(ends)) {
        model.degreeProperty.value = Number(degree);
        model.leftEndProperty.value = -end;
        model.rightEndProperty.value = end;
        model.check();
      }
    },
  },
  TransmissionLines: {
    screen: 1,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.probe2Property.value = 80;
      model.cursorTimeProperty.value = 115;
      model.speedEstimateProperty.value = 0.2;
      model.clock.advance(450);
      model.check();
    },
  },
  GalaxyRotationCurves: {
    screen: 1,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.slitAngleProperty.value = 25;
      model.tiltProperty.value = 68;
      model.showCorrectedProperty.value = true;
      model.check();
    },
  },
  MillikanOilDrop: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.showForcesProperty.value = true;
      model.topPlateProperty.value = "negative";
      model.signChoiceProperty.value = "positive";
      model.voltageSizeProperty.value = 224;
      model.check();
    },
  },
  PIDController: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.disturbanceProperty.value = "lid";
      model.integralGainProperty.value = 0.4;
      model.player.clock.advance(240);
      model.derivativeGainProperty.value = 200;
      model.player.clock.advance(240);
    },
  },
  IsingModel: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.makeSweeps(40);
      model.takeSnapshot();
      model.makeSweeps(160);
      model.takeSnapshot();
      model.temperatureProperty.value = 2.3;
      model.makeSweeps(600);
      model.takeSnapshot();
    },
  },
  NonInertialReferenceFrames: {
    screen: 2,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.showForcesProperty.value = true;
      model.showMarkProperty.value = true;
      model.prediction.choiceProperty.value = "right";
      model.clock.advance(1.15);
    },
  },
  OpticsLab: {
    screen: 3,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.selectedPresetProperty.value = "prismRefraction";
    },
  },
  TrackLab: {
    screen: 1,
    load() {
      const { view } = phet.joist.sim.selectedScreenProperty.value;
      view.videoPlayerNode.videoSourceControlNode.selectedVideoProperty.value = "verticalToss.webm";
    },
    loaded() {
      const video = document.querySelector("video");
      if (video?.error) throw new Error(video.error.message);
      return video?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && Number.isFinite(video.duration);
    },
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      const video = document.querySelector("video");
      model.tracking.addTrackAndActivate();
      const track = model.tracking.activeTrackIdProperty.value;
      // Ball centers digitized in the bundled clip at 240 × 180, sampled at 30 fps.
      const samples = [
        [38, 190, 106],
        [40, 191, 83],
        [42, 192, 68],
        [44, 195, 61],
        [46, 198, 63],
        [48, 202, 76],
        [50, 207, 103],
      ];
      for (const [frame, x, y] of samples) {
        const point = model.overlayTools.coordOriginProperty.value.copy();
        point.setXY((x * video.width) / 240, (y * video.height) / 180);
        const position = model.pixelToModelCoords(point);
        model.tracking.addPointToTrack(track, frame, frame / 30, position.x, position.y);
      }
      model.playback.currentTimeProperty.value = 50 / 30;
      video.currentTime = 50 / 30;
    },
    ready() {
      const video = document.querySelector("video");
      if (video?.error) throw new Error(video.error.message);
      return video?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.seeking && video.currentTime > 1.6;
    },
  },
  Brachistochrone: {
    screen: 3,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      [0.6, 1.2, 1.7, 1.95, 1.95].forEach((depth, i) => {
        model.depthProperties[i].value = depth;
      });
      model.alwaysShowFastestProperty.value = true;
      model.clock.advance(0.75);
    },
  },
  ComputedTomography: {
    screen: 3,
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.viewCountProperty.value = 32;
    },
  },
  HeatTransfer: {
    screen: 1,
    webgpu: true,
    setup() {
      const { field } = phet.joist.sim.selectedScreenProperty.value.model;
      field.isPlayingProperty.value = false;
      field.brushRadiusProperty.value = 0.15;
      field.paintAt(0.32, 0.4);
      field.brushModeProperty.value = "cool";
      field.paintAt(0.68, 0.6);
      for (let i = 0; i < 12; i++) field.stepOnce();
      field.isothermLayerProperty.value = true;
      field.probeVisibleProperty.value = true;
    },
  },
  FluidDynamics: {
    screen: 1,
    webgpu: true,
    setup() {
      const { fluid } = phet.joist.sim.selectedScreenProperty.value.model;
      fluid.visualizationModeProperty.value = "speed";
      fluid.tracersVisibleProperty.value = true;
    },
    ready() {
      const { view, model } = phet.joist.sim.selectedScreenProperty.value;
      const field = view.fluidFieldNode;
      const reason = field.gpuUnavailableReasonProperty.value;
      if (reason) throw new Error(`Fluid field unavailable: ${reason}`);
      return field.engine?.isRunning && model.timer.timeProperty.value >= 2;
    },
  },
  QuantumAtom3D: {
    screen: 1,
    webgpu: true,
    query: { n: 3, l: 2, m: 1, basis: "real" },
  },
  FourierOptics: {
    screen: 2,
    webgpu: true,
    query: { backend: "gpu" },
    setup() {
      const { model } = phet.joist.sim.selectedScreenProperty.value;
      model.apertureProperty.value = "doubleSlit";
    },
    ready() {
      return phet.joist.sim.selectedScreenProperty.value.model.engineInfoProperty.value.backend === "webgpu";
    },
  },
};
