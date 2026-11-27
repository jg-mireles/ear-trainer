// main.js
// Orchestrates Audio, Theory, Notation, UI, Harmony Context, Chords & Inversions, and Session Tracking

import { SoundEngine } from "./audio/SoundEngine.js?v=38";
import { IntervalGenerator, INTERVALS } from "./theory/IntervalGenerator.js?v=38";
import { StaffRenderer } from "./notation/StaffRenderer.js?v=38";
import { ControlsPanel } from "./ui/ControlsPanel.js?v=38";
import { HarmonyContextDrawer } from "./ui/HarmonyContextDrawer.js?v=38";
import { ChordQuizGenerator } from "./theory/ChordQuizGenerator.js?v=38";
import { ChordQuizPanel } from "./ui/ChordQuizPanel.js?v=38";
import { SessionTracker } from "./theory/SessionTracker.js?v=38";

const statusBadge = document.getElementById("status-badge");
const sessionBadge = document.getElementById("session-badge");
const feedbackText = document.getElementById("feedback-text");
const quizGrid = document.getElementById("quiz-grid");
const contextBtn = document.getElementById("btn-context");
const harmonyContainer = document.getElementById("harmony-context-container");

const navIntervalsBtn = document.getElementById("nav-intervals");
const navChordsBtn = document.getElementById("nav-chords");
const intervalQuizSection = document.getElementById("interval-quiz-section");
const chordQuizContainer = document.getElementById("chord-quiz-container");

const sessionDrawerToggle = document.getElementById("session-drawer-toggle");
const sessionDrawerBody = document.getElementById("session-drawer-body");
const sessionDrawerSummary = document.getElementById("session-drawer-summary");
const sessionBreakdownList = document.getElementById("session-breakdown-list");
const drillWeakIntervalsBtn = document.getElementById("btn-drill-weak-intervals");
const drillWeakChordsBtn = document.getElementById("btn-drill-weak-chords");
const resetSessionBtn = document.getElementById("btn-reset-session");

// 1. Initialize Core Modules
const tracker = new SessionTracker();
const engine = new SoundEngine(() => {
  statusBadge.textContent = "Piano Samples Ready";
});
const generator = new IntervalGenerator();
const chordGenerator = new ChordQuizGenerator();
const staff = new StaffRenderer("staff-container");

staff.renderEmptyStaff(generator.getVexKeySignature("C", "major"));

let currentExercise = null;
let currentExerciseAnswered = false;
let currentChordExercise = null;
let currentChordAnswered = false;
let playbackTimers = [];

function clearPlaybackTimers() {
  playbackTimers.forEach((id) => clearTimeout(id));
  playbackTimers = [];
}

function renderSessionUI() {
  const stats = tracker.getSummary();
  sessionBadge.textContent =
    "Session: " +
    stats.firstTryCorrect +
    "/" +
    stats.totalFirstTries +
    " (" +
    stats.accuracy +
    "%) · Streak: " +
    stats.streak;
  sessionDrawerSummary.textContent =
    stats.totalFirstTries + " attempts · Best streak: " + stats.bestStreak;

  if (stats.allItems.length === 0) {
    sessionBreakdownList.innerHTML =
      '<p class="harmony-hint">Answer a few intervals or chords to see your per-item accuracy here.</p>';
    return;
  }

  const sorted = stats.allItems
    .slice()
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts);

  sessionBreakdownList.innerHTML = sorted
    .map((item) => {
      const tag = item.mode === "intervals" ? "Interval" : "Chord";
      const badgeClass =
        item.accuracy >= 80 ? "good" : item.accuracy >= 50 ? "mid" : "weak";
      return (
        '<div class="session-item-row">' +
        "<span><strong>" +
        item.label +
        "</strong> <small>(" +
        tag +
        ")</small></span>" +
        '<span class="session-item-stat ' +
        badgeClass +
        '">' +
        item.correct +
        "/" +
        item.attempts +
        " (" +
        item.accuracy +
        "%)</span>" +
        "</div>"
      );
    })
    .join("");
}

function playMetronomeClick(time) {
  const ctx = Tone.context.rawContext;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 1000;
  gain.gain.setValueAtTime(0.15, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.05);
}

async function ensureAudioReady() {
  await Tone.start();
  if (engine.synth && engine.synth.ctx && engine.synth.ctx.state === "suspended") {
    await engine.synth.ctx.resume();
  }
  if (controls) {
    engine.setMode(controls.state.soundMode);
    engine.setTuning(controls.state.tuning);
  }
}

async function playCurrentExercise(opts) {
  if (!currentExercise) return;
  clearPlaybackTimers();
  await ensureAudioReady();

  const stagger = opts.stagger;
  const delayBeforeNotes = opts.metronomeClick ? stagger * 2 : 0;

  if (opts.metronomeClick) {
    const now = Tone.context.rawContext.currentTime;
    playMetronomeClick(now);
    playMetronomeClick(now + stagger);
  }

  const timerId = setTimeout(() => {
    engine.playChord(currentExercise.notes, {
      mode: currentExercise.playbackMode,
      stagger: stagger,
      duration: Math.max(1.1, stagger * 1.2),
    });
  }, delayBeforeNotes * 1000);

  playbackTimers.push(timerId);
}

async function playContextSequence() {
  if (!currentExercise) return;
  clearPlaybackTimers();
  await ensureAudioReady();

  const stagger = controls.getStaggerSeconds();
  const seq = generator.getContextSequence(currentExercise);
  const keySig = currentExercise.keySignature;

  const chordDuration = stagger * 2;
  const scaleStepSec = Math.max(0.24, stagger * 0.5);
  const scaleTotalSec = seq.ascendingScale.length * scaleStepSec;
  const pauseAfterChord = 0.25;
  const pauseAfterScale = 0.35;

  feedbackText.textContent = "Context 1/3 — Tonic Triad (" + seq.triad.join(" - ") + ")";
  staff.renderNotes(seq.triad, "harmonic", keySig);
  engine.playChord(seq.triad, {
    mode: "harmonic",
    duration: chordDuration,
  });

  const scaleTimer = setTimeout(() => {
    feedbackText.textContent =
      "Context 2/3 — Ascending Scale (" + seq.ascendingScale.join(" → ") + ")";
    staff.renderNotes(seq.ascendingScale, "melodic", keySig);
    engine.playChord(seq.ascendingScale, {
      mode: "melodic",
      stagger: scaleStepSec,
      duration: scaleStepSec * 0.9,
      allowShort: true,
    });
  }, (chordDuration + pauseAfterChord) * 1000);
  playbackTimers.push(scaleTimer);

  const intervalTimer = setTimeout(() => {
    const keyTag = currentExercise.activeKeyTonic
      ? " [" + currentExercise.activeKeyLabel + "]"
      : "";
    feedbackText.textContent =
      "Context 3/3 — Target Interval: " +
      currentExercise.interval.name +
      " (" +
      seq.intervalAscending.join(" → ") +
      ")" +
      keyTag;
    staff.renderNotes(seq.intervalAscending, "melodic", keySig);
    engine.playChord(seq.intervalAscending, {
      mode: "melodic",
      stagger: stagger,
      duration: Math.max(1.1, stagger * 1.2),
    });
  }, (chordDuration + pauseAfterChord + scaleTotalSec + pauseAfterScale) * 1000);
  playbackTimers.push(intervalTimer);
}

// 2. Initialize Collapsible Harmony Context Drawer
const harmonyDrawer = new HarmonyContextDrawer(harmonyContainer, {
  onPlayChord: async (chordObj) => {
    if (!currentExercise || !chordObj) return;
    clearPlaybackTimers();
    await ensureAudioReady();

    const beat = controls.getStaggerSeconds();
    const activeSig = chordObj.keySignature || currentExercise.keySignature;
    feedbackText.textContent =
      "4-Part Chord — " + chordObj.symbol + " (" + chordObj.roman + "): " + chordObj.roleDesc;
    staff.renderProgressionSATB([chordObj], 0, activeSig);
    engine.playChord(chordObj.voices, {
      mode: "harmonic",
      duration: Math.max(1.4, beat * 2),
    });
  },
  onPlayProgression: async (prog) => {
    if (!currentExercise || !prog) return;
    clearPlaybackTimers();
    await ensureAudioReady();

    const stepSec = Math.max(0.85, controls.getStaggerSeconds() * 1.45);
    const activeSig = prog.keySignature || currentExercise.keySignature;

    prog.steps.forEach((step, idx) => {
      const timerId = setTimeout(() => {
        const star = step.isTarget ? " ★ (Target interval)" : "";
        feedbackText.textContent =
          "Bar " +
          (idx + 1) +
          "/" +
          prog.steps.length +
          " (" +
          prog.label +
          ") — " +
          step.symbol +
          " (" +
          step.roman +
          ")" +
          star;

        const visibleBars = prog.steps.slice(0, idx + 1);
        staff.renderProgressionSATB(visibleBars, idx, activeSig);

        engine.playChord(step.voices, {
          mode: "harmonic",
          duration: stepSec * 0.92,
        });

        if (idx === prog.steps.length - 1) {
          const finishTimer = setTimeout(() => {
            staff.renderProgressionSATB(prog.steps, -1, activeSig);
          }, stepSec * 950);
          playbackTimers.push(finishTimer);
        }
      }, idx * stepSec * 1000);

      playbackTimers.push(timerId);
    });
  },
});

// 3. Initialize Controls Panel
const controls = new ControlsPanel(
  document.getElementById("controls-container"),
  engine.synth,
  {
    onKeyChange: (keyTonic, scaleType) => {
      clearPlaybackTimers();
      harmonyDrawer.reset();
      if (keyTonic === "chromatic") {
        staff.setKeySignature(null);
        feedbackText.textContent =
          "Fully Chromatic active — any starting note & interval. Click 'New Interval' to start.";
      } else if (keyTonic === "random") {
        staff.setKeySignature(null);
        feedbackText.textContent = "Random Key active — click 'New Interval' to draw a key.";
      } else {
        const vexSig = generator.getVexKeySignature(keyTonic, scaleType);
        staff.setKeySignature(vexSig);
        const label = generator.getKeyDisplayName(keyTonic, scaleType);
        feedbackText.textContent =
          "Selected Key: " + label + " (Tonic = " + keyTonic + ") — click 'New Interval' to start.";
      }
    },
    onNewExercise: (opts) => {
      clearPlaybackTimers();
      harmonyDrawer.reset();
      currentExerciseAnswered = false;
      currentExercise = generator.createExercise({
        allowedIntervals: opts.allowedIntervals,
        direction: opts.direction,
        keyTonic: opts.keyTonic,
        scaleType: opts.scaleType,
      });

      staff.renderEmptyStaff(currentExercise.keySignature);
      contextBtn.classList.add("hidden");

      if (currentExercise.isChromatic) {
        feedbackText.textContent =
          "Fully Chromatic (No fixed key) — Listen and identify the interval...";
      } else {
        const roleLabel = opts.direction === "descending" ? "Higher Note" : "Lower Note";
        feedbackText.textContent =
          "Key: " +
          currentExercise.activeKeyLabel +
          " (Tonic " +
          currentExercise.activeKeyTonic +
          " = " +
          roleLabel +
          ") — Listen and identify...";
      }

      resetQuizButtons();
      playCurrentExercise(opts);
    },
    onRepeat: (opts) => {
      if (!currentExercise) return;
      playCurrentExercise(opts);
    },
    onReveal: () => {
      if (!currentExercise) return;
      if (!currentExerciseAnswered) {
        tracker.recordAttempt({
          mode: "intervals",
          itemId: currentExercise.interval.id,
          itemLabel: currentExercise.interval.name + " (" + currentExercise.interval.id + ")",
          isCorrect: false,
          isFirstTry: true,
        });
        currentExerciseAnswered = true;
        renderSessionUI();
      }
      revealAnswer();
    },
    onModeChange: (mode) => {
      engine.setMode(mode);
    },
    onTuningChange: (tuningId) => {
      engine.setTuning(tuningId);
    },
  }
);

// 4. Initialize Single Chords & Inversions Panel
const chordPanel = new ChordQuizPanel(chordQuizContainer, {
  onNewChord: async (opts) => {
    clearPlaybackTimers();
    await ensureAudioReady();
    currentChordAnswered = false;
    currentChordExercise = chordGenerator.createExercise(opts);
    staff.renderEmptyStaff(null);
    chordPanel.resetFeedback();
    engine.playChord(currentChordExercise.playbackNotes, {
      mode: currentChordExercise.playbackMode,
      stagger: opts.stagger,
      duration: Math.max(1.5, opts.stagger * 1.6),
    });
  },
  onRepeatChord: async (opts) => {
    if (!currentChordExercise) return;
    clearPlaybackTimers();
    await ensureAudioReady();
    engine.playChord(currentChordExercise.playbackNotes, {
      mode: currentChordExercise.playbackMode,
      stagger: opts.stagger,
      duration: Math.max(1.5, opts.stagger * 1.6),
    });
  },
  onRevealChord: () => {
    if (!currentChordExercise) return;
    if (!currentChordAnswered) {
      tracker.recordAttempt({
        mode: "chords",
        itemId: currentChordExercise.chordDef.id,
        itemLabel: currentChordExercise.chordDef.label,
        isCorrect: false,
        isFirstTry: true,
      });
      currentChordAnswered = true;
      renderSessionUI();
    }
    staff.renderNotes(currentChordExercise.voicedNotes, "harmonic", null);
    chordPanel.showReveal(currentChordExercise);
  },
  onGuessChord: (guessedId, btn) => {
    if (!currentChordExercise) {
      chordPanel.resetFeedback("Click 'New Chord' first to start!");
      return;
    }

    const isCorrect = guessedId === currentChordExercise.chordDef.id;
    const isFirstTry = !currentChordAnswered;

    if (isFirstTry) {
      tracker.recordAttempt({
        mode: "chords",
        itemId: currentChordExercise.chordDef.id,
        itemLabel: currentChordExercise.chordDef.label,
        isCorrect: isCorrect,
        isFirstTry: true,
      });
      currentChordAnswered = true;
      renderSessionUI();
    }

    if (isCorrect) {
      staff.renderNotes(currentChordExercise.voicedNotes, "harmonic", null);
      chordPanel.showReveal(currentChordExercise);
    } else {
      chordPanel.markWrong(btn);
    }
  },
  onPlayResolution: async () => {
    if (!currentChordExercise || !currentChordExercise.resolution) return;
    clearPlaybackTimers();
    await ensureAudioReady();

    staff.renderNotes(currentChordExercise.voicedNotes, "harmonic", null);
    engine.playChord(currentChordExercise.voicedNotes, {
      mode: "harmonic",
      duration: 1.1,
    });

    const timerId = setTimeout(() => {
      staff.renderNotes(currentChordExercise.resolution.notes, "harmonic", null);
      engine.playChord(currentChordExercise.resolution.notes, {
        mode: "harmonic",
        duration: 1.6,
      });
    }, 1150);
    playbackTimers.push(timerId);
  },
});

// 5. Top-Level View Switcher (Intervals <-> Chords & Inversions)
function switchTopView(view) {
  clearPlaybackTimers();
  const isIntervals = view === "intervals";

  navIntervalsBtn.classList.toggle("active", isIntervals);
  navChordsBtn.classList.toggle("active", !isIntervals);

  intervalQuizSection.classList.toggle("hidden", !isIntervals);
  chordQuizContainer.classList.toggle("hidden", isIntervals);

  const intervalControlsCard = document.querySelector("#controls-container > .panel-card:first-child");
  if (intervalControlsCard) {
    intervalControlsCard.classList.toggle("hidden", !isIntervals);
  }

  staff.renderEmptyStaff(
    isIntervals
      ? generator.getVexKeySignature(controls.state.keyTonic, controls.state.scaleType)
      : null
  );
}

navIntervalsBtn.addEventListener("click", () => switchTopView("intervals"));
navChordsBtn.addEventListener("click", () => switchTopView("chords"));

// 6. Interval Answer Buttons
function buildQuizButtons() {
  quizGrid.innerHTML = INTERVALS.map(
    (int) => '<button type="button" class="quiz-btn" data-id="' + int.id + '">' + int.name + "</button>"
  ).join("");

  quizGrid.querySelectorAll(".quiz-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleGuess(btn));
  });
}

function resetQuizButtons() {
  quizGrid.querySelectorAll(".quiz-btn").forEach((btn) => {
    btn.classList.remove("correct", "wrong");
  });
}

function revealAnswer() {
  if (!currentExercise) return;
  clearPlaybackTimers();
  feedbackText.textContent =
    "Answer: " +
    currentExercise.interval.name +
    " (" +
    currentExercise.notes.join(" → ") +
    ") [" +
    currentExercise.activeKeyLabel +
    "]";

  staff.renderNotes(
    currentExercise.notes,
    currentExercise.playbackMode,
    currentExercise.keySignature
  );

  contextBtn.classList.remove("hidden");
  harmonyDrawer.prepareForExercise(currentExercise);

  const correctBtn = quizGrid.querySelector('.quiz-btn[data-id="' + currentExercise.interval.id + '"]');
  if (correctBtn) correctBtn.classList.add("correct");
}

function handleGuess(btn) {
  if (!currentExercise) {
    feedbackText.textContent = "Click 'New Interval' first to start!";
    return;
  }

  const guessedId = btn.dataset.id;
  const isCorrect = guessedId === currentExercise.interval.id;
  const isFirstTry = !currentExerciseAnswered;

  if (isFirstTry) {
    tracker.recordAttempt({
      mode: "intervals",
      itemId: currentExercise.interval.id,
      itemLabel: currentExercise.interval.name + " (" + currentExercise.interval.id + ")",
      isCorrect: isCorrect,
      isFirstTry: true,
    });
    currentExerciseAnswered = true;
    renderSessionUI();
  }

  if (isCorrect) {
    btn.classList.add("correct");
    revealAnswer();
  } else {
    btn.classList.add("wrong");
    feedbackText.textContent =
      "Not quite (" +
      btn.textContent +
      ") [Mode: " +
      currentExercise.activeKeyLabel +
      "]. Try again or click Reveal on Staff.";
  }
}

// 7. Session Drill Report Controls
sessionDrawerToggle.addEventListener("click", () => {
  const isHidden = sessionDrawerBody.classList.toggle("hidden");
  const labelSpan = sessionDrawerToggle.querySelector("span");
  if (labelSpan) {
    labelSpan.textContent = isHidden ? "▸ Session Drill Report" : "▾ Session Drill Report";
  }
});

drillWeakIntervalsBtn.addEventListener("click", () => {
  const weakIds = tracker.getWeakestIds("intervals", 3);
  if (weakIds.length === 0) {
    feedbackText.textContent = "No missed intervals yet in this session!";
    return;
  }
  switchTopView("intervals");
  controls.state.allowedIntervals = new Set(weakIds);
  controls._syncIntervalChipsUI();
  feedbackText.textContent =
    "Filtered to weakest intervals: " + weakIds.join(", ") + " — click 'New Interval'.";
});

drillWeakChordsBtn.addEventListener("click", () => {
  const weakIds = tracker.getWeakestIds("chords", 3);
  if (weakIds.length === 0) {
    return;
  }
  switchTopView("chords");
  chordPanel.state.allowedChords = new Set(weakIds);
  chordPanel.container.querySelectorAll(".chord-chip").forEach((chip) => {
    chip.classList.toggle("selected", chordPanel.state.allowedChords.has(chip.dataset.id));
  });
  const countEl = chordPanel.container.querySelector("#chord-active-count");
  if (countEl) countEl.textContent = weakIds.length;
});

resetSessionBtn.addEventListener("click", () => {
  tracker.reset();
  renderSessionUI();
});

contextBtn.addEventListener("click", playContextSequence);

buildQuizButtons();
renderSessionUI();
