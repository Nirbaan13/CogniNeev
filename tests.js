/**
 * CogniNeev — Interactive Visual Screening Engine (v1: Silent, Keyboard & Mouse Only)
 *
 * Modular 5-game test runner with break screens between sets:
 *   1. Shape Match (1-Back CPT + Visual Distractors)  — Attention & Impulsivity (ADHD)
 *   2. Letter Hunt (Confusable Letter Grid Search)    — Visual Discrimination (Dyslexia)
 *   3. Word Lab (Real Word, Sentence Split, Unscramble) — Orthography & Decoding (Dyslexia)
 *   4. Sequence Flash (Forward & Reverse Grid Span)   — Working Memory (ADHD & Dyslexia)
 *   5. Rule Shift & Expression Match                  — Cognitive Flexibility & Social Cues (ADHD & Autism)
 *
 * Audio, microphone, and webcam modules are intentionally deferred so they can be
 * appended later as optional end-of-test sets.
 */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  function mean(arr) {
    if (!arr.length) return 0;
    return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  }

  function stdDev(arr) {
    if (arr.length < 2) return 0;
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / arr.length;
    return Math.round(Math.sqrt(variance));
  }

  function pct(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 100);
  }

  /* ------------------------------------------------------------------------
     SVG Face Expressions for Game 5B (Clean, Unambiguous, Middle-School Friendly)
     ------------------------------------------------------------------------ */
  function faceSVG(emotion) {
    const eyes = {
      happy: '<circle cx="34" cy="40" r="4" fill="#111"/><circle cx="66" cy="40" r="4" fill="#111"/>',
      surprised: '<circle cx="34" cy="38" r="5" fill="#111"/><circle cx="66" cy="38" r="5" fill="#111"/><path d="M26 27 Q34 21 42 27" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M58 27 Q66 21 74 27" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/>',
      worried: '<circle cx="34" cy="42" r="4" fill="#111"/><circle cx="66" cy="42" r="4" fill="#111"/><path d="M25 32 L41 28" stroke="#111" stroke-width="3" stroke-linecap="round"/><path d="M75 32 L59 28" stroke="#111" stroke-width="3" stroke-linecap="round"/>',
      frustrated: '<circle cx="34" cy="42" r="4" fill="#111"/><circle cx="66" cy="42" r="4" fill="#111"/><path d="M26 30 L42 35" stroke="#111" stroke-width="3.5" stroke-linecap="round"/><path d="M74 30 L58 35" stroke="#111" stroke-width="3.5" stroke-linecap="round"/>',
      confused: '<circle cx="34" cy="40" r="4" fill="#111"/><circle cx="66" cy="42" r="4" fill="#111"/><path d="M26 29 Q34 25 41 29" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M58 34 L74 32" stroke="#111" stroke-width="3" stroke-linecap="round"/>',
      proud: '<path d="M27 40 Q34 34 41 40" stroke="#111" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M59 40 Q66 34 73 40" stroke="#111" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
    };

    const mouths = {
      happy: '<path d="M32 60 Q50 76 68 60" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/>',
      surprised: '<ellipse cx="50" cy="65" rx="8" ry="10" fill="none" stroke="#111" stroke-width="4"/>',
      worried: '<path d="M34 68 Q50 56 66 68" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/>',
      frustrated: '<path d="M33 67 L43 62 L50 67 L57 62 L67 67" stroke="#111" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      confused: '<path d="M36 64 Q45 60 52 65 T66 62" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/>',
      proud: '<path d="M34 60 Q50 73 66 60" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/>'
    };

    return `
      <svg viewBox="0 0 100 100" class="emotion-svg" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="#FFFDF5" stroke="#111111" stroke-width="4"/>
        ${eyes[emotion] || eyes.happy}
        ${mouths[emotion] || mouths.happy}
      </svg>
    `;
  }

  /* ------------------------------------------------------------------------
     TestRunner Class
     ------------------------------------------------------------------------ */
  class TestRunner {
    constructor(options) {
      this.container = options.container;
      this.stageLabelEl = options.stageLabelEl;
      this.onComplete = options.onComplete;
      this.timers = [];
      this.keyHandler = null;
      this.destroyed = false;

      this.cameraStream = null;

      this.results = {
        cpt: null,
        letterHunt: null,
        wordLab: null,
        sequenceFlash: null,
        flexSocial: null,
        audioDecoding: null,
        readingCamera: null
      };

      this.games = [
        {
          id: 'cpt',
          title: 'Set 1: Shape Match',
          tag: 'Focus & Speed',
          optional: false,
          instructions:
            'Colored shapes will flash one by one. Press SPACEBAR (or click MATCH) ONLY when the shape matches the one right before it in BOTH color and shape. Ignore side pop-ups!',
          start: () => this.runGame1CPT()
        },
        {
          id: 'letterHunt',
          title: 'Set 2: Letter Hunt',
          tag: 'Visual Scan',
          optional: false,
          instructions:
            'Find and click ALL copies of the target letter inside the grid as fast and accurately as you can before the timer runs out.',
          start: () => this.runGame2LetterHunt()
        },
        {
          id: 'wordLab',
          title: 'Set 3: Word Lab',
          tag: 'Word Patterns',
          optional: false,
          instructions:
            'Complete quick word puzzles: pick the real spelling, split joined words into a sentence, and tap letters in order to unscramble words.',
          start: () => this.runGame3WordLab()
        },
        {
          id: 'sequenceFlash',
          title: 'Set 4: Sequence Flash',
          tag: 'Memory Grid',
          optional: false,
          instructions:
            'Watch the tiles light up in order, then click them back. The first rounds are in FORWARD order, and the final rounds are in REVERSE order!',
          start: () => this.runGame4SequenceFlash()
        },
        {
          id: 'flexSocial',
          title: 'Set 5: Rule Shift & Faces',
          tag: 'Flexibility & Cues',
          optional: false,
          instructions:
            'First, sort cards by the active rule — watch carefully because the rule will switch! Then match short everyday situations to the face that fits best.',
          start: () => this.runGame5FlexSocial()
        },
        {
          id: 'audioDecoding',
          title: 'Set 6: Sound & Word Match',
          tag: 'Optional · Audio',
          optional: true,
          instructions:
            'Listen to spoken syllables and made-up words, then pick the matching spelling. If your computer does not have speakers or headphones, you can skip this set.',
          start: () => this.runGame6AudioDecoding()
        },
        {
          id: 'readingCamera',
          title: 'Set 7: Reading Passage & Motion',
          tag: 'Optional · Reading & Webcam',
          optional: true,
          instructions:
            'Read a short passage silently and answer 3 quick questions. You can optionally turn on your webcam for on-device head-movement tracking (zero video is saved or uploaded), read without camera, or skip.',
          start: () => this.runGame7ReadingCamera()
        }
      ];

      this.currentIndex = 0;
    }

    setTimeout(fn, ms) {
      const id = window.setTimeout(() => {
        if (!this.destroyed) fn();
      }, ms);
      this.timers.push({ type: 'timeout', id });
      return id;
    }

    setInterval(fn, ms) {
      const id = window.setInterval(() => {
        if (!this.destroyed) fn();
      }, ms);
      this.timers.push({ type: 'interval', id });
      return id;
    }

    stopCamera() {
      if (this.cameraStream) {
        this.cameraStream.getTracks().forEach((t) => t.stop());
        this.cameraStream = null;
      }
    }

    clearLocalTimers() {
      this.timers.forEach((t) => {
        if (t.type === 'timeout') window.clearTimeout(t.id);
        else window.clearInterval(t.id);
      });
      this.timers = [];
      if (this.keyHandler) {
        window.removeEventListener('keydown', this.keyHandler);
        this.keyHandler = null;
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      this.stopCamera();
    }

    destroy() {
      this.destroyed = true;
      this.clearLocalTimers();
    }

    start() {
      this.currentIndex = 0;
      this.showIntro(0);
    }

    updateHeader(text) {
      if (this.stageLabelEl) this.stageLabelEl.textContent = text;
    }

    /* ---------------- Intro & Break Screens ---------------- */
    showIntro(index) {
      this.clearLocalTimers();
      const game = this.games[index];
      this.updateHeader(`Set ${index + 1} of ${this.games.length}`);

      if (game.id === 'audioDecoding') {
        this.showAudioPreflight(game);
        return;
      }

      if (game.id === 'readingCamera') {
        this.showReadingCameraPreflight(game);
        return;
      }

      this.container.innerHTML = `
        <div class="game-intro-box">
          <span class="brutal-badge">${game.tag}</span>
          <h2 class="game-title">${game.title}</h2>
          <p class="game-instructions">${game.instructions}</p>
          <button type="button" class="brutal-btn brutal-btn--yellow" id="game-begin-btn">
            Start ${game.title} &rarr;
          </button>
        </div>
      `;

      document.getElementById('game-begin-btn').addEventListener('click', () => {
        game.start();
      });
    }

    finishCurrentGame() {
      this.clearLocalTimers();
      const nextIndex = this.currentIndex + 1;

      if (nextIndex >= this.games.length) {
        if (typeof this.onComplete === 'function') {
          this.onComplete(this.results);
        }
        return;
      }

      this.currentIndex = nextIndex;
      this.showBreakScreen(nextIndex);
    }

    showBreakScreen(nextIndex) {
      this.clearLocalTimers();
      let countdown = 15;
      this.updateHeader(`Break before Set ${nextIndex + 1} of ${this.games.length}`);

      this.container.innerHTML = `
        <div class="game-intro-box break-box">
          <span class="brutal-badge brutal-badge--mint">SHORT BREAK</span>
          <h2 class="game-title">Nice work! Take a quick breather.</h2>
          <p class="game-instructions">
            Stretch your hands or rest your eyes for a few seconds. Up next: <strong>${this.games[nextIndex].title}</strong>.
          </p>
          <div class="break-timer-pill">Suggested rest: <span id="break-countdown">${countdown}s</span></div>
          <div class="break-actions">
            <button type="button" class="brutal-btn brutal-btn--yellow" id="break-continue-btn">
              Continue to Set ${nextIndex + 1} &rarr;
            </button>
          </div>
        </div>
      `;

      const cdEl = document.getElementById('break-countdown');
      this.setInterval(() => {
        if (countdown > 0) {
          countdown -= 1;
          if (cdEl) cdEl.textContent = `${countdown}s`;
        }
      }, 1000);

      document.getElementById('break-continue-btn').addEventListener('click', () => {
        this.showIntro(nextIndex);
      });
    }

    /* ======================================================================
       GAME 1: SHAPE MATCH CPT (1-Back + Visual Distractors — ADHD)
       ====================================================================== */
    runGame1CPT() {
      this.clearLocalTimers();

      const shapes = [
        { shape: 'circle', color: '#EF4444', label: 'Red Circle' },
        { shape: 'circle', color: '#3B82F6', label: 'Blue Circle' },
        { shape: 'square', color: '#EF4444', label: 'Red Square' },
        { shape: 'square', color: '#3B82F6', label: 'Blue Square' }
      ];

      // 24 trials (~36 seconds): first 12 clean, last 12 with visual distractors
      const TOTAL_TRIALS = 24;
      const sequence = [];
      let prevIdx = Math.floor(Math.random() * shapes.length);
      sequence.push({ ...shapes[prevIdx], isTarget: false, hasDistractor: false });

      for (let i = 1; i < TOTAL_TRIALS; i += 1) {
        const forceTarget = Math.random() < 0.34;
        let idx = prevIdx;
        if (!forceTarget) {
          while (idx === prevIdx) {
            idx = Math.floor(Math.random() * shapes.length);
          }
        }
        sequence.push({
          ...shapes[idx],
          isTarget: idx === prevIdx,
          hasDistractor: i >= 12 && Math.random() < 0.65
        });
        prevIdx = idx;
      }

      const distractors = ['LOOK HERE!', '★ BONUS ★', 'HEY!', 'NEW MSG', '⚡ FAST ⚡'];

      let trialIdx = -1;
      let trialStart = 0;
      let respondedThisTrial = false;
      let targetsTotal = 0;
      let nonTargetsTotal = 0;
      let hits = 0;
      let omissions = 0;
      let commissions = 0;
      let anticipatory = 0;
      const rts = [];
      let cleanTargets = 0;
      let cleanHits = 0;
      let distTargets = 0;
      let distHits = 0;

      this.container.innerHTML = `
        <div class="cpt-layout">
          <div class="game-hud">
            <span class="hud-pill" id="cpt-counter">Trial 0 / ${TOTAL_TRIALS}</span>
            <span class="hud-pill hud-pill--muted" id="cpt-phase">Phase 1: Focus</span>
          </div>

          <div class="cpt-arena">
            <div class="cpt-distractor cpt-distractor--left is-hidden" id="cpt-dist-l"></div>
            <div class="cpt-stage-box" id="cpt-stage-box">
              <span class="cpt-ready-text">Get ready...</span>
            </div>
            <div class="cpt-distractor cpt-distractor--right is-hidden" id="cpt-dist-r"></div>
          </div>

          <div class="cpt-controls">
            <button type="button" class="brutal-btn brutal-btn--yellow cpt-match-btn" id="cpt-match-btn">
              MATCH (SPACEBAR)
            </button>
            <span class="cpt-feedback" id="cpt-feedback">Press only when two shapes in a row are identical</span>
          </div>
        </div>
      `;

      const counterEl = document.getElementById('cpt-counter');
      const phaseEl = document.getElementById('cpt-phase');
      const stageBox = document.getElementById('cpt-stage-box');
      const distL = document.getElementById('cpt-dist-l');
      const distR = document.getElementById('cpt-dist-r');
      const matchBtn = document.getElementById('cpt-match-btn');
      const feedbackEl = document.getElementById('cpt-feedback');

      const renderShape = (item) => {
        if (item.shape === 'circle') {
          return `<div class="cpt-shape cpt-circle" style="background:${item.color}" aria-label="${item.label}"></div>`;
        }
        return `<div class="cpt-shape cpt-square" style="background:${item.color}" aria-label="${item.label}"></div>`;
      };

      const recordPress = () => {
        if (trialIdx < 0 || trialIdx >= TOTAL_TRIALS) return;
        const current = sequence[trialIdx];
        const rt = Math.round(performance.now() - trialStart);

        if (respondedThisTrial) {
          return;
        }
        respondedThisTrial = true;

        if (rt < 140) {
          anticipatory += 1;
        }

        if (current.isTarget) {
          hits += 1;
          rts.push(rt);
          if (trialIdx < 12) cleanHits += 1;
          else distHits += 1;
          feedbackEl.textContent = 'Good catch!';
        } else {
          commissions += 1;
          feedbackEl.textContent = 'Not a match — wait for identical pairs';
        }
      };

      matchBtn.addEventListener('click', recordPress);
      this.keyHandler = (e) => {
        if (e.code === 'Space') {
          e.preventDefault();
          recordPress();
        }
      };
      window.addEventListener('keydown', this.keyHandler);

      const nextTrial = () => {
        if (trialIdx >= 0 && trialIdx < TOTAL_TRIALS) {
          const prev = sequence[trialIdx];
          if (prev.isTarget && !respondedThisTrial) {
            omissions += 1;
          }
        }

        trialIdx += 1;
        if (trialIdx >= TOTAL_TRIALS) {
          this.results.cpt = {
            trials: TOTAL_TRIALS,
            targets: targetsTotal,
            hits,
            omissions,
            omissionRate: pct(omissions, targetsTotal),
            commissions,
            commissionRate: pct(commissions, nonTargetsTotal),
            anticipatory,
            meanRT: mean(rts),
            rtVariability: stdDev(rts),
            cleanAccuracy: pct(cleanHits, cleanTargets),
            distractorAccuracy: pct(distHits, distTargets)
          };
          this.finishCurrentGame();
          return;
        }

        const item = sequence[trialIdx];
        respondedThisTrial = false;
        trialStart = performance.now();

        if (item.isTarget) {
          targetsTotal += 1;
          if (trialIdx < 12) cleanTargets += 1;
          else distTargets += 1;
        } else {
          nonTargetsTotal += 1;
        }

        counterEl.textContent = `Trial ${trialIdx + 1} / ${TOTAL_TRIALS}`;
        phaseEl.textContent = trialIdx < 12 ? 'Phase 1: Focus' : 'Phase 2: With Distractors';

        stageBox.innerHTML = renderShape(item);

        // Show visual distractor on half the screen during Phase 2
        distL.classList.add('is-hidden');
        distR.classList.add('is-hidden');
        if (item.hasDistractor) {
          const text = distractors[Math.floor(Math.random() * distractors.length)];
          const sideEl = Math.random() < 0.5 ? distL : distR;
          sideEl.textContent = text;
          sideEl.classList.remove('is-hidden');
        }

        // Flash visible for 650ms, then blank ISI for 850ms (1.5s total per trial)
        this.setTimeout(() => {
          stageBox.innerHTML = '<div class="cpt-fixation">+</div>';
          distL.classList.add('is-hidden');
          distR.classList.add('is-hidden');
        }, 650);

        this.setTimeout(nextTrial, 1500);
      };

      this.setTimeout(nextTrial, 900);
    }

    /* ======================================================================
       GAME 2: LETTER HUNT (Confusable Letter Search — Dyslexia)
       ====================================================================== */
    runGame2LetterHunt() {
      this.clearLocalTimers();

      const rounds = [
        { target: 'd', pool: ['b', 'p', 'q', 'o'], gridSize: 24, targetCount: 6, timeLimit: 18 },
        { target: 'p', pool: ['q', 'b', 'd', 'g'], gridSize: 30, targetCount: 7, timeLimit: 18 },
        { target: 'n', pool: ['u', 'm', 'h', 'r'], gridSize: 30, targetCount: 7, timeLimit: 18 }
      ];

      let roundIdx = 0;
      let totalClicks = 0;
      let totalHits = 0;
      let totalMisses = 0;
      let totalTargets = 0;
      let totalElapsedSec = 0;

      const startRound = () => {
        this.clearLocalTimers();
        if (roundIdx >= rounds.length) {
          this.results.letterHunt = {
            rounds: rounds.length,
            clicks: totalClicks,
            hits: totalHits,
            misses: totalMisses,
            targets: totalTargets,
            accuracy: pct(totalHits, totalClicks),
            missRate: pct(totalMisses, totalClicks),
            recall: pct(totalHits, totalTargets),
            timeSec: totalElapsedSec
          };
          this.finishCurrentGame();
          return;
        }

        const r = rounds[roundIdx];
        totalTargets += r.targetCount;

        // Build shuffled letter cells
        const cells = [];
        for (let i = 0; i < r.targetCount; i += 1) cells.push(r.target);
        while (cells.length < r.gridSize) {
          cells.push(r.pool[Math.floor(Math.random() * r.pool.length)]);
        }
        for (let i = cells.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [cells[i], cells[j]] = [cells[j], cells[i]];
        }

        let foundInRound = 0;
        let timeLeft = r.timeLimit;
        const roundStart = performance.now();

        this.container.innerHTML = `
          <div class="hunt-layout">
            <div class="game-hud">
              <span class="hud-pill">Round ${roundIdx + 1} / ${rounds.length}</span>
              <span class="hud-pill hud-pill--yellow">Find all: <strong class="hunt-target-char">${r.target}</strong> (<span id="hunt-found">0</span>/${r.targetCount})</span>
              <span class="hud-pill" id="hunt-timer">${timeLeft}s</span>
            </div>

            <div class="hunt-grid" id="hunt-grid">
              ${cells
                .map(
                  (ch, i) =>
                    `<button type="button" class="hunt-cell" data-idx="${i}" data-char="${ch}">${ch}</button>`
                )
                .join('')}
            </div>
          </div>
        `;

        const foundEl = document.getElementById('hunt-found');
        const timerEl = document.getElementById('hunt-timer');
        const gridEl = document.getElementById('hunt-grid');

        const advance = () => {
          totalElapsedSec += Math.round((performance.now() - roundStart) / 1000);
          roundIdx += 1;
          startRound();
        };

        this.setInterval(() => {
          timeLeft -= 1;
          if (timerEl) timerEl.textContent = `${timeLeft}s`;
          if (timeLeft <= 0) {
            advance();
          }
        }, 1000);

        gridEl.addEventListener('click', (e) => {
          const btn = e.target.closest('.hunt-cell');
          if (!btn || btn.disabled) return;
          totalClicks += 1;
          if (btn.dataset.char === r.target) {
            totalHits += 1;
            foundInRound += 1;
            btn.classList.add('is-hit');
            btn.disabled = true;
            foundEl.textContent = String(foundInRound);
            if (foundInRound >= r.targetCount) {
              this.setTimeout(advance, 320);
            }
          } else {
            totalMisses += 1;
            btn.classList.add('is-miss');
            this.setTimeout(() => btn.classList.remove('is-miss'), 350);
          }
        });
      };

      startRound();
    }

    /* ======================================================================
       GAME 3: WORD LAB (Orthography, Sentence Split, Unscramble — Dyslexia)
       ====================================================================== */
    runGame3WordLab() {
      this.clearLocalTimers();

      const tasks = [
        {
          type: 'pick',
          prompt: 'Pick the correctly spelled English word:',
          options: ['becuase', 'because', 'becasue', 'beacuse'],
          answer: 'because'
        },
        {
          type: 'pick',
          prompt: 'Pick the correctly spelled English word:',
          options: ['freind', 'frined', 'friend', 'frend'],
          answer: 'friend'
        },
        {
          type: 'pick',
          prompt: 'Pick the correctly spelled English word:',
          options: ['diffrent', 'diferent', 'different', 'diffirent'],
          answer: 'different'
        },
        {
          type: 'split',
          prompt: 'Click the spaces where this joined sentence should be split:',
          joined: 'Thedogranfast',
          correctBreaks: [3, 6, 9] // The | dog | ran | fast
        },
        {
          type: 'split',
          prompt: 'Click the spaces where this joined sentence should be split:',
          joined: 'Welovescienceclass',
          correctBreaks: [2, 6, 13] // We | love | science | class
        },
        {
          type: 'unscramble',
          prompt: 'Tap the letters in the right order to spell the word (hint: a place to learn):',
          letters: ['C', 'H', 'O', 'S', 'L', 'O'],
          answer: 'SCHOOL'
        },
        {
          type: 'unscramble',
          prompt: 'Tap the letters in the right order to spell the word (hint: a world that orbits a star, like Earth):',
          letters: ['L', 'P', 'A', 'T', 'E', 'N'],
          answer: 'PLANET'
        }
      ];

      let idx = 0;
      let correct = 0;
      const rts = [];

      const renderTask = () => {
        if (idx >= tasks.length) {
          this.results.wordLab = {
            correct,
            total: tasks.length,
            accuracy: pct(correct, tasks.length),
            meanRT: mean(rts)
          };
          this.finishCurrentGame();
          return;
        }

        const t = tasks[idx];
        const startTime = performance.now();

        if (t.type === 'pick') {
          this.container.innerHTML = `
            <div class="word-layout">
              <div class="game-hud">
                <span class="hud-pill">Puzzle ${idx + 1} / ${tasks.length}</span>
                <span class="hud-pill hud-pill--muted">Spelling Choice</span>
              </div>
              <h3 class="word-prompt">${t.prompt}</h3>
              <div class="word-options">
                ${t.options
                  .map(
                    (opt) =>
                      `<button type="button" class="brutal-btn brutal-btn--white word-opt-btn" data-val="${opt}">${opt}</button>`
                  )
                  .join('')}
              </div>
            </div>
          `;

          this.container.querySelectorAll('.word-opt-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              rts.push(Math.round(performance.now() - startTime));
              if (btn.dataset.val === t.answer) correct += 1;
              idx += 1;
              renderTask();
            });
          });
        } else if (t.type === 'split') {
          const selectedBreaks = new Set();
          const chars = t.joined.split('');

          const pieces = chars
            .map((ch, i) => {
              const gap =
                i < chars.length - 1
                  ? `<button type="button" class="split-gap" data-pos="${i + 1}" aria-label="Split after ${ch}"></button>`
                  : '';
              return `<span class="split-char">${ch}</span>${gap}`;
            })
            .join('');

          this.container.innerHTML = `
            <div class="word-layout">
              <div class="game-hud">
                <span class="hud-pill">Puzzle ${idx + 1} / ${tasks.length}</span>
                <span class="hud-pill hud-pill--muted">Word Segmentation</span>
              </div>
              <h3 class="word-prompt">${t.prompt}</h3>
              <div class="split-strip" id="split-strip">${pieces}</div>
              <button type="button" class="brutal-btn brutal-btn--yellow" id="split-submit-btn">
                Confirm Split &rarr;
              </button>
            </div>
          `;

          document.getElementById('split-strip').addEventListener('click', (e) => {
            const gap = e.target.closest('.split-gap');
            if (!gap) return;
            const pos = Number(gap.dataset.pos);
            if (selectedBreaks.has(pos)) {
              selectedBreaks.delete(pos);
              gap.classList.remove('is-selected');
            } else {
              selectedBreaks.add(pos);
              gap.classList.add('is-selected');
            }
          });

          document.getElementById('split-submit-btn').addEventListener('click', () => {
            rts.push(Math.round(performance.now() - startTime));
            const chosen = Array.from(selectedBreaks).sort((a, b) => a - b);
            const isMatch =
              chosen.length === t.correctBreaks.length &&
              chosen.every((v, i) => v === t.correctBreaks[i]);
            if (isMatch) correct += 1;
            idx += 1;
            renderTask();
          });
        } else if (t.type === 'unscramble') {
          let built = [];

          this.container.innerHTML = `
            <div class="word-layout">
              <div class="game-hud">
                <span class="hud-pill">Puzzle ${idx + 1} / ${tasks.length}</span>
                <span class="hud-pill hud-pill--muted">Unscramble</span>
              </div>
              <h3 class="word-prompt">${t.prompt}</h3>
              <div class="unscramble-slots" id="unscramble-slots">
                ${t.letters.map(() => `<span class="letter-slot"></span>`).join('')}
              </div>
              <div class="unscramble-tiles" id="unscramble-tiles">
                ${t.letters
                  .map(
                    (ch, i) =>
                      `<button type="button" class="brutal-btn brutal-btn--white tile-btn" data-idx="${i}" data-ch="${ch}">${ch}</button>`
                  )
                  .join('')}
              </div>
              <div class="unscramble-actions">
                <button type="button" class="brutal-btn brutal-btn--white" id="unscramble-clear-btn">Clear</button>
                <button type="button" class="brutal-btn brutal-btn--yellow" id="unscramble-submit-btn" disabled>Submit Word &rarr;</button>
              </div>
            </div>
          `;

          const slotsEl = document.getElementById('unscramble-slots');
          const tilesEl = document.getElementById('unscramble-tiles');
          const clearBtn = document.getElementById('unscramble-clear-btn');
          const submitBtn = document.getElementById('unscramble-submit-btn');

          const syncSlots = () => {
            const slots = slotsEl.querySelectorAll('.letter-slot');
            slots.forEach((s, i) => {
              s.textContent = built[i] ? built[i].ch : '';
            });
            submitBtn.disabled = built.length !== t.letters.length;
          };

          tilesEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.tile-btn');
            if (!btn || btn.disabled) return;
            btn.disabled = true;
            built.push({ idx: btn.dataset.idx, ch: btn.dataset.ch });
            syncSlots();
          });

          clearBtn.addEventListener('click', () => {
            built = [];
            tilesEl.querySelectorAll('.tile-btn').forEach((b) => {
              b.disabled = false;
            });
            syncSlots();
          });

          submitBtn.addEventListener('click', () => {
            rts.push(Math.round(performance.now() - startTime));
            const word = built.map((b) => b.ch).join('');
            if (word === t.answer) correct += 1;
            idx += 1;
            renderTask();
          });
        }
      };

      renderTask();
    }

    /* ======================================================================
       GAME 4: SEQUENCE FLASH (Forward & Reverse Grid Span — Working Memory)
       ====================================================================== */
    runGame4SequenceFlash() {
      this.clearLocalTimers();

      const levels = [
        { mode: 'forward', length: 3 },
        { mode: 'forward', length: 4 },
        { mode: 'forward', length: 5 },
        { mode: 'reverse', length: 3 },
        { mode: 'reverse', length: 4 }
      ];

      let lvlIdx = 0;
      let maxForward = 0;
      let maxReverse = 0;
      let correctRounds = 0;
      const latencies = [];

      const makeSeq = (len) => {
        const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        const seq = [];
        for (let i = 0; i < len; i += 1) {
          const pick = Math.floor(Math.random() * pool.length);
          seq.push(pool.splice(pick, 1)[0]);
        }
        return seq;
      };

      const startLevel = () => {
        this.clearLocalTimers();
        if (lvlIdx >= levels.length) {
          this.results.sequenceFlash = {
            roundsCorrect: correctRounds,
            totalRounds: levels.length,
            accuracy: pct(correctRounds, levels.length),
            maxForwardSpan: maxForward,
            maxReverseSpan: maxReverse,
            meanLatency: mean(latencies)
          };
          this.finishCurrentGame();
          return;
        }

        const lvl = levels[lvlIdx];
        const seq = makeSeq(lvl.length);
        const expected = lvl.mode === 'reverse' ? [...seq].reverse() : [...seq];
        let inputEnabled = false;
        let userClicks = [];
        let inputStart = 0;

        this.container.innerHTML = `
          <div class="seq-layout">
            <div class="game-hud">
              <span class="hud-pill">Round ${lvlIdx + 1} / ${levels.length}</span>
              <span class="hud-pill ${lvl.mode === 'reverse' ? 'hud-pill--yellow' : 'hud-pill--mint'}">
                ${lvl.mode === 'reverse' ? 'REVERSE ORDER (Backwards!)' : 'FORWARD ORDER'}
              </span>
            </div>
            <p class="seq-status" id="seq-status">Watch the pattern...</p>
            <div class="seq-grid" id="seq-grid">
              ${Array.from({ length: 9 })
                .map((_, i) => `<button type="button" class="seq-tile" data-tile="${i}" aria-label="Tile ${i + 1}"></button>`)
                .join('')}
            </div>
          </div>
        `;

        const statusEl = document.getElementById('seq-status');
        const gridEl = document.getElementById('seq-grid');
        const tiles = gridEl.querySelectorAll('.seq-tile');

        // Animate sequence playback
        seq.forEach((tileNum, step) => {
          this.setTimeout(() => {
            tiles[tileNum].classList.add('is-lit');
            this.setTimeout(() => {
              tiles[tileNum].classList.remove('is-lit');
            }, 520);
          }, 550 + step * 760);
        });

        const totalPlaybackMs = 550 + seq.length * 760 + 180;
        this.setTimeout(() => {
          inputEnabled = true;
          inputStart = performance.now();
          statusEl.textContent =
            lvl.mode === 'reverse'
              ? `Now click the ${lvl.length} tiles in REVERSE order!`
              : `Now click the ${lvl.length} tiles in the SAME order!`;
        }, totalPlaybackMs);

        gridEl.addEventListener('click', (e) => {
          if (!inputEnabled) return;
          const btn = e.target.closest('.seq-tile');
          if (!btn) return;
          const num = Number(btn.dataset.tile);
          userClicks.push(num);
          btn.classList.add('is-picked');
          this.setTimeout(() => btn.classList.remove('is-picked'), 220);

          if (userClicks.length === expected.length) {
            inputEnabled = false;
            latencies.push(Math.round(performance.now() - inputStart));
            const isCorrect = expected.every((v, i) => v === userClicks[i]);
            if (isCorrect) {
              correctRounds += 1;
              if (lvl.mode === 'forward') maxForward = Math.max(maxForward, lvl.length);
              else maxReverse = Math.max(maxReverse, lvl.length);
              statusEl.textContent = 'Correct!';
            } else {
              statusEl.textContent = 'Not quite — moving to next round...';
            }
            this.setTimeout(() => {
              lvlIdx += 1;
              startLevel();
            }, 650);
          }
        });
      };

      startLevel();
    }

    /* ======================================================================
       GAME 5: RULE SHIFT & EXPRESSION MATCH (Flexibility + Social Cues)
       ====================================================================== */
    runGame5FlexSocial() {
      this.clearLocalTimers();

      // Part A: 10 sorting trials (5 by COLOR, then rule switches to SHAPE for 5 trials)
      const sortCards = [
        { color: 'Red', hex: '#EF4444', shape: 'Circle' },
        { color: 'Blue', hex: '#3B82F6', shape: 'Square' },
        { color: 'Red', hex: '#EF4444', shape: 'Square' },
        { color: 'Blue', hex: '#3B82F6', shape: 'Circle' },
        { color: 'Red', hex: '#EF4444', shape: 'Circle' },
        // Rule shifts here to SHAPE
        { color: 'Blue', hex: '#3B82F6', shape: 'Circle' },
        { color: 'Red', hex: '#EF4444', shape: 'Square' },
        { color: 'Red', hex: '#EF4444', shape: 'Circle' },
        { color: 'Blue', hex: '#3B82F6', shape: 'Square' },
        { color: 'Red', hex: '#EF4444', shape: 'Square' }
      ];

      // Part B: 4 everyday middle-school social expression scenarios
      const socialScenarios = [
        {
          text: 'You practiced your presentation all week, and the whole class claps loudly when you finish.',
          options: ['proud', 'worried', 'frustrated', 'confused'],
          answer: 'proud'
        },
        {
          text: 'The teacher hands back a surprise quiz you did not know was happening today.',
          options: ['happy', 'surprised', 'proud', 'frustrated'],
          answer: 'surprised'
        },
        {
          text: 'Your friend explains the rules to a new board game, but none of the steps seem to make sense.',
          options: ['happy', 'proud', 'confused', 'surprised'],
          answer: 'confused'
        },
        {
          text: 'You tried to solve the same math problem four times and keep getting a different answer.',
          options: ['frustrated', 'happy', 'proud', 'surprised'],
          answer: 'frustrated'
        }
      ];

      let sortIdx = 0;
      let sortCorrect = 0;
      let switchCorrect = 0;
      let perseverativeErrors = 0;
      const sortRts = [];

      const renderSortTrial = () => {
        if (sortIdx >= sortCards.length) {
          startSocialPart();
          return;
        }

        const rule = sortIdx < 5 ? 'COLOR' : 'SHAPE';
        const card = sortCards[sortIdx];
        const startTime = performance.now();

        const binLeft =
          rule === 'COLOR'
            ? { label: 'RED', value: 'Red' }
            : { label: 'CIRCLE', value: 'Circle' };
        const binRight =
          rule === 'COLOR'
            ? { label: 'BLUE', value: 'Blue' }
            : { label: 'SQUARE', value: 'Square' };

        const shapeHTML =
          card.shape === 'Circle'
            ? `<div class="cpt-shape cpt-circle" style="background:${card.hex}"></div>`
            : `<div class="cpt-shape cpt-square" style="background:${card.hex}"></div>`;

        this.container.innerHTML = `
          <div class="flex-layout">
            <div class="game-hud">
              <span class="hud-pill">Part A: Card ${sortIdx + 1} / ${sortCards.length}</span>
              <span class="hud-pill hud-pill--yellow">ACTIVE RULE: SORT BY ${rule}</span>
            </div>

            <div class="flex-card-stage">${shapeHTML}</div>

            <div class="flex-bins">
              <button type="button" class="brutal-btn brutal-btn--white flex-bin-btn" data-val="${binLeft.value}">
                ${binLeft.label}
              </button>
              <button type="button" class="brutal-btn brutal-btn--white flex-bin-btn" data-val="${binRight.value}">
                ${binRight.label}
              </button>
            </div>
          </div>
        `;

        this.container.querySelectorAll('.flex-bin-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            sortRts.push(Math.round(performance.now() - startTime));
            const chosen = btn.dataset.val;
            const correctVal = rule === 'COLOR' ? card.color : card.shape;

            if (chosen === correctVal) {
              sortCorrect += 1;
              if (sortIdx >= 5) switchCorrect += 1;
            } else if (sortIdx >= 5) {
              perseverativeErrors += 1;
            }

            sortIdx += 1;
            renderSortTrial();
          });
        });
      };

      let socialIdx = 0;
      let socialCorrect = 0;
      const socialRts = [];

      const startSocialPart = () => {
        if (socialIdx >= socialScenarios.length) {
          this.results.flexSocial = {
            sortAccuracy: pct(sortCorrect, sortCards.length),
            switchAccuracy: pct(switchCorrect, 5),
            perseverativeErrors,
            socialCorrect,
            socialTotal: socialScenarios.length,
            socialAccuracy: pct(socialCorrect, socialScenarios.length),
            meanRT: mean([...sortRts, ...socialRts])
          };
          this.finishCurrentGame();
          return;
        }

        const sc = socialScenarios[socialIdx];
        const startTime = performance.now();

        this.container.innerHTML = `
          <div class="social-layout">
            <div class="game-hud">
              <span class="hud-pill">Part B: Scenario ${socialIdx + 1} / ${socialScenarios.length}</span>
              <span class="hud-pill hud-pill--mint">Expression Match</span>
            </div>
            <p class="social-scenario">&ldquo;${sc.text}&rdquo;</p>
            <div class="emotion-grid">
              ${sc.options
                .map(
                  (emo) => `
                <button type="button" class="emotion-card" data-emo="${emo}">
                  ${faceSVG(emo)}
                  <span class="emotion-label">${emo.charAt(0).toUpperCase() + emo.slice(1)}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>
        `;

        this.container.querySelectorAll('.emotion-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            socialRts.push(Math.round(performance.now() - startTime));
            if (btn.dataset.emo === sc.answer) socialCorrect += 1;
            socialIdx += 1;
            startSocialPart();
          });
        });
      };

      renderSortTrial();
    }

    /* ======================================================================
       SET 6 (OPTIONAL · AUDIO): SOUND & PSEUDO-WORD MATCH (Dyslexia)
       ====================================================================== */
    speakText(text) {
      if (!window.speechSynthesis) return false;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = 0.88;
      window.speechSynthesis.speak(utter);
      return true;
    }

    showAudioPreflight(game) {
      const hasSpeech = 'speechSynthesis' in window;
      this.container.innerHTML = `
        <div class="game-intro-box">
          <span class="brutal-badge brutal-badge--sky">${game.tag}</span>
          <h2 class="game-title">${game.title}</h2>
          <p class="game-instructions">${game.instructions}</p>
          <div class="optional-preflight-actions">
            ${
              hasSpeech
                ? `<button type="button" class="brutal-btn brutal-btn--white" id="audio-test-btn">Play Test Sound</button>
                   <button type="button" class="brutal-btn brutal-btn--yellow" id="audio-start-btn">I Can Hear &mdash; Start Set 6 &rarr;</button>`
                : `<p class="form-error">Speech audio is not supported in this browser.</p>`
            }
            <button type="button" class="brutal-btn brutal-btn--white" id="audio-skip-btn">
              Skip Audio Set &rarr;
            </button>
          </div>
        </div>
      `;

      const testBtn = document.getElementById('audio-test-btn');
      if (testBtn) {
        testBtn.addEventListener('click', () => {
          this.speakText('Sound check. Ready to begin.');
        });
      }

      const startBtn = document.getElementById('audio-start-btn');
      if (startBtn) {
        startBtn.addEventListener('click', () => this.runGame6AudioDecoding());
      }

      document.getElementById('audio-skip-btn').addEventListener('click', () => {
        this.results.audioDecoding = { skipped: true };
        this.finishCurrentGame();
      });
    }

    runGame6AudioDecoding() {
      this.clearLocalTimers();

      const items = [
        { spoken: 'plam', options: ['plam', 'blam', 'plan', 'pram'], answer: 'plam' },
        { spoken: 'gril', options: ['glir', 'gril', 'grin', 'grel'], answer: 'gril' },
        { spoken: 'boda', options: ['boba', 'bota', 'boda', 'doba'], answer: 'boda' },
        { spoken: 'pamata', options: ['mapata', 'pamada', 'pamata', 'damata'], answer: 'pamata' },
        { spoken: 'blen', options: ['plen', 'blen', 'bren', 'dlen'], answer: 'blen' },
        { spoken: 'danama', options: ['danama', 'damana', 'banama', 'nadama'], answer: 'danama' }
      ];

      let idx = 0;
      let correct = 0;
      let replays = 0;
      const rts = [];

      const renderAudioItem = () => {
        if (idx >= items.length) {
          this.results.audioDecoding = {
            skipped: false,
            correct,
            total: items.length,
            accuracy: pct(correct, items.length),
            replays,
            meanRT: mean(rts)
          };
          this.finishCurrentGame();
          return;
        }

        const item = items[idx];
        const startTime = performance.now();

        this.container.innerHTML = `
          <div class="word-layout">
            <div class="game-hud">
              <span class="hud-pill">Sound ${idx + 1} / ${items.length}</span>
              <button type="button" class="hud-pill hud-pill--yellow" id="audio-replay-btn">
                Replay Sound
              </button>
            </div>
            <h3 class="word-prompt">Listen carefully and pick the matching spelling:</h3>
            <div class="word-options">
              ${item.options
                .map(
                  (opt) =>
                    `<button type="button" class="brutal-btn brutal-btn--white word-opt-btn" data-val="${opt}">${opt}</button>`
                )
                .join('')}
            </div>
          </div>
        `;

        this.speakText(item.spoken);

        document.getElementById('audio-replay-btn').addEventListener('click', () => {
          replays += 1;
          this.speakText(item.spoken);
        });

        this.container.querySelectorAll('.word-opt-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            rts.push(Math.round(performance.now() - startTime));
            if (btn.dataset.val === item.answer) correct += 1;
            idx += 1;
            renderAudioItem();
          });
        });
      };

      renderAudioItem();
    }

    /* ======================================================================
       SET 7 (OPTIONAL · READING & WEBCAM): READING PASSAGE + MOTION TRACKER
       ====================================================================== */
    showReadingCameraPreflight(game) {
      this.container.innerHTML = `
        <div class="game-intro-box">
          <span class="brutal-badge brutal-badge--sky">${game.tag}</span>
          <h2 class="game-title">${game.title}</h2>
          <p class="game-instructions">${game.instructions}</p>
          <p class="form-error" id="camera-preflight-msg"></p>
          <div class="optional-preflight-actions">
            <button type="button" class="brutal-btn brutal-btn--yellow" id="cam-enable-btn">
              Enable Webcam &amp; Start Reading &rarr;
            </button>
            <button type="button" class="brutal-btn brutal-btn--mint" id="cam-reading-only-btn">
              Start Reading Without Camera &rarr;
            </button>
            <button type="button" class="brutal-btn brutal-btn--white" id="cam-skip-btn">
              Skip Set 7 &amp; Submit Test
            </button>
          </div>
        </div>
      `;

      const msgEl = document.getElementById('camera-preflight-msg');

      document.getElementById('cam-enable-btn').addEventListener('click', async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          msgEl.textContent = 'No webcam API available in this browser. Starting reading without camera.';
          this.setTimeout(() => this.runGame7ReadingCamera(false), 900);
          return;
        }
        try {
          this.cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: 'user' },
            audio: false
          });
          this.runGame7ReadingCamera(true);
        } catch (_) {
          msgEl.textContent = 'Camera unavailable or permission declined. You can continue without camera or skip.';
        }
      });

      document.getElementById('cam-reading-only-btn').addEventListener('click', () => {
        this.runGame7ReadingCamera(false);
      });

      document.getElementById('cam-skip-btn').addEventListener('click', () => {
        this.results.readingCamera = { skipped: true };
        this.finishCurrentGame();
      });
    }

    runGame7ReadingCamera(useCamera) {
      // Passage (~105 words, Grade 6-7 readability)
      const passageText =
        'Every autumn, thousands of monarch butterflies leave northern gardens and begin a journey of nearly three thousand kilometers toward warm mountain forests. Unlike birds that learn routes from older flocks, each monarch flies the path for the very first time. Scientists discovered that these butterflies use the angle of the sun like a compass and also carry a tiny internal clock inside their antennae. When clouds hide the sky, they still stay on course. Along the way, they rest on tall trees and drink nectar from wildflowers to store enough energy for the final climb into the cool pine branches.';

      const wordCount = passageText.split(/\s+/).length;

      const questions = [
        {
          q: 'How do monarch butterflies navigate during their journey?',
          options: [
            'By following older flocks of birds',
            'Using the angle of the sun and an internal clock',
            'By memorizing street lights at night',
            'By riding ocean wind currents'
          ],
          answer: 1
        },
        {
          q: 'Where is the butterfly’s internal clock located according to the passage?',
          options: ['In its wings', 'In its antennae', 'In its legs', 'In its eyes'],
          answer: 1
        },
        {
          q: 'Why do monarchs stop at wildflowers along the way?',
          options: [
            'To hide from rainstorms',
            'To build winter nests',
            'To drink nectar and store energy',
            'To wait for spring'
          ],
          answer: 2
        }
      ];

      const readStart = performance.now();
      let motionSamples = 0;
      let activeSamples = 0;
      let microevents = 0;

      this.container.innerHTML = `
        <div class="reading-layout">
          <div class="game-hud">
            <span class="hud-pill">Silent Reading Passage</span>
            <span class="hud-pill ${useCamera ? 'hud-pill--mint' : 'hud-pill--muted'}">
              ${useCamera ? 'Webcam Motion Active (On-Device Only)' : 'Camera Off · Reading Only'}
            </span>
          </div>

          <div class="reading-body-wrap ${useCamera ? 'has-cam' : ''}">
            <article class="reading-passage" id="reading-passage-text">
              <p>${passageText}</p>
            </article>
            ${
              useCamera
                ? `<div class="cam-preview-box">
                     <video id="motion-video" autoplay muted playsinline></video>
                     <span class="cam-privacy-tag">On-device only</span>
                   </div>`
                : ''
            }
          </div>

          <button type="button" class="brutal-btn brutal-btn--yellow" id="reading-done-btn">
            I Finished Reading &rarr;
          </button>
        </div>
      `;

      // Lightweight client-side frame-diff motion tracker (zero video stored)
      if (useCamera && this.cameraStream) {
        const videoEl = document.getElementById('motion-video');
        if (videoEl) {
          videoEl.srcObject = this.cameraStream;
          const offCanvas = document.createElement('canvas');
          offCanvas.width = 64;
          offCanvas.height = 48;
          const ctx = offCanvas.getContext('2d', { willReadFrequently: true });
          let prevFrame = null;

          this.setInterval(() => {
            if (!ctx || videoEl.readyState < 2) return;
            ctx.drawImage(videoEl, 0, 0, 64, 48);
            const curr = ctx.getImageData(0, 0, 64, 48).data;
            if (prevFrame) {
              let diffSum = 0;
              for (let i = 0; i < curr.length; i += 16) {
                diffSum += Math.abs(curr[i] - prevFrame[i]);
              }
              const avgDiff = diffSum / (curr.length / 16);
              motionSamples += 1;
              if (avgDiff > 8.5) {
                activeSamples += 1;
                microevents += 1;
              }
            }
            prevFrame = new Uint8ClampedArray(curr);
          }, 250);
        }
      }

      document.getElementById('reading-done-btn').addEventListener('click', () => {
        const readSec = Math.max(1, (performance.now() - readStart) / 1000);
        const wpm = Math.round((wordCount / readSec) * 60);

        // Immediately release webcam when moving to comprehension questions
        this.clearLocalTimers();

        let qIdx = 0;
        let compCorrect = 0;

        const renderQuestion = () => {
          if (qIdx >= questions.length) {
            this.results.readingCamera = {
              skipped: false,
              wpm,
              readSec: Math.round(readSec),
              compCorrect,
              compTotal: questions.length,
              compAccuracy: pct(compCorrect, questions.length),
              cameraUsed: useCamera,
              microevents: useCamera ? microevents : null,
              timeActivePct: useCamera ? pct(activeSamples, motionSamples) : null
            };
            this.finishCurrentGame();
            return;
          }

          const qObj = questions[qIdx];
          this.container.innerHTML = `
            <div class="word-layout">
              <div class="game-hud">
                <span class="hud-pill">Comprehension ${qIdx + 1} / ${questions.length}</span>
              </div>
              <h3 class="word-prompt">${qObj.q}</h3>
              <div class="comp-options">
                ${qObj.options
                  .map(
                    (opt, i) =>
                      `<button type="button" class="brutal-btn brutal-btn--white comp-opt-btn" data-idx="${i}">${opt}</button>`
                  )
                  .join('')}
              </div>
            </div>
          `;

          this.container.querySelectorAll('.comp-opt-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (Number(btn.dataset.idx) === qObj.answer) compCorrect += 1;
              qIdx += 1;
              renderQuestion();
            });
          });
        };

        renderQuestion();
      });
    }
  }

  global.CogniNeevTests = { TestRunner };
})(window);
