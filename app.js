/**
 * sleepinthestudio - Main UI Controller, Timeline, Snippet Studio & WebRTC Co-Editing
 */
const engine = new SleepAudioEngine();

const state = {
  projectName: 'Untitled_Session.sits',
  activeTool: 'pencil', // pencil | slice | erase
  tracks: [
    { id: 'track-drums', name: 'Pattern / Drums', vol: 0.85, pan: 0, muted: false, solo: false },
    { id: 'track-beat', name: 'Beat / Instrumental', vol: 0.85, pan: 0, muted: false, solo: false },
    { id: 'track-vox1', name: 'Lead Vocals', vol: 0.9, pan: 0, muted: false, solo: false },
    { id: 'track-vox2', name: 'Ad-Libs / Dubs', vol: 0.75, pan: 0.15, muted: false, solo: false }
  ],
  clips: [
    { id: 'clip-init-1', trackId: 'track-drums', type: 'pattern', label: 'Trap Pattern 1', startBar: 0, lengthBars: 4 }
  ],
  peerConnection: null,
  dataChannel: null
};

// Register PWA Service Worker for instant loading & offline support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Build complete Y2K / MS Paint / FL Studio UI cleanly inside #app-root
function mountStudioUI() {
  const root = document.getElementById('app-root');
  root.innerHTML = [
    '<div id="app-window" class="win-frame">',
    '  <header class="win-titlebar">',
    '    <div class="title-left">',
    '      <span class="app-icon">💿</span>',
    '      <span id="window-title" class="app-title">sleepinthestudio.exe — [Untitled_Session.sits]</span>',
    '      <span id="status-badge" class="led-badge">ENGINE READY (32-BIT FLOAT)</span>',
    '    </div>',
    '    <div class="title-controls">',
    '      <button id="btn-coop" class="win-btn accent-btn">🌐 Co-Edit Room</button>',
    '      <button id="btn-snippet" class="win-btn accent-btn">🎬 Snippet Studio</button>',
    '      <button id="btn-help" class="win-btn">?</button>',
    '    </div>',
    '  </header>',

    '  <nav class="win-menubar">',
    '    <div class="menu-group">',
    '      <button id="btn-new-proj" class="menu-item">New</button>',
    '      <button id="btn-save-sits" class="menu-item">Save .SITS</button>',
    '      <button id="btn-load-sits" class="menu-item">Open .SITS</button>',
    '      <input type="file" id="input-load-sits" accept=".sits,.json" hidden />',
    '      <span>|</span>',
    '      <button id="btn-import-audio" class="menu-item highlight-menu">📂 Import Beat / Audio</button>',
    '      <input type="file" id="input-import-audio" accept="audio/*" multiple hidden />',
    '      <button id="btn-export-wav" class="menu-item highlight-menu">💾 Export Master WAV</button>',
    '    </div>',
    '    <div class="menu-right">',
    '      <span id="cpu-meter" class="lcd-mini">DSP: LOW | CHROMEBOOK OPTIMIZED</span>',
    '    </div>',
    '  </nav>',

    '  <section class="toolbar-strip">',
    '    <div class="win-panel">',
    '      <button id="btn-play" class="led-btn play-btn" title="Play / Pause (Space)">▶ PLAY</button>',
    '      <button id="btn-stop" class="led-btn stop-btn" title="Stop">■ STOP</button>',
    '      <button id="btn-record" class="led-btn rec-btn" title="Record Vocals (R)">● REC</button>',
    '      <button id="btn-loop" class="led-btn loop-btn active" title="Loop">🔁 LOOP</button>',
    '      <button id="btn-metro" class="led-btn metro-btn" title="Metronome (M)">⏱ CLICK</button>',
    '    </div>',

    '    <div class="lcd-screen">',
    '      <div class="lcd-block">',
    '        <span class="lcd-label">BAR : BEAT : STEP</span>',
    '        <span id="lcd-time" class="lcd-digits">001 : 01 : 01</span>',
    '      </div>',
    '      <div class="lcd-block">',
    '        <span class="lcd-label">TEMPO (BPM)</span>',
    '        <input type="number" id="input-bpm" class="lcd-input" value="140" min="50" max="240" />',
    '      </div>',
    '      <div class="lcd-block">',
    '        <span class="lcd-label">COUNT-IN</span>',
    '        <select id="select-countin" class="lcd-select">',
    '          <option value="0">OFF</option>',
    '          <option value="1" selected>1 BAR</option>',
    '        </select>',
    '      </div>',
    '    </div>',

    '    <div class="win-panel">',
    '      <span class="panel-tag">TOOLS:</span>',
    '      <button class="tool-btn active" data-tool="pencil" title="Draw / Place Clips (B)">✏️ Draw</button>',
    '      <button class="tool-btn" data-tool="slice" title="Razor Slice Clip (C)">✂️ Slice</button>',
    '      <button class="tool-btn" data-tool="erase" title="Erase Clip (E)">🧽 Erase</button>',
    '      <button id="btn-add-pattern" class="tool-btn special-tool">🎨 Paint Beat</button>',
    '    </div>',

    '    <div class="win-panel">',
    '      <label class="panel-tag">MASTER</label>',
    '      <input type="range" id="master-vol" min="0" max="1.2" step="0.01" value="0.9" />',
    '      <label><input type="checkbox" id="chk-limiter" checked /> LIMITER</label>',
    '    </div>',
    '  </section>'
  ].join('\n');
    '  <main class="studio-workspace">',
    '    <aside class="left-rack">',
    '      <div class="win-subwindow">',
    '        <div class="sub-titlebar">',
    '          <span>🥁 CHANNEL RACK (16-STEP BEAT MAKER)</span>',
    '          <div>',
    '            <button id="btn-clear-seq" class="mini-win-btn">Clear</button>',
    '            <button id="btn-demo-beat" class="mini-win-btn">Trap Beat</button>',
    '          </div>',
    '        </div>',
    '        <div id="step-sequencer" class="sequencer-container"></div>',
    '        <div class="synth-bar">',
    '          <span class="panel-tag">🎹 SYNTH:</span>',
    '          <select id="synth-wave" class="win-select">',
    '            <option value="sawtooth">Super Saw</option>',
    '            <option value="square">8-Bit Square</option>',
    '            <option value="triangle" selected>Pluck Triangle</option>',
    '            <option value="sine">Sub Sine</option>',
    '          </select>',
    '          <select id="synth-note" class="win-select">',
    '            <option value="130.81">C3</option>',
    '            <option value="146.83">D3</option>',
    '            <option value="155.56">D#3</option>',
    '            <option value="174.61">F3</option>',
    '            <option value="196.00">G3</option>',
    '            <option value="207.65">G#3</option>',
    '            <option value="261.63" selected>C4</option>',
    '            <option value="311.13">D#4</option>',
    '            <option value="392.00">G4</option>',
    '          </select>',
    '          <input type="range" id="synth-cutoff" min="200" max="8000" value="3200" title="Filter Cutoff" />',
    '        </div>',
    '      </div>',

    '      <div class="win-subwindow">',
    '        <div class="sub-titlebar">',
    '          <span>🎙️ VOCAL BOOTH & STUDIO FX CHAIN</span>',
    '          <button id="btn-arm-mic" class="mini-win-btn arm-btn">🎤 Enable Mic</button>',
    '        </div>',
    '        <div class="vocal-controls">',
    '          <div class="vocal-row">',
    '            <span class="panel-tag">PRESET:</span>',
    '            <select id="vocal-preset" class="win-select full-w">',
    '              <option value="raw">Raw Clean (Dry + High-Pass)</option>',
    '              <option value="rap" selected>Rap Lead (Crisp EQ + Punch Comp + Room)</option>',
    '              <option value="melodic">Melodic / R&B (Airy EQ + Hall + Delay)</option>',
    '              <option value="lofi">Y2K Telephone / Radio Filter</option>',
    '            </select>',
    '          </div>',
    '          <div class="vocal-row">',
    '            <label><input type="checkbox" id="chk-monitor" /> Live Monitor (Headphones)</label>',
    '            <div class="meter-wrapper">',
    '              <span>IN:</span>',
    '              <div class="vu-bar"><div id="mic-vu-fill" class="vu-fill"></div></div>',
    '            </div>',
    '          </div>',
    '          <div class="fx-knobs-row">',
    '            <div class="fx-param"><span>Air EQ</span><input type="range" id="fx-eq" min="-6" max="12" value="4" /></div>',
    '            <div class="fx-param"><span>Comp</span><input type="range" id="fx-comp" min="1" max="12" value="6" /></div>',
    '            <div class="fx-param"><span>Reverb</span><input type="range" id="fx-reverb" min="0" max="0.8" step="0.02" value="0.18" /></div>',
    '            <div class="fx-param"><span>Delay</span><input type="range" id="fx-delay" min="0" max="0.6" step="0.02" value="0.1" /></div>',
    '          </div>',
    '        </div>',
    '      </div>',
    '    </aside>',

    '    <section class="right-stage">',
    '      <div class="win-subwindow timeline-window">',
    '        <div class="sub-titlebar">',
    '          <span>🎞️ PLAYLIST TIMELINE (16 BARS)</span>',
    '          <div>',
    '            <span class="hint-text">Drag & drop MP3/WAV or click lanes with Draw tool</span>',
    '            <button id="btn-add-track" class="mini-win-btn">+ Track</button>',
    '          </div>',
    '        </div>',
    '        <div class="timeline-wrapper" id="drop-zone">',
    '          <div class="track-headers" id="track-headers"></div>',
    '          <div class="timeline-grid-scroll" id="timeline-scroll">',
    '            <div class="bar-ruler" id="bar-ruler"></div>',
    '            <div class="timeline-lanes" id="timeline-lanes">',
    '              <div id="playhead" class="playhead"></div>',
    '            </div>',
    '          </div>',
    '        </div>',
    '      </div>',

    '      <div class="win-subwindow mixer-window">',
    '        <div class="sub-titlebar">',
    '          <span>🎚️ STUDIO MIXER CONSOLE</span>',
    '          <span class="hint-text">32-Bit Float Summing</span>',
    '        </div>',
    '        <div class="mixer-strips" id="mixer-strips"></div>',
    '      </div>',
    '    </section>',
    '  </main>',
    '</div>',

    '<div id="modal-snippet" class="win-modal hidden">',
    '  <div class="win-modal-box">',
    '    <div class="win-titlebar"><span>🎬 SNIPPET STUDIO</span><button class="win-btn close-modal" data-target="modal-snippet">✕</button></div>',
    '    <div class="modal-body">',
    '      <div class="snippet-grid">',
    '        <canvas id="snippet-canvas" width="320" height="320"></canvas>',
    '        <div class="snippet-settings">',
    '          <label>Snippet Title:</label>',
    '          <input type="text" id="snippet-title" class="win-input" value="sleepinthestudio - unreleased snippet" />',
    '          <div class="row-2">',
    '            <div><label>Start Bar:</label><input type="number" id="snippet-start" class="win-input full-w" value="1" min="1" max="15" /></div>',
    '            <div><label>Length (Bars):</label><input type="number" id="snippet-bars" class="win-input full-w" value="4" min="1" max="8" /></div>',
    '          </div>',
    '          <label>Visualizer Style:</label>',
    '          <select id="snippet-theme" class="win-select">',
    '            <option value="bars">Classic Winamp / FL Bars</option>',
    '            <option value="osc">CRT Green Oscilloscope</option>',
    '            <option value="paint">MS Paint Retro Pop</option>',
    '          </select>',
    '          <button id="btn-render-snippet" class="win-btn accent-btn">● RECORD & DOWNLOAD VIDEO (.WEBM)</button>',
    '          <span id="snippet-status" class="status-note">Ready to record snippet</span>',
    '        </div>',
    '      </div>',
    '    </div>',
    '  </div>',
    '</div>',

    '<div id="modal-coop" class="win-modal hidden">',
    '  <div class="win-modal-box">',
    '    <div class="win-titlebar"><span>🌐 LIVE CO-EDIT ROOM (P2P)</span><button class="win-btn close-modal" data-target="modal-coop">✕</button></div>',
    '    <div class="modal-body">',
    '      <div class="coop-columns">',
    '        <div class="coop-card">',
    '          <h4>1. Host Session</h4>',
    '          <button id="btn-coop-host" class="win-btn">Generate Host Code</button>',
    '          <textarea id="coop-offer-out" class="win-textarea" readonly placeholder="Host code..."></textarea>',
    '          <textarea id="coop-answer-in" class="win-textarea" placeholder="Paste friend reply code..."></textarea>',
    '          <button id="btn-coop-connect" class="win-btn accent-btn">Connect</button>',
    '        </div>',
    '        <div class="coop-card">',
    '          <h4>2. Join Session</h4>',
    '          <textarea id="coop-offer-in" class="win-textarea" placeholder="Paste host code..."></textarea>',
    '          <button id="btn-coop-join" class="win-btn">Generate Reply Code</button>',
    '          <textarea id="coop-answer-out" class="win-textarea" readonly placeholder="Copy reply code to host..."></textarea>',
    '        </div>',
    '      </div>',
    '      <div id="coop-status" class="status-banner">Status: Solo Mode (Offline)</div>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('\n');
}
// --- RENDER 16-STEP SEQUENCER ---
function renderSequencer() {
  const container = document.getElementById('step-sequencer');
  container.innerHTML = '';
  const channels = [
    { key: 'kick', label: 'Kick' },
    { key: 'snare', label: 'Snare / Clap' },
    { key: 'hat', label: 'Hi-Hat' },
    { key: 'sub808', label: '808 Bass' },
    { key: 'synth', label: 'Y2K Synth' }
  ];

  channels.forEach((ch) => {
    const row = document.createElement('div');
    row.className = 'seq-row';

    const labelBtn = document.createElement('button');
    labelBtn.className = 'seq-label';
    labelBtn.textContent = ch.label;
    labelBtn.onclick = () => engine.triggerDrum(ch.key);
    row.appendChild(labelBtn);

    const stepsWrap = document.createElement('div');
    stepsWrap.className = 'seq-steps';

    for (let i = 0; i < 16; i++) {
      const pad = document.createElement('div');
      pad.className = 'step-pad' + (engine.pattern[ch.key][i] ? ' active' : '');
      pad.dataset.channel = ch.key;
      pad.dataset.step = i;

      pad.onclick = () => {
        engine.pattern[ch.key][i] = engine.pattern[ch.key][i] ? 0 : 1;
        pad.classList.toggle('active');
        if (engine.pattern[ch.key][i]) engine.triggerDrum(ch.key);
        broadcastCoop({ type: 'pattern', channel: ch.key, step: i, val: engine.pattern[ch.key][i] });
      };
      stepsWrap.appendChild(pad);
    }

    row.appendChild(stepsWrap);
    container.appendChild(row);
  });
}

// --- RENDER MULTI-TRACK TIMELINE ---
function renderTimeline() {
  const headersEl = document.getElementById('track-headers');
  const lanesEl = document.getElementById('timeline-lanes');
  const rulerEl = document.getElementById('bar-ruler');

  // Render 16-bar ruler
  rulerEl.innerHTML = '';
  for (let b = 1; b <= 16; b++) {
    const cell = document.createElement('div');
    cell.className = 'bar-cell';
    cell.textContent = 'BAR ' + b;
    cell.onclick = () => {
      engine.currentStep = (b - 1) * 16;
      updatePlayheadUI(engine.currentStep);
      if (engine.isPlaying) engine.scheduleTimelineClips(state);
    };
    rulerEl.appendChild(cell);
  }

  headersEl.innerHTML = '';
  // Keep playhead element intact while clearing lanes
  const playhead = document.getElementById('playhead');
  lanesEl.innerHTML = '';
  if (playhead) lanesEl.appendChild(playhead);

  state.tracks.forEach((track) => {
    // Track Header
    const hItem = document.createElement('div');
    hItem.className = 'track-header-item';
    hItem.innerHTML = [
      '<div class="track-header-top">',
      '  <span>' + track.name + '</span>',
      '</div>',
      '<div class="track-ms">',
      '  <button class="ms-btn ' + (track.muted ? 'muted' : '') + '" data-action="mute">M</button>',
      '  <button class="ms-btn ' + (track.solo ? 'soloed' : '') + '" data-action="solo">S</button>',
      '</div>'
    ].join('');

    hItem.querySelector('[data-action="mute"]').onclick = () => {
      track.muted = !track.muted;
      engine.updateTrackBus(track.id, { muted: track.muted });
      if (engine.isPlaying) engine.scheduleTimelineClips(state);
      renderTimeline();
      renderMixer();
    };

    hItem.querySelector('[data-action="solo"]').onclick = () => {
      track.solo = !track.solo;
      if (engine.isPlaying) engine.scheduleTimelineClips(state);
      renderTimeline();
      renderMixer();
    };

    headersEl.appendChild(hItem);

    // Track Lane
    const lane = document.createElement('div');
    lane.className = 'track-lane';
    lane.dataset.trackId = track.id;

    // Click empty lane with Draw tool to place a 4-bar beat pattern
    lane.onclick = (e) => {
      if (e.target !== lane || state.activeTool !== 'pencil') return;
      const rect = lane.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const bar = Math.floor(clickX / 80);
      if (track.id === 'track-drums') {
        state.clips.push({
          id: 'clip-' + Date.now(),
          trackId: track.id,
          type: 'pattern',
          label: 'Beat Pattern',
          startBar: bar,
          lengthBars: Math.min(4, 16 - bar)
        });
        renderTimeline();
      }
    };

    // Render Clips on this Track
    state.clips
      .filter((c) => c.trackId === track.id)
      .forEach((clip) => {
        const clipEl = document.createElement('div');
        clipEl.className = 'timeline-clip clip-' + clip.type;
        clipEl.style.left = clip.startBar * 80 + 'px';
        clipEl.style.width = clip.lengthBars * 80 + 'px';
        clipEl.textContent = clip.label;

        clipEl.onclick = (e) => {
          e.stopPropagation();
          if (state.activeTool === 'erase') {
            state.clips = state.clips.filter((c) => c.id !== clip.id);
            if (engine.isPlaying) engine.scheduleTimelineClips(state);
            renderTimeline();
          } else if (state.activeTool === 'slice') {
            const rect = clipEl.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            const splitBars = Math.max(1, Math.round(relX / 80));
            if (splitBars < clip.lengthBars) {
              const secPerBar = (60.0 / engine.bpm) * 4;
              const rightClip = {
                ...clip,
                id: 'clip-' + Date.now(),
                startBar: clip.startBar + splitBars,
                lengthBars: clip.lengthBars - splitBars,
                offsetSec: (clip.offsetSec || 0) + splitBars * secPerBar
              };
              clip.lengthBars = splitBars;
              state.clips.push(rightClip);
              if (engine.isPlaying) engine.scheduleTimelineClips(state);
              renderTimeline();
            }
          }
        };

        lane.appendChild(clipEl);
      });

    lanesEl.appendChild(lane);
  });
}

// --- RENDER STUDIO MIXER CONSOLE ---
function renderMixer() {
  const strips = document.getElementById('mixer-strips');
  strips.innerHTML = '';

  state.tracks.forEach((track) => {
    const ch = document.createElement('div');
    ch.className = 'mixer-channel';
    ch.innerHTML = [
      '<strong>' + track.name.split(' ')[0] + '</strong>',
      '<input type="range" class="mixer-fader" min="0" max="1.2" step="0.02" value="' + track.vol + '" />',
      '<input type="range" min="-1" max="1" step="0.05" value="' + track.pan + '" style="width:54px" title="Pan L/R" />',
      '<span>' + Math.round(track.vol * 100) + '%</span>'
    ].join('');

    const sliders = ch.querySelectorAll('input');
    sliders[0].oninput = (e) => {
      track.vol = parseFloat(e.target.value);
      engine.updateTrackBus(track.id, { vol: track.vol });
      ch.querySelector('span').textContent = Math.round(track.vol * 100) + '%';
    };
    sliders[1].oninput = (e) => {
      track.pan = parseFloat(e.target.value);
      engine.updateTrackBus(track.id, { pan: track.pan });
    };

    strips.appendChild(ch);
  });
}

function updatePlayheadUI(step) {
  const playhead = document.getElementById('playhead');
  if (playhead) playhead.style.left = (step / 16) * 80 + 'px';

  const bar = Math.floor(step / 16) + 1;
  const beat = Math.floor((step % 16) / 4) + 1;
  const sub = (step % 4) + 1;
  const pad = (n) => String(n).padStart(2, '0');
  const lcd = document.getElementById('lcd-time');
  if (lcd) lcd.textContent = String(bar).padStart(3, '0') + ' : ' + pad(beat) + ' : ' + pad(sub);

  document.querySelectorAll('.step-pad').forEach((el) => {
    el.classList.toggle('playing', Number(el.dataset.step) === step % 16 && engine.isPlaying);
  });
}
// --- TRANSPORT, RECORDING & FILE OPERATIONS ---
function wireTransportAndControls() {
  engine.onStepCallback = (step) => updatePlayheadUI(step);

  const btnPlay = document.getElementById('btn-play');
  const btnStop = document.getElementById('btn-stop');
  const btnRec = document.getElementById('btn-record');
  const btnLoop = document.getElementById('btn-loop');
  const btnMetro = document.getElementById('btn-metro');

  btnPlay.onclick = () => {
    if (engine.isPlaying) {
      engine.stopPlayback(false);
      btnPlay.classList.remove('active');
      btnPlay.textContent = '▶ PLAY';
      broadcastCoop({ type: 'transport', action: 'pause' });
    } else {
      engine.startPlayback(state);
      btnPlay.classList.add('active');
      btnPlay.textContent = '⏸ PAUSE';
      broadcastCoop({ type: 'transport', action: 'play', step: engine.currentStep });
    }
  };

  btnStop.onclick = () => {
    engine.stopPlayback(true);
    btnPlay.classList.remove('active');
    btnPlay.textContent = '▶ PLAY';
    btnRec.classList.remove('active');
    broadcastCoop({ type: 'transport', action: 'stop' });
  };

  btnLoop.onclick = () => {
    engine.isLooping = !engine.isLooping;
    btnLoop.classList.toggle('active', engine.isLooping);
  };

  btnMetro.onclick = () => {
    engine.metronomeOn = !engine.metronomeOn;
    btnMetro.classList.toggle('active', engine.metronomeOn);
  };

  document.getElementById('input-bpm').onchange = (e) => {
    engine.bpm = Math.max(50, Math.min(240, Number(e.target.value) || 140));
    broadcastCoop({ type: 'bpm', bpm: engine.bpm });
  };

  document.getElementById('master-vol').oninput = (e) => {
    engine.setMasterVolume(e.target.value);
  };

  document.getElementById('chk-limiter').onchange = (e) => {
    engine.toggleLimiter(e.target.checked);
  };

  // Vocal Recording with Optional 1-Bar Count-In
  btnRec.onclick = async () => {
    if (engine.isRecording) {
      engine.stopRecording();
      btnRec.classList.remove('active');
      return;
    }

    const ready = await engine.enableMicrophone();
    if (!ready) {
      alert('Microphone permission denied. Please allow mic access in Chrome.');
      return;
    }

    const countInBars = Number(document.getElementById('select-countin').value);
    const badge = document.getElementById('status-badge');

    const beginCapture = async () => {
      btnRec.classList.add('active');
      badge.textContent = '● RECORDING VOCALS...';
      if (!engine.isPlaying) {
        engine.startPlayback(state);
        btnPlay.classList.add('active');
        btnPlay.textContent = '⏸ PAUSE';
      }
      await engine.startRecording((audioBuffer, startBar) => {
        badge.textContent = 'ENGINE READY (32-BIT FLOAT)';
        const secPerBar = (60.0 / engine.bpm) * 4;
        const barsLen = Math.max(1, Math.ceil(audioBuffer.duration / secPerBar));
        state.clips.push({
          id: 'vox-' + Date.now(),
          trackId: 'track-vox1',
          type: 'vocal',
          label: 'Vocal Take ' + (state.clips.filter((c) => c.type === 'vocal').length + 1),
          startBar: startBar,
          lengthBars: Math.min(barsLen, 16 - startBar),
          audioBuffer: audioBuffer,
          offsetSec: 0
        });
        renderTimeline();
      });
    };

    if (countInBars > 0 && !engine.isPlaying) {
      badge.textContent = 'COUNT-IN (4 BEATS)...';
      engine.init();
      const beatSec = 60.0 / engine.bpm;
      for (let i = 0; i < 4; i++) {
        const osc = engine.ctx.createOscillator();
        const g = engine.ctx.createGain();
        osc.frequency.value = i === 0 ? 1200 : 850;
        g.gain.setValueAtTime(0.3, engine.ctx.currentTime + i * beatSec);
        g.gain.exponentialRampToValueAtTime(0.001, engine.ctx.currentTime + i * beatSec + 0.05);
        osc.connect(g);
        g.connect(engine.masterGain);
        osc.start(engine.ctx.currentTime + i * beatSec);
        osc.stop(engine.ctx.currentTime + i * beatSec + 0.06);
      }
      setTimeout(beginCapture, beatSec * 4 * 1000);
    } else {
      beginCapture();
    }
  };

  // Vocal Booth & Synth Controls
  document.getElementById('btn-arm-mic').onclick = async (e) => {
    const ok = await engine.enableMicrophone();
    if (ok) {
      e.target.textContent = '🎤 Mic Live';
      e.target.classList.add('armed');
    }
  };

  document.getElementById('vocal-preset').onchange = (e) => engine.setVocalPreset(e.target.value);
  document.getElementById('chk-monitor').onchange = (e) => engine.setLiveMonitor(e.target.checked);
  document.getElementById('fx-eq').oninput = (e) => engine.updateVocalFX({ eq: e.target.value });
  document.getElementById('fx-comp').oninput = (e) => engine.updateVocalFX({ comp: e.target.value });
  document.getElementById('fx-reverb').oninput = (e) => engine.updateVocalFX({ reverb: e.target.value });
  document.getElementById('fx-delay').oninput = (e) => engine.updateVocalFX({ delay: e.target.value });

  document.getElementById('synth-wave').onchange = (e) => (engine.synthSettings.waveform = e.target.value);
  document.getElementById('synth-note').onchange = (e) => (engine.synthSettings.frequency = Number(e.target.value));
  document.getElementById('synth-cutoff').oninput = (e) => (engine.synthSettings.cutoff = Number(e.target.value));

  // MS Paint Tool Switcher
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeTool = btn.dataset.tool;
    };
  });

  document.getElementById('btn-add-pattern').onclick = () => {
    const startBar = Math.floor(engine.currentStep / 16);
    state.clips.push({
      id: 'pat-' + Date.now(),
      trackId: 'track-drums',
      type: 'pattern',
      label: 'Beat Pattern',
      startBar: startBar,
      lengthBars: Math.min(4, 16 - startBar)
    });
    renderTimeline();
  };

  document.getElementById('btn-add-track').onclick = () => {
    const num = state.tracks.length + 1;
    state.tracks.push({ id: 'track-' + Date.now(), name: 'Track ' + num, vol: 0.85, pan: 0, muted: false, solo: false });
    renderTimeline();
    renderMixer();
  };

  // Beat / Audio File Import (Button + Drag & Drop)
  const importInput = document.getElementById('input-import-audio');
  document.getElementById('btn-import-audio').onclick = () => importInput.click();
  importInput.onchange = (e) => handleAudioFiles(e.target.files);

  const dropZone = document.getElementById('drop-zone');
  dropZone.ondragover = (e) => e.preventDefault();
  dropZone.ondrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) handleAudioFiles(e.dataTransfer.files);
  };
}
async function handleAudioFiles(files) {
  for (const file of files) {
    const buffer = await engine.decodeAudioFile(file);
    const secPerBar = (60.0 / engine.bpm) * 4;
    const barsLen = Math.max(1, Math.ceil(buffer.duration / secPerBar));
    state.clips.push({
      id: 'aud-' + Date.now() + Math.random(),
      trackId: 'track-beat',
      type: 'audio',
      label: file.name.replace(/\.[^/.]+$/, ''),
      startBar: 0,
      lengthBars: Math.min(barsLen, 16),
      audioBuffer: buffer,
      offsetSec: 0
    });
  }
  renderTimeline();
}

// --- PROJECT SAVE/LOAD (.SITS), WAV EXPORT, SNIPPET STUDIO & WEBRTC ---
function wireModalsAndExport() {
  document.getElementById('btn-clear-seq').onclick = () => {
    Object.keys(engine.pattern).forEach((k) => engine.pattern[k].fill(0));
    renderSequencer();
  };

  document.getElementById('btn-demo-beat').onclick = () => {
    engine.pattern.kick = new Array(1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0);
    engine.pattern.snare = new Array(0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0);
    engine.pattern.hat = new Array(1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1);
    engine.pattern.sub808 = new Array(1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0);
    engine.pattern.synth = new Array(1,0,0,1, 0,0,1,0, 0,0,0,0, 1,0,0,0);
    renderSequencer();
  };

  document.getElementById('btn-save-sits').onclick = () => {
    const payload = {
      app: 'sleepinthestudio',
      bpm: engine.bpm,
      pattern: engine.pattern,
      synthSettings: engine.synthSettings,
      tracks: state.tracks,
      clips: state.clips.map(({ audioBuffer, ...rest }) => rest)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.projectName;
    a.click();
  };

  const loadInput = document.getElementById('input-load-sits');
  document.getElementById('btn-load-sits').onclick = () => loadInput.click();
  loadInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    engine.bpm = data.bpm || 140;
    document.getElementById('input-bpm').value = engine.bpm;
    if (data.pattern) engine.pattern = data.pattern;
    if (data.synthSettings) engine.synthSettings = data.synthSettings;
    if (data.tracks) state.tracks = data.tracks;
    if (data.clips) state.clips = data.clips;
    renderSequencer();
    renderTimeline();
    renderMixer();
  };

  document.getElementById('btn-new-proj').onclick = () => {
    if (confirm('Start a fresh session? Unsaved changes will clear.')) location.reload();
  };

  document.getElementById('btn-export-wav').onclick = async () => {
    const badge = document.getElementById('status-badge');
    badge.textContent = 'RENDERING MASTER WAV...';
    const wavBlob = await engine.exportMasterWAV(state, 16);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(wavBlob);
    a.download = 'sleepinthestudio_master.wav';
    a.click();
    badge.textContent = 'ENGINE READY (32-BIT FLOAT)';
  };

  document.getElementById('btn-snippet').onclick = () => document.getElementById('modal-snippet').classList.remove('hidden');
  document.getElementById('btn-coop').onclick = () => document.getElementById('modal-coop').classList.remove('hidden');
  document.getElementById('btn-help').onclick = () =>
    alert('SHORTCUTS:\nSpace = Play/Pause\nR = Record Vocals\nB = Draw Tool\nC = Slice Tool\nE = Erase Tool\nM = Metronome');

  document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.onclick = () => document.getElementById(btn.dataset.target).classList.add('hidden');
  });

  document.getElementById('btn-render-snippet').onclick = () => {
    engine.init();
    const canvas = document.getElementById('snippet-canvas');
    const ctx = canvas.getContext('2d');
    const title = document.getElementById('snippet-title').value || 'sleepinthestudio';
    const startBar = Math.max(1, Number(document.getElementById('snippet-start').value)) - 1;
    const lenBars = Math.max(1, Number(document.getElementById('snippet-bars').value));
    const theme = document.getElementById('snippet-theme').value;
    const statusEl = document.getElementById('snippet-status');

    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream(
      canvasStream.getVideoTracks().concat(engine.streamDest.stream.getAudioTracks())
    );

    const recorder = new MediaRecorder(combinedStream, { mimeType: 'video/webm' });
    const chunks = new Array();
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sleepinthestudio_snippet.webm';
      a.click();
      statusEl.textContent = 'Snippet downloaded!';
    };

    engine.stopPlayback(false);
    engine.currentStep = startBar * 16;
    engine.startPlayback(state);
    recorder.start();
    statusEl.textContent = 'Recording snippet video...';

    const freqData = new Uint8Array(engine.analyser.frequencyBinCount);
    const durationMs = lenBars * (60.0 / engine.bpm) * 4 * 1000;
    const endTime = performance.now() + durationMs;

    function drawFrame() {
      engine.analyser.getByteFrequencyData(freqData);
      ctx.fillStyle = theme === 'paint' ? '#008080' : '#0b0e11';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#0054E3';
      ctx.fillRect(10, 10, 300, 24);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('sleepinthestudio.exe', 18, 26);

      for (let i = 0; i < 32; i++) {
        const val = freqData[i] || 0;
        const h = (val / 255) * 160;
        ctx.fillStyle = theme === 'osc' ? '#00ff66' : i % 2 === 0 ? '#ff9900' : '#00e5ff';
        ctx.fillRect(16 + i * 9, 250 - h, 7, h);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Tahoma';
      ctx.fillText(title.slice(0, 36), 16, 290);

      if (performance.now() < endTime && engine.isPlaying) {
        requestAnimationFrame(drawFrame);
      } else {
        if (recorder.state === 'recording') recorder.stop();
        engine.stopPlayback(true);
      }
    }
    drawFrame();
  };

  const coopStatus = document.getElementById('coop-status');
  const setupDataChannel = (dc) => {
    state.dataChannel = dc;
    dc.onopen = () => (coopStatus.textContent = 'Status: CONNECTED LIVE (P2P ZERO-LAG)');
    dc.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'bpm') {
        engine.bpm = msg.bpm;
        document.getElementById('input-bpm').value = msg.bpm;
      } else if (msg.type === 'pattern') {
        engine.pattern[msg.channel][msg.step] = msg.val;
        renderSequencer();
      } else if (msg.type === 'transport') {
        if (msg.action === 'play') { engine.currentStep = msg.step || 0; engine.startPlayback(state); }
        if (msg.action === 'pause') engine.stopPlayback(false);
        if (msg.action === 'stop') engine.stopPlayback(true);
      }
    };
  };

  document.getElementById('btn-coop-host').onclick = async () => {
    const pc = new RTCPeerConnection({ iceServers: new Array({ urls: 'stun:https://google.com' }) });
    state.peerConnection = pc;
    setupDataChannel(pc.createDataChannel('sits-sync'));
    pc.onicecandidate = (e) => {
      if (!e.candidate) document.getElementById('coop-offer-out').value = JSON.stringify(pc.localDescription);
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
  };

  document.getElementById('btn-coop-connect').onclick = async () => {
    const ans = JSON.parse(document.getElementById('coop-answer-in').value);
    await state.peerConnection.setRemoteDescription(ans);
  };

  document.getElementById('btn-coop-join').onclick = async () => {
    const pc = new RTCPeerConnection({ iceServers: new Array({ urls: 'stun:https://google.com' }) });
    state.peerConnection = pc;
    pc.ondatachannel = (e) => setupDataChannel(e.channel);
    pc.onicecandidate = (e) => {
      if (!e.candidate) document.getElementById('coop-answer-out').value = JSON.stringify(pc.localDescription);
    };
    const offer = JSON.parse(document.getElementById('coop-offer-in').value);
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
  };

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('btn-play').click(); }
    if (e.key.toLowerCase() === 'r') document.getElementById('btn-record').click();
    if (e.key.toLowerCase() === 'b') document.querySelector('[data-tool="pencil"]').click();
    if (e.key.toLowerCase() === 'c') document.querySelector('[data-tool="slice"]').click();
    if (e.key.toLowerCase() === 'e') document.querySelector('[data-tool="erase"]').click();
    if (e.key.toLowerCase() === 'm') document.getElementById('btn-metro').click();
  });

  setInterval(() => {
    const vu = document.getElementById('mic-vu-fill');
    if (vu) vu.style.width = engine.getMicLevel() + '%';
  }, 60);
}

function broadcastCoop(data) {
  if (state.dataChannel && state.dataChannel.readyState === 'open') {
    state.dataChannel.send(JSON.stringify(data));
  }
}

// Boot sleepinthestudio
mountStudioUI();
renderSequencer();
renderTimeline();
renderMixer();
wireTransportAndControls();
wireModalsAndExport();

