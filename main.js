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
  engine.setMode(controls.state.soundMode);
  engine.setTuning(controls.state.tuning);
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

async function playChordExercise(ex) {
  if (!ex) return;
  clearPlaybackTimers();
  await ensureAudioReady();

  const stagger = controls.getStaggerSeconds();
  const isArp = ex.playbackStyle !== "harmonic";

  engine.playChord(ex.playbackNotes, {
    mode: isArp ? "melodic" : "harmonic",
    stagger: Math.max(0.28, stagger * 0.6),
    duration: Math.max(1.4, stagger * 1.6),
  });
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
const harmonyDrawer = new HarmonyContextDrawer(
  document.getElementById("harmony-context-container"),
  {
    onPlayNotes: async (notes, opts = {}) => {
      const duration = opts.duration || 1.2;
      const mode = opts.mode || "harmonic";
      const stagger = opts.stagger || 0.35;
      await ensureAudioReady();
      engine.playChord(notes, { mode: mode, stagger: stagger, duration: duration });
    },
    onRenderStaff: (notes, mode, keySig) => {
      staff.renderNotes(notes, mode, keySig);
    },
    onRenderScore: (satbChords, keySig, activeIndex) => {
      if (typeof staff.renderSATBScore === "function") {
        staff.renderSATBScore(satbChords, keySig, activeIndex);
      } else if (satbChords[activeIndex]) {
        staff.renderNotes(satbChords[activeIndex].notes, "harmonic", keySig);
      }
    },
    getStepDuration: () => Math.max(0.65, controls.getStaggerSeconds() * 1.2),
    registerTimer: (id) => playbackTimers.push(id),
    clearTimers: clearPlaybackTimers,
  }
);

// 3. Initialize Controls Panel
const controls = new ControlsPanel(
  document.getElementById("controls-container"),
  engine.synth,
  {
    onKeyChange: (keyTonic, scaleType) => {
      clearPlaybackTimers();
      harmonyDrawer.hide();
      if (keyTonic === "random") {
        staff.setKeySignature(null);
        feedbackText.textContent = "Random Key active — click 'New Interval' to draw a key.";
      } else if (keyTonic === "chromatic") {
        staff.setKeySignature(null);
        feedbackText.textContent =
          "Fully Chromatic active — click 'New Interval' for any starting note.";
      } else {
        const vexSig = generator.getVexKeySignature(keyTonic, scaleType);
        staff.setKeySignature(vexSig);
        const label = generator.getKeyDisplayName(keyTonic, scaleType);
        feedbackText.textContent = "Selected Key: " + label + " — click 'New Interval' to start.";
      }
    },
    onNewExercise: (opts) => {
      clearPlaybackTimers();
      harmonyDrawer.hide();
      currentExerciseAnswered = false;
      currentExercise = generator.createExercise({
        allowedIntervals: opts.allowedIntervals,
        direction: opts.direction,
        keyTonic: opts.keyTonic,
        scaleType: opts.scaleType,
      });

      staff.renderEmptyStaff(currentExercise.keySignature);
      contextBtn.classList.add("hidden");

      const keyPrefix = currentExercise.activeKeyTonic
        ? "Key: " +
          currentExercise.activeKeyLabel +
          " (Tonic = " +
          currentExercise.activeKeyTonic +
          ") — "
        : "Chromatic Mode — ";
      feedbackText.textContent = keyPrefix + "Listen and identify the interval below...";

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
  onNewChord: (opts) => {
    clearPlaybackTimers();
    currentChordAnswered = false;
    currentChordExercise = chordGenerator.createExercise(opts);
    staff.renderEmptyStaff(null);
    chordPanel.resetForNewQuestion();
    playChordExercise(currentChordExercise);
  },
  onRepeatChord: () => {
    if (!currentChordExercise) return;
    playChordExercise(currentChordExercise);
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
    chordPanel.revealAnswer(currentChordExercise);
  },
  onGuessChord: (guessedId, btn) => {
    if (!currentChordExercise) return;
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
      btn.classList.add("correct");
      staff.renderNotes(currentChordExercise.voicedNotes, "harmonic", null);
      chordPanel.revealAnswer(currentChordExercise);
    } else {
      btn.classList.add("wrong");
      chordPanel.markWrongGuess(btn.textContent);
    }
  },
  onResolveChord: async () => {
    if (!currentChordExercise) return;
    clearPlaybackTimers();
    await ensureAudioReady();

    const stagger = controls.getStaggerSeconds();
    const resNotes = currentChordExercise.resolutionNotes;
    const targetName = currentChordExercise.resolutionSymbol;
    const voiceLeading = currentChordExercise.resolutionVoiceLeading;

    staff.renderNotes(currentChordExercise.voicedNotes, "harmonic", null);
    engine.playChord(currentChordExercise.voicedNotes, {
      mode: "harmonic",
      duration: stagger * 1.3,
    });

    const timerId = setTimeout(() => {
      staff.renderNotes(resNotes, "harmonic", null);
      engine.playChord(resNotes, {
        mode: "harmonic",
        duration: stagger * 1.8,
      });
      chordPanel.showResolutionFeedback(targetName, resNotes, voiceLeading);
    }, stagger * 1350);

    playbackTimers.push(timerId);
  },
});

// 5. Top-Level View Switching (Intervals vs. Chords & Inversions)
function switchView(view) {
  clearPlaybackTimers();

  const isIntervals = view === "intervals";
  navIntervalsBtn.classList.toggle("active", isIntervals);
  navChordsBtn.classList.toggle("active", !isIntervals);

  intervalQuizSection.classList.toggle("hidden", !isIntervals);
  chordQuizContainer.classList.toggle("hidden", isIntervals);

  const exerciseCard = controls.container.querySelector(".panel-card");
  if (exerciseCard) {
    exerciseCard.classList.toggle("hidden", !isIntervals);
  }

  staff.renderEmptyStaff(isIntervals && currentExercise ? currentExercise.keySignature : null);
}

navIntervalsBtn.addEventListener("click", () => switchView("intervals"));
navChordsBtn.addEventListener("click", () => switchView("chords"));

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
  const keyTag = currentExercise.activeKeyTonic ? " [" + currentExercise.activeKeyLabel + "]" : "";
  feedbackText.textContent =
    "Answer: " +
    currentExercise.interval.name +
    " (" +
    currentExercise.notes.join(" → ") +
    ")" +
    keyTag;

  staff.renderNotes(
    currentExercise.notes,
    currentExercise.playbackMode,
    currentExercise.keySignature
  );

  contextBtn.classList.remove("hidden");
  harmonyDrawer.setExercise(currentExercise);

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
    const keyHint = currentExercise.activeKeyTonic
      ? " (Active Key: " + currentExercise.activeKeyLabel + ")"
      : "";
    feedbackText.textContent =
      "Not quite (" + btn.textContent + ")" + keyHint + ". Try again or click Reveal on Staff.";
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
  switchView("intervals");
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
  switchView("chords");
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
