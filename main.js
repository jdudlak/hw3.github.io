let audioCtx = null;

let brookMaster = null;
let brookNodes = [];

let windMaster = null;
let windNodes = [];

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function makeBrownNoiseSource(ctx) {
  const bufferSize = 10 * ctx.sampleRate;
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = noiseBuffer.getChannelData(0);

  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const brown = Math.random() * 2 - 1;
    output[i] = (lastOut + (0.02 * brown)) / 1.02;
    lastOut = output[i];
    output[i] *= 3.5;
  }

  const brownNoise = ctx.createBufferSource();
  brownNoise.buffer = noiseBuffer;
  brownNoise.loop = true;
  return brownNoise;
}

function makeConstant(ctx, value) {
  const constant = new ConstantSourceNode(ctx, { offset: value });
  constant.start();
  return constant;
}

function buildBrookVoice({
  sourceLPFFreq,
  modLPFFreq,
  modDepth,
  modOffset,
  hpQ,
  outputGain
}) {
  const ctx = audioCtx;

  const sourceNoise = makeBrownNoiseSource(ctx);
  const sourceLPF = ctx.createBiquadFilter();
  sourceLPF.type = "lowpass";
  sourceLPF.frequency.value = sourceLPFFreq;
  sourceLPF.Q.value = 0.0001;

  const rhpf = ctx.createBiquadFilter();
  rhpf.type = "highpass";
  rhpf.Q.value = hpQ;

  const amp = ctx.createGain();
  amp.gain.value = outputGain;

  const modNoise = makeBrownNoiseSource(ctx);
  const modLPF = ctx.createBiquadFilter();
  modLPF.type = "lowpass";
  modLPF.frequency.value = modLPFFreq;
  modLPF.Q.value = 0.0001;

  const modDepthGain = ctx.createGain();
  modDepthGain.gain.value = modDepth;

  const modOffsetConst = makeConstant(ctx, modOffset);

  sourceNoise.connect(sourceLPF);
  sourceLPF.connect(rhpf);
  rhpf.connect(amp);

  modNoise.connect(modLPF);
  modLPF.connect(modDepthGain);
  modDepthGain.connect(rhpf.frequency);
  modOffsetConst.connect(rhpf.frequency);

  return {
    output: amp,
    start() {
      sourceNoise.start();
      modNoise.start();
    },
    stop() {
      try { sourceNoise.stop(); } catch (e) {}
      try { modNoise.stop(); } catch (e) {}
    }
  };
}

function startBrook() {
  stopBrook();
  ensureAudioContext();

  brookMaster = audioCtx.createGain();
  brookMaster.gain.value = 0.25;
  brookMaster.connect(audioCtx.destination);

  const voice1 = buildBrookVoice({
    sourceLPFFreq: 400,
    modLPFFreq: 14,
    modDepth: 400,
    modOffset: 500,
    hpQ: 33.33,
    outputGain: 0.10
  });

  const voice2 = buildBrookVoice({
    sourceLPFFreq: 700,
    modLPFFreq: 20,
    modDepth: 800,
    modOffset: 1000,
    hpQ: 33.33,
    outputGain: 0.06
  });

  voice1.output.connect(brookMaster);
  voice2.output.connect(brookMaster);

  voice1.start();
  voice2.start();

  brookNodes = [voice1, voice2];
}

function stopBrook() {
  if (brookNodes.length) {
    brookNodes.forEach((v) => v.stop());
  }
  brookNodes = [];

  if (brookMaster) {
    try { brookMaster.disconnect(); } catch (e) {}
  }
  brookMaster = null;
}

function startWind() {
  stopWind();
  ensureAudioContext();

  windMaster = audioCtx.createGain();
  windMaster.gain.value = 0.35;
  windMaster.connect(audioCtx.destination);

  const baseNoise = makeBrownNoiseSource(audioCtx);

  const hp = audioCtx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 150;
  hp.Q.value = 0.7;

  const lp = audioCtx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1200;
  lp.Q.value = 0.7;

  const windAmp = audioCtx.createGain();
  windAmp.gain.value = 0.15;

  const lfo = audioCtx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.12;

  const lfoDepth = audioCtx.createGain();
  lfoDepth.gain.value = 0.08;

  const lfoOffset = makeConstant(audioCtx, 0.12);

  const gustNoise = makeBrownNoiseSource(audioCtx);

  const gustHP = audioCtx.createBiquadFilter();
  gustHP.type = "highpass";
  gustHP.frequency.value = 700;
  gustHP.Q.value = 1.2;

  const gustLP = audioCtx.createBiquadFilter();
  gustLP.type = "lowpass";
  gustLP.frequency.value = 2500;
  gustLP.Q.value = 0.8;

  const gustAmp = audioCtx.createGain();
  gustAmp.gain.value = 0.0;

  const gustLFO = audioCtx.createOscillator();
  gustLFO.type = "triangle";
  gustLFO.frequency.value = 0.07;

  const gustDepth = audioCtx.createGain();
  gustDepth.gain.value = 0.12;

  const gustOffset = makeConstant(audioCtx, 0.04);

  const cutoffLFO = audioCtx.createOscillator();
  cutoffLFO.type = "sine";
  cutoffLFO.frequency.value = 0.05;

  const cutoffDepth = audioCtx.createGain();
  cutoffDepth.gain.value = 300;

  const cutoffOffset = makeConstant(audioCtx, 900);

  baseNoise.connect(hp);
  hp.connect(lp);
  lp.connect(windAmp);
  windAmp.connect(windMaster);

  lfo.connect(lfoDepth);
  lfoDepth.connect(windAmp.gain);
  lfoOffset.connect(windAmp.gain);

  gustNoise.connect(gustHP);
  gustHP.connect(gustLP);
  gustLP.connect(gustAmp);
  gustAmp.connect(windMaster);

  gustLFO.connect(gustDepth);
  gustDepth.connect(gustAmp.gain);
  gustOffset.connect(gustAmp.gain);

  cutoffLFO.connect(cutoffDepth);
  cutoffDepth.connect(lp.frequency);
  cutoffOffset.connect(lp.frequency);

  baseNoise.start();
  gustNoise.start();
  lfo.start();
  gustLFO.start();
  cutoffLFO.start();

  windNodes = [
    baseNoise, gustNoise, lfo, gustLFO, cutoffLFO
  ];
}

function stopWind() {
  for (const node of windNodes) {
    if (node && typeof node.stop === "function") {
      try { node.stop(); } catch (e) {}
    }
  }
  windNodes = [];

  if (windMaster) {
    try { windMaster.disconnect(); } catch (e) {}
  }
  windMaster = null;
}

document.getElementById("playBrook").addEventListener("click", () => {
  startBrook();
});

document.getElementById("stopBrook").addEventListener("click", () => {
  stopBrook();
});

document.getElementById("playWind").addEventListener("click", () => {
  startWind();
});

document.getElementById("stopWind").addEventListener("click", () => {
  stopWind();
});