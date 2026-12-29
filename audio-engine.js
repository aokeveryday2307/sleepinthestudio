/**
 * sleepinthestudio - Zero-Lag 32-Bit Float WebAudio Engine
 * Optimized for 2012 Chromebook & low-overhead mobile/desktop browsers
 */
class SleepAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.limiter = null;
    this.analyser = null;
    this.streamDest = null;

    this.bpm = 140;
    this.isPlaying = false;
    this.isLooping = true;
    this.metronomeOn = false;
    this.countInBars = 1;

    this.currentStep = 0; // 0 to 255 (16 bars * 16 steps)
    this.totalSteps = 256;
    this.lookahead = 25.0; // ms
    this.scheduleAheadTime = 0.1; // seconds
    this.nextNoteTime = 0.0;
    this.timerID = null;

    // 16-step pattern matrix: [kick, snare, hat, 808, synth]
        this.pattern = {
      kick: new Array(1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0),
      snare: new Array(0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0),
      hat: new Array(1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1),
      sub808: new Array(1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0),
      synth: new Array(1,0,0,1, 0,0,1,0, 0,0,0,0, 1,0,0,0)
    };


    this.synthSettings = {
      waveform: 'triangle',
      frequency: 261.63,
      cutoff: 3200
    };

    // Vocal Chain Nodes
    this.micStream = null;
    this.micSource = null;
    this.micAnalyser = null;
    this.vocalInputGain = null;
    this.vocalHighPass = null;
    this.vocalEQ = null;
    this.vocalComp = null;
    this.vocalDelay = null;
    this.vocalDelayGain = null;
    this.vocalReverb = null;
    this.vocalReverbGain = null;
    this.vocalMonitorGain = null;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.recordStartBar = 0;

    // Track gain nodes & playback sources
    this.trackNodes = {};
    this.activeSources = [];
    this.onStepCallback = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    // Master Bus -> Limiter -> Analyser -> Speakers & Snippet Stream
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.0;
    this.limiter.knee.value = 0.0;
    this.limiter.ratio.value = 20.0;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.08;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;

    this.streamDest = this.ctx.createMediaStreamDestination();

    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.analyser.connect(this.streamDest);
  }

  setMasterVolume(val) {
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(parseFloat(val), this.ctx.currentTime, 0.015);
  }

  toggleLimiter(enabled) {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.disconnect();
    if (enabled) {
      this.masterGain.connect(this.limiter);
    } else {
      this.masterGain.connect(this.analyser);
    }
  }

  getTrackBus(trackId, vol = 0.85, pan = 0, muted = false) {
    this.init();
    if (!this.trackNodes[trackId]) {
      const gain = this.ctx.createGain();
      const panner = this.ctx.createStereoPanner();
      gain.gain.value = muted ? 0 : vol;
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(this.masterGain);
      this.trackNodes[trackId] = { gain, panner, vol, pan, muted };
    }
    return this.trackNodes[trackId];
  }

  updateTrackBus(trackId, { vol, pan, muted }) {
    const bus = this.getTrackBus(trackId);
    if (vol !== undefined) bus.vol = vol;
    if (pan !== undefined) bus.pan = pan;
    if (muted !== undefined) bus.muted = muted;
    bus.gain.gain.setTargetAtTime(bus.muted ? 0 : bus.vol, this.ctx.currentTime, 0.015);
    bus.panner.pan.setTargetAtTime(bus.pan, this.ctx.currentTime, 0.015);
  }

  // --- ZERO-LAG DRUM & Y2K SYNTHESIS ---
  triggerDrum(type, time = null) {
    this.init();
    const t = time || this.ctx.currentTime;
    const bus = this.getTrackBus('track-drums');

    if (type === 'kick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      gain.gain.setValueAtTime(1.0, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(bus.gain);
      osc.start(t);
      osc.stop(t + 0.29);
    } else if (type === 'snare') {
      // Noise burst + body tone
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.18);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 900;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.75, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(bus.gain);
      noise.start(t);

      const osc = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(85, t + 0.09);
      oGain.gain.setValueAtTime(0.5, t);
      oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(oGain);
      oGain.connect(bus.gain);
      osc.start(t);
      osc.stop(t + 0.11);
    } else if (type === 'hat') {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.06);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      noise.connect(hp);
      hp.connect(gain);
      gain.connect(bus.gain);
      noise.start(t);
    } else if (type === 'sub808') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(68, t);
      osc.frequency.exponentialRampToValueAtTime(41.2, t + 0.45);
      gain.gain.setValueAtTime(0.95, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(bus.gain);
      osc.start(t);
      osc.stop(t + 0.66);
    } else if (type === 'synth') {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = this.synthSettings.waveform;
      osc.frequency.setValueAtTime(this.synthSettings.frequency, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.synthSettings.cutoff, t);
      filter.frequency.exponentialRampToValueAtTime(300, t + 0.25);

      gain.gain.setValueAtTime(0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus.gain);
      osc.start(t);
      osc.stop(t + 0.29);
    }
  }

  triggerMetronome(step, time) {
    if (!this.metronomeOn || step % 4 !== 0) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(step % 16 === 0 ? 1200 : 800, time);
    gain.gain.setValueAtTime(0.25, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.045);
  }
  // --- VOCAL BOOTH & ONE-CLICK FX CHAINS ---
  async enableMicrophone() {
    this.init();
    if (this.micStream) return true;

    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      this.micSource = this.ctx.createMediaStreamSource(this.micStream);
      this.micAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;

      this.vocalInputGain = this.ctx.createGain();
      this.vocalInputGain.gain.value = 1.0;

      this.vocalHighPass = this.ctx.createBiquadFilter();
      this.vocalHighPass.type = 'highpass';
      this.vocalHighPass.frequency.value = 85;

      this.vocalEQ = this.ctx.createBiquadFilter();
      this.vocalEQ.type = 'highshelf';
      this.vocalEQ.frequency.value = 4500;
      this.vocalEQ.gain.value = 4;

      this.vocalComp = this.ctx.createDynamicsCompressor();
      this.vocalComp.threshold.value = -20;
      this.vocalComp.ratio.value = 6;
      this.vocalComp.attack.value = 0.005;
      this.vocalComp.release.value = 0.12;

      this.vocalDelay = this.ctx.createDelay(1.0);
      this.vocalDelay.delayTime.value = 0.28;
      this.vocalDelayGain = this.ctx.createGain();
      this.vocalDelayGain.gain.value = 0.1;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.25;
      this.vocalDelay.connect(delayFeedback);
      delayFeedback.connect(this.vocalDelay);

      this.vocalReverb = this.ctx.createConvolver();
      this.vocalReverb.buffer = this._createReverbImpulse(1.4, 2.5);
      this.vocalReverbGain = this.ctx.createGain();
      this.vocalReverbGain.gain.value = 0.18;

      this.vocalMonitorGain = this.ctx.createGain();
      this.vocalMonitorGain.gain.value = 0.0;

      this.vocalRecordDest = this.ctx.createMediaStreamDestination();

      this.micSource.connect(this.micAnalyser);
      this.micSource.connect(this.vocalInputGain);
      this.vocalInputGain.connect(this.vocalHighPass);
      this.vocalHighPass.connect(this.vocalEQ);
      this.vocalEQ.connect(this.vocalComp);

      this.vocalComp.connect(this.vocalMonitorGain);
      this.vocalComp.connect(this.vocalRecordDest);

      this.vocalComp.connect(this.vocalDelay);
      this.vocalDelay.connect(this.vocalDelayGain);
      this.vocalDelayGain.connect(this.vocalMonitorGain);
      this.vocalDelayGain.connect(this.vocalRecordDest);

      this.vocalComp.connect(this.vocalReverb);
      this.vocalReverb.connect(this.vocalReverbGain);
      this.vocalReverbGain.connect(this.vocalMonitorGain);
      this.vocalReverbGain.connect(this.vocalRecordDest);

      this.vocalMonitorGain.connect(this.masterGain);
      return true;
    } catch (err) {
      console.error('Mic access denied:', err);
      return false;
    }
  }

  _createReverbImpulse(duration, decay) {
    const length = Math.floor(this.ctx.sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }
  setVocalPreset(preset) {
    if (!this.vocalEQ) return;
    if (preset === 'raw') {
      this.vocalHighPass.type = 'highpass';
      this.vocalHighPass.frequency.value = 80;
      this.vocalEQ.type = 'highshelf';
      this.vocalEQ.frequency.value = 5000;
      this.vocalEQ.gain.value = 0;
      this.vocalComp.ratio.value = 2;
      this.vocalReverbGain.gain.value = 0;
      this.vocalDelayGain.gain.value = 0;
    } else if (preset === 'rap') {
      this.vocalHighPass.type = 'highpass';
      this.vocalHighPass.frequency.value = 100;
      this.vocalEQ.type = 'highshelf';
      this.vocalEQ.frequency.value = 4500;
      this.vocalEQ.gain.value = 5;
      this.vocalComp.ratio.value = 7;
      this.vocalReverbGain.gain.value = 0.14;
      this.vocalDelayGain.gain.value = 0.08;
    } else if (preset === 'melodic') {
      this.vocalHighPass.type = 'highpass';
      this.vocalHighPass.frequency.value = 90;
      this.vocalEQ.type = 'highshelf';
      this.vocalEQ.frequency.value = 6000;
      this.vocalEQ.gain.value = 6;
      this.vocalComp.ratio.value = 5;
      this.vocalReverbGain.gain.value = 0.36;
      this.vocalDelayGain.gain.value = 0.22;
    } else if (preset === 'lofi') {
      this.vocalHighPass.type = 'bandpass';
      this.vocalHighPass.frequency.value = 1200;
      this.vocalEQ.gain.value = -4;
      this.vocalComp.ratio.value = 10;
      this.vocalReverbGain.gain.value = 0.1;
      this.vocalDelayGain.gain.value = 0.15;
    }
  }

  updateVocalFX({ eq, comp, reverb, delay }) {
    if (!this.vocalEQ) return;
    if (eq !== undefined) this.vocalEQ.gain.value = parseFloat(eq);
    if (comp !== undefined) this.vocalComp.ratio.value = parseFloat(comp);
    if (reverb !== undefined) this.vocalReverbGain.gain.value = parseFloat(reverb);
    if (delay !== undefined) this.vocalDelayGain.gain.value = parseFloat(delay);
  }

  setLiveMonitor(enabled) {
    if (!this.vocalMonitorGain) return;
    this.vocalMonitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0, this.ctx.currentTime, 0.02);
  }

  getMicLevel() {
    if (!this.micAnalyser) return 0;
    const data = new Uint8Array(this.micAnalyser.frequencyBinCount);
    this.micAnalyser.getByteTimeDomainData(data);
    let max = 0;
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i] - 128) / 128;
      if (v > max) max = v;
    }
    return Math.min(100, Math.round(max * 180));
  }

  async startRecording(onComplete) {
    const ready = await this.enableMicrophone();
    if (!ready) return false;

    this.recordedChunks = [];
    this.recordStartBar = Math.floor(this.currentStep / 16);
    this.mediaRecorder = new MediaRecorder(this.vocalRecordDest.stream);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordedChunks.push(e.data);
    };

    this.mediaRecorder.onstop = async () => {
      const blob = new Blob(this.recordedChunks, { type: 'audio/webm' });
      const arrayBuffer = await blob.arrayBuffer();
      const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
      if (onComplete) onComplete(audioBuffer, this.recordStartBar);
    };

    this.mediaRecorder.start();
    this.isRecording = true;
    return true;
  }

  stopRecording() {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
    }
  }

  startPlayback(projectState) {
    this.init();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.nextNoteTime = this.ctx.currentTime + 0.03;

    this.scheduleTimelineClips(projectState);

    const scheduler = () => {
      while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
        this._scheduleStep(this.currentStep, this.nextNoteTime, projectState);
        const secondsPerStep = 60.0 / this.bpm / 4.0;
        this.nextNoteTime += secondsPerStep;
        this.currentStep++;

        if (this.currentStep >= this.totalSteps) {
          if (this.isLooping) {
            this.currentStep = 0;
            this.stopAudioSources();
            this.scheduleTimelineClips(projectState);
          } else {
            this.stopPlayback();
            return;
          }
        }
      }
      this.timerID = setTimeout(scheduler, this.lookahead);
    };
    scheduler();
  }

  _scheduleStep(step, time, projectState) {
    this.triggerMetronome(step, time);

    const barIndex = Math.floor(step / 16);
    const stepInBar = step % 16;

    const hasPatternClip = projectState.clips.some(
      (c) => c.type === 'pattern' && barIndex >= c.startBar && barIndex < c.startBar + c.lengthBars
    );

    const anyPatternOnTimeline = projectState.clips.some((c) => c.type === 'pattern');
    if (hasPatternClip || !anyPatternOnTimeline) {
      const drumTrack = projectState.tracks.find((t) => t.id === 'track-drums');
      const isAnySolo = projectState.tracks.some((t) => t.solo);
      const drumAudible = drumTrack && !drumTrack.muted && (!isAnySolo || drumTrack.solo);

      if (drumAudible) {
        ['kick', 'snare', 'hat', 'sub808', 'synth'].forEach((ch) => {
          if (this.pattern[ch][stepInBar] === 1) {
            this.triggerDrum(ch, time);
          }
        });
      }
    }

    if (this.onStepCallback) {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      setTimeout(() => this.onStepCallback(step), delayMs);
    }
  }
}
