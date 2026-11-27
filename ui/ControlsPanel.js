// ui/ControlsPanel.js
// Manages Training Controls, Key/Scale Selection, Multi-Interval Pills, Stepper Sliders, and Synth Lab

import { INTERVALS, KEY_TONICS, SCALE_TYPES } from "../theory/IntervalGenerator.js?v=35";

const HARMONIC_LABELS = [
  { title: "H1", desc: "Fundamental" },
  { title: "H2", desc: "Octave" },
  { title: "H3", desc: "Oct + 5th (+2¢)" },
  { title: "H4", desc: "2 Octaves" },
  { title: "H5", desc: "2 Oct + M3 (−14¢)" },
  { title: "H6", desc: "2 Oct + 5th (+2¢)" },
  { title: "H7", desc: "2 Oct + m7 (−31¢)" },
  { title: "H8", desc: "3 Octaves" },
  { title: "H9", desc: "3 Oct + M2 (+4¢)" },
  { title: "H10", desc: "3 Oct + M3 (−14¢)" },
  { title: "H11", desc: "3 Oct + ♯4 (+51¢)" },
  { title: "H12", desc: "3 Oct + 5th (+2¢)" },
];

const SYNTH_PRESETS = {
  warm: {
    harmonics: [1.0, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01],
    inharmonicity: 0.0,
    highDecayRate: 0.5,
  },
  sine: {
    harmonics: [1.0, 0, 0, 0, 0, 0, 0, 0],
    inharmonicity: 0.0,
    highDecayRate: 0.0,
  },
  clarinet: {
    harmonics: [1.0, 0.02, 0.75, 0.02, 0.5, 0.02, 0.3, 0.02],
    inharmonicity: 0.0,
    highDecayRate: 0.2,
  },
  stretched: {
    harmonics: [1.0, 0.6, 0.4, 0.3, 0.2, 0.15, 0.1, 0.08],
    inharmonicity: 0.0025,
    highDecayRate: 0.7,
  },
  bell: {
    harmonics: [0.8, 0.2, 0.9, 0.1, 0.7, 0.4, 0.6, 0.3],
    inharmonicity: 0.045,
    highDecayRate: 0.4,
  },
};

export class ControlsPanel {
  constructor(
    containerEl,
    synthEngine,
    { onNewExercise, onRepeat, onReveal, onModeChange, onTuningChange, onKeyChange } = {}
  ) {
    this.container = containerEl;
    this.synth = synthEngine;
    this.callbacks = {
      onNewExercise,
      onRepeat,
      onReveal,
      onModeChange,
      onTuningChange,
      onKeyChange,
    };

    this.state = {
      keyTonic: "C",
      scaleType: "major",
      allowedIntervals: new Set(INTERVALS.map((i) => i.id)),
      direction: "ascending",
      bpm: 90,
      metronomeClick: false,
      soundMode: "easy",
      tuning: "12-TET",
    };

    this._render();
    this._bindEvents();
  }

  getStaggerSeconds() {
    return 60 / this.state.bpm;
  }

  _getSnapshotState() {
    return {
      ...this.state,
      allowedIntervals: Array.from(this.state.allowedIntervals),
      stagger: this.getStaggerSeconds(),
    };
  }

  // --- SECTION A: HTML Template ---

  _render() {
    const keyOptions = [
      `<option value="random">Random Key (Tonic-Anchored)</option>`,
      ...KEY_TONICS.map(
        (k) => `<option value="${k}" ${k === "C" ? "selected" : ""}>Key of ${k}</option>`
      ),
      `<option value="chromatic">Fully Chromatic (Any Starting Note)</option>`,
    ].join("");

    const scaleOptions = SCALE_TYPES.map(
      (s) => `<option value="${s.id}">${s.label}</option>`
    ).join("");

    const intervalChips = INTERVALS.map(
      (int) => `
        <button type="button" class="interval-chip selected" data-id="${int.id}" title="${int.name}">
          ${int.name} (${int.id})
        </button>`
    ).join("");

    const harmonicSliders = this.synth.params.harmonics
      .map((val, idx) => {
        const meta = HARMONIC_LABELS[idx] || { title: `H${idx + 1}`, desc: `${idx + 1}×f₀` };
        return `
        <div class="harmonic-col slider-stepper" title="${meta.title}: ${meta.desc}">
          <button type="button" class="step-btn" data-step="up" aria-label="Increase ${meta.title}">+</button>
          <input type="range" class="harm-slider" data-index="${idx}"
                 min="0" max="1" step="0.05" value="${val}" />
          <button type="button" class="step-btn" data-step="down" aria-label="Decrease ${meta.title}">−</button>
          <span class="harm-title">${meta.title}</span>
          <span class="harm-desc">${meta.desc}</span>
        </div>`;
      })
      .join("");

    this.container.innerHTML = `
      <div class="panel-card">
        <div class="section-header">
          <h2>1. Exercise & Tempo Settings</h2>
          <div class="mode-toggle">
            <button type="button" id="mode-easy" class="active">Easy (Piano)</button>
            <button type="button" id="mode-hard">Hard (Synth Lab)</button>
          </div>
        </div>

        <div class="controls-grid">
          <label>
            <span>Key / Tonality</span>
            <div style="display: flex; gap: 6px;">
              <select id="key-select" style="flex: 1.3;">${keyOptions}</select>
              <select id="scale-select" style="flex: 0.9;">${scaleOptions}</select>
            </div>
          </label>

          <label>
            <span>Playback Order</span>
            <select id="direction-select">
              <option value="harmonic">Same Time (Harmonic)</option>
              <option value="ascending" selected>Lower → Higher (Tonic → Upper)</option>
              <option value="descending">Higher → Lower (Upper → Tonic)</option>
            </select>
          </label>

          <label>
            <span>Metronome Tempo: <strong id="bpm-val">${this.state.bpm}</strong> BPM</span>
            <div class="slider-stepper horizontal-stepper">
              <button type="button" class="step-btn" data-step="down" aria-label="Decrease BPM">−</button>
              <input id="bpm-slider" type="range" min="40" max="200" step="2" value="${this.state.bpm}" />
              <button type="button" class="step-btn" data-step="up" aria-label="Increase BPM">+</button>
            </div>
            <small class="checkbox-row">
              <input type="checkbox" id="click-toggle" /> Play 2-beat count-in click
            </small>
          </label>

          <!-- Multi-Select Interval Pool -->
          <div class="interval-filter-box">
            <div class="interval-filter-header">
              <span>Active Intervals (<strong id="active-count">${INTERVALS.length}</strong>/${INTERVALS.length})</span>
              <div class="filter-quick-btns">
                <button type="button" id="intervals-all" class="mini-btn">All</button>
                <button type="button" id="intervals-none" class="mini-btn">None</button>
              </div>
            </div>
            <div id="interval-chips" class="interval-chips">${intervalChips}</div>
          </div>
        </div>

        <div class="action-row">
          <button type="button" id="btn-new" class="primary-btn">New Interval</button>
          <button type="button" id="btn-repeat" class="secondary-btn">Repeat Audio</button>
          <button type="button" id="btn-reveal" class="secondary-btn">Reveal on Staff</button>
        </div>
      </div>

      <!-- Hard Mode: Additive Synthesis Rack -->
      <div id="synth-rack" class="panel-card hidden">
        <div class="section-header">
          <h2>2. Harmonic & Acoustic Physics Lab</h2>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <select id="tuning-select" aria-label="Tuning System">
              <option value="12-TET">Tuning: 12-TET (Equal)</option>
              <option value="JUST">Tuning: Just Intonation (Pure)</option>
              <option value="PYTHAGOREAN">Tuning: Pythagorean (3:2)</option>
            </select>
            <select id="preset-select" aria-label="Timbre Presets">
              <option value="warm">Preset: Warm Saw-ish</option>
              <option value="sine">Preset: Pure Sine (Fundamental Only)</option>
              <option value="clarinet">Preset: Odd Harmonics (Clarinet)</option>
              <option value="stretched">Preset: Stretched String (Inharmonic)</option>
              <option value="bell">Preset: Metallic Bell</option>
            </select>
          </div>
        </div>

        <div class="harmonics-rack">${harmonicSliders}</div>

        <div class="physics-grid">
          <label>
            <span>Inharmonicity Stretch (B): <strong id="stretch-val">${this.synth.params.inharmonicity}</strong></span>
            <div class="slider-stepper horizontal-stepper">
              <button type="button" class="step-btn" data-step="down" aria-label="Decrease Stretch">−</button>
              <input id="stretch-slider" type="range" min="0" max="0.05" step="0.0005"
                     value="${this.synth.params.inharmonicity}" />
              <button type="button" class="step-btn" data-step="up" aria-label="Increase Stretch">+</button>
            </div>
          </label>

          <label>
            <span>High-Harmonic Decay: <strong id="decay-val">${this.synth.params.highDecayRate}</strong></span>
            <div class="slider-stepper horizontal-stepper">
              <button type="button" class="step-btn" data-step="down" aria-label="Decrease Decay">−</button>
              <input id="decay-slider" type="range" min="0" max="1" step="0.05"
                     value="${this.synth.params.highDecayRate}" />
              <button type="button" class="step-btn" data-step="up" aria-label="Increase Decay">+</button>
            </div>
          </label>
        </div>
      </div>
    `;
  }

  // --- SECTION B: Event Bindings ---

  _syncIntervalChipsUI() {
    const countEl = this.container.querySelector("#active-count");
    if (countEl) countEl.textContent = this.state.allowedIntervals.size;

    this.container.querySelectorAll(".interval-chip").forEach((chip) => {
      const isSelected = this.state.allowedIntervals.has(chip.dataset.id);
      chip.classList.toggle("selected", isSelected);
    });
  }

  _attachStepperControls() {
    this.container.querySelectorAll(".slider-stepper").forEach((wrapper) => {
      const slider = wrapper.querySelector('input[type="range"]');
      const decBtn = wrapper.querySelector('[data-step="down"]');
      const incBtn = wrapper.querySelector('[data-step="up"]');
      if (!slider) return;

      const step = parseFloat(slider.step) || 1;
      const min = parseFloat(slider.min);
      const max = parseFloat(slider.max);
      const decimals = (slider.step.split(".")[1] || "").length;

      const nudge = (delta) => {
        const next = Math.min(max, Math.max(min, parseFloat(slider.value) + delta));
        slider.value = next.toFixed(decimals);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
      };

      decBtn?.addEventListener("click", () => nudge(-step));
      incBtn?.addEventListener("click", () => nudge(step));

      slider.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const multiplier = e.shiftKey ? 5 : 1;
          nudge((e.deltaY < 0 ? step : -step) * multiplier);
        },
        { passive: false }
      );
    });
  }

  _bindEvents() {
    const q = (sel) => this.container.querySelector(sel);

    q("#mode-easy").addEventListener("click", () => this._setSoundMode("easy"));
    q("#mode-hard").addEventListener("click", () => this._setSoundMode("hard"));

    const notifyKeyChange = () => {
      const isChromatic = this.state.keyTonic === "chromatic";
      q("#scale-select").disabled = isChromatic;

      if (this.callbacks.onKeyChange) {
        this.callbacks.onKeyChange(this.state.keyTonic, this.state.scaleType);
      }
    };

    q("#key-select").addEventListener("change", (e) => {
      this.state.keyTonic = e.target.value;
      notifyKeyChange();
    });

    q("#scale-select").addEventListener("change", (e) => {
      this.state.scaleType = e.target.value;
      notifyKeyChange();
    });

    this.container.querySelectorAll(".interval-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const id = chip.dataset.id;
        if (this.state.allowedIntervals.has(id)) {
          this.state.allowedIntervals.delete(id);
        } else {
          this.state.allowedIntervals.add(id);
        }
        this._syncIntervalChipsUI();
      });
    });

    q("#intervals-all").addEventListener("click", () => {
      this.state.allowedIntervals = new Set(INTERVALS.map((i) => i.id));
      this._syncIntervalChipsUI();
    });

    q("#intervals-none").addEventListener("click", () => {
      this.state.allowedIntervals.clear();
      this._syncIntervalChipsUI();
    });

    q("#direction-select").addEventListener("change", (e) => {
      this.state.direction = e.target.value;
    });

    q("#bpm-slider").addEventListener("input", (e) => {
      this.state.bpm = Number(e.target.value);
      q("#bpm-val").textContent = this.state.bpm;
    });

    q("#click-toggle").addEventListener("change", (e) => {
      this.state.metronomeClick = e.target.checked;
    });

    q("#btn-new").addEventListener("click", () => {
      if (this.state.allowedIntervals.size === 0) {
        this.state.allowedIntervals = new Set(INTERVALS.map((i) => i.id));
        this._syncIntervalChipsUI();
      }
      if (this.callbacks.onNewExercise) {
        this.callbacks.onNewExercise(this._getSnapshotState());
      }
    });

    q("#btn-repeat").addEventListener("click", () => {
      if (this.callbacks.onRepeat) {
        this.callbacks.onRepeat(this._getSnapshotState());
      }
    });

    q("#btn-reveal").addEventListener("click", () => {
      if (this.callbacks.onReveal) this.callbacks.onReveal();
    });

    q("#tuning-select").addEventListener("change", (e) => {
      this.state.tuning = e.target.value;
      if (this.callbacks.onTuningChange) {
        this.callbacks.onTuningChange(e.target.value);
      }
    });

    this.container.querySelectorAll(".harm-slider").forEach((slider) => {
      slider.addEventListener("input", (e) => {
        const idx = Number(e.target.dataset.index);
        this.synth.setHarmonic(idx, Number(e.target.value));
      });
    });

    q("#stretch-slider").addEventListener("input", (e) => {
      const val = Number(e.target.value);
      this.synth.setInharmonicity(val);
      q("#stretch-val").textContent = val;
    });

    q("#decay-slider").addEventListener("input", (e) => {
      const val = Number(e.target.value);
      this.synth.setHighDecayRate(val);
      q("#decay-val").textContent = val;
    });

    q("#preset-select").addEventListener("change", (e) => {
      const preset = SYNTH_PRESETS[e.target.value];
      if (!preset) return;

      preset.harmonics.forEach((amp, idx) => {
        this.synth.setHarmonic(idx, amp);
        const slider = this.container.querySelector(`.harm-slider[data-index="${idx}"]`);
        if (slider) slider.value = amp;
      });

      this.synth.setInharmonicity(preset.inharmonicity);
      q("#stretch-slider").value = preset.inharmonicity;
      q("#stretch-val").textContent = preset.inharmonicity;

      this.synth.setHighDecayRate(preset.highDecayRate);
      q("#decay-slider").value = preset.highDecayRate;
      q("#decay-val").textContent = preset.highDecayRate;
    });

    this._attachStepperControls();
  }

  _setSoundMode(mode) {
    this.state.soundMode = mode;
    const easyBtn = this.container.querySelector("#mode-easy");
    const hardBtn = this.container.querySelector("#mode-hard");
    const rack = this.container.querySelector("#synth-rack");

    easyBtn.classList.toggle("active", mode === "easy");
    hardBtn.classList.toggle("active", mode === "hard");
    rack.classList.toggle("hidden", mode === "easy");

    if (this.callbacks.onModeChange) this.callbacks.onModeChange(mode);
  }
}
