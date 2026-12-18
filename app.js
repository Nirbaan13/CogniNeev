/**
 * CogniNeev — Layout & Interactive Shell Logic
 * Handles navigation (Home / Student / Counselor), timed 5-module student test shell,
 * and counselor school-scoped directory login & filtering.
 */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     Five Screening Modules (Shell Definitions — Ready for Test Content)
     ------------------------------------------------------------------------ */
  const TEST_MODULES = [
    {
      index: 0,
      code: '01',
      title: 'Module 1: Signal Catch',
      domain: 'Attention & Impulse Control (ADHD)',
      durationSec: 180,
      durationLabel: '3 min timed',
      placeholderHeading: 'Signal Catch — Test Canvas Ready',
      placeholderDesc:
        'Reserved for the timed Go/No-Go reaction game. Measures sustained attention, omission errors, and impulse control.'
    },
    {
      index: 1,
      code: '02',
      title: 'Module 2: Sound & Word Match',
      domain: 'Phonological Decoding (Dyslexia)',
      durationSec: 240,
      durationLabel: '4 min timed',
      placeholderHeading: 'Sound & Word Match — Test Canvas Ready',
      placeholderDesc:
        'Reserved for phoneme-to-letter and pseudo-word matching items. Screens for early reading and decoding friction.'
    },
    {
      index: 2,
      code: '03',
      title: 'Module 3: Pattern Recall',
      domain: 'Working Memory & Sequencing (ADHD & Dyslexia)',
      durationSec: 180,
      durationLabel: '3 min timed',
      placeholderHeading: 'Pattern Recall — Test Canvas Ready',
      placeholderDesc:
        'Reserved for forward and reverse visual-sequence recall rounds. Evaluates short-term working memory span.'
    },
    {
      index: 3,
      code: '04',
      title: 'Module 4: Symbol Sprint',
      domain: 'Rapid Naming & Visual Tracking (Dyslexia)',
      durationSec: 180,
      durationLabel: '3 min timed',
      placeholderHeading: 'Symbol Sprint — Test Canvas Ready',
      placeholderDesc:
        'Reserved for left-to-right scanning and rapid symbol/letter naming. Detects visual tracking and naming speed patterns.'
    },
    {
      index: 4,
      code: '05',
      title: 'Module 5: Rule Shift',
      domain: 'Task Switching & Processing Speed (Executive Function)',
      durationSec: 180,
      durationLabel: '3 min timed',
      placeholderHeading: 'Rule Shift — Test Canvas Ready',
      placeholderDesc:
        'Reserved for the adaptive rule-switching sorting task. Measures cognitive flexibility and processing speed.'
    }
  ];

  /* ------------------------------------------------------------------------
     App State
     ------------------------------------------------------------------------ */
  const state = {
    activeView: 'home',
    studentSession: {
      schoolId: '',
      currentStep: 0,
      remainingSec: TEST_MODULES[0].durationSec,
      timerId: null
    },
    counselorSession: {
      authenticated: false,
      schoolName: '',
      schoolCode: ''
    },
    // Intentionally empty dataset — ready for real school/student data
    students: []
  };

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const navButtons = document.querySelectorAll('[data-nav]');
  const topNavLinks = document.querySelectorAll('.nav-link');
  const views = {
    home: document.getElementById('view-home'),
    student: document.getElementById('view-student'),
    counselor: document.getElementById('view-counselor')
  };

  // Student DOM
  const studentStages = {
    login: document.getElementById('student-login-stage'),
    test: document.getElementById('student-test-stage'),
    complete: document.getElementById('student-complete-stage')
  };
  const studentLoginForm = document.getElementById('student-login-form');
  const studentSchoolInput = document.getElementById('student-school-id');
  const studentPasswordInput = document.getElementById('student-password');
  const studentLoginError = document.getElementById('student-login-error');

  const activeSchoolBadge = document.getElementById('active-school-badge');
  const testStepLabel = document.getElementById('test-step-label');
  const testTimerDisplay = document.getElementById('test-timer-display');
  const stepChips = document.querySelectorAll('.step-chip');
  const canvasModuleDomain = document.getElementById('canvas-module-domain');
  const canvasModuleTitle = document.getElementById('canvas-module-title');
  const canvasModuleDuration = document.getElementById('canvas-module-duration');
  const canvasIconBox = document.querySelector('.canvas-icon-box');
  const placeholderHeading = document.getElementById('placeholder-heading');
  const placeholderDesc = document.getElementById('placeholder-desc');

  const testExitBtn = document.getElementById('test-exit-btn');
  const testPrevBtn = document.getElementById('test-prev-btn');
  const testNextBtn = document.getElementById('test-next-btn');
  const testSubmitBtn = document.getElementById('test-submit-btn');
  const completeSchoolId = document.getElementById('complete-school-id');
  const completeNewBtn = document.getElementById('complete-new-btn');

  // Counselor DOM
  const counselorStages = {
    login: document.getElementById('counselor-login-stage'),
    workspace: document.getElementById('counselor-workspace-stage')
  };
  const counselorLoginForm = document.getElementById('counselor-login-form');
  const counselorSchoolNameInput = document.getElementById('counselor-school-name');
  const counselorSchoolCodeInput = document.getElementById('counselor-school-code');
  const counselorPasswordInput = document.getElementById('counselor-password');
  const counselorLoginError = document.getElementById('counselor-login-error');

  const workspaceSchoolCode = document.getElementById('workspace-school-code');
  const workspaceSchoolName = document.getElementById('workspace-school-name');
  const recordCountLabel = document.getElementById('record-count-label');
  const counselorLogoutBtn = document.getElementById('counselor-logout-btn');
  const studentSearchInput = document.getElementById('student-search-input');
  const classFilterSelect = document.getElementById('class-filter-select');
  const statusFilterSelect = document.getElementById('status-filter-select');
  const studentTableBody = document.getElementById('student-table-body');
  const emptyDatabaseState = document.getElementById('empty-database-state');

  /* ------------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------------ */
  function setActiveView(viewName) {
    if (!views[viewName]) return;

    state.activeView = viewName;

    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('is-active', key === viewName);
    });

    topNavLinks.forEach((btn) => {
      const isCurrent = btn.dataset.nav === viewName;
      btn.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    if (window.location.hash !== '#' + viewName) {
      history.replaceState(null, '', '#' + viewName);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  navButtons.forEach((el) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      const target = el.dataset.nav;
      if (target) setActiveView(target);
    });
  });

  /* ------------------------------------------------------------------------
     Student Portal Logic
     ------------------------------------------------------------------------ */
  function setStudentStage(stageName) {
    Object.entries(studentStages).forEach(([key, el]) => {
      el.classList.toggle('is-active', key === stageName);
    });
  }

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function stopTimer() {
    if (state.studentSession.timerId !== null) {
      clearInterval(state.studentSession.timerId);
      state.studentSession.timerId = null;
    }
  }

  function startTimer(seconds) {
    stopTimer();
    state.studentSession.remainingSec = seconds;
    testTimerDisplay.textContent = formatTime(state.studentSession.remainingSec);

    state.studentSession.timerId = setInterval(() => {
      if (state.studentSession.remainingSec > 0) {
        state.studentSession.remainingSec -= 1;
        testTimerDisplay.textContent = formatTime(state.studentSession.remainingSec);
      } else {
        stopTimer();
      }
    }, 1000);
  }

  function renderTestModule(stepIndex) {
    const mod = TEST_MODULES[stepIndex];
    if (!mod) return;

    state.studentSession.currentStep = stepIndex;

    testStepLabel.textContent = `Module ${stepIndex + 1} of ${TEST_MODULES.length}`;
    canvasModuleDomain.textContent = mod.domain;
    canvasModuleTitle.textContent = mod.title;
    canvasModuleDuration.textContent = mod.durationLabel;
    canvasIconBox.textContent = mod.code;
    placeholderHeading.textContent = mod.placeholderHeading;
    placeholderDesc.textContent = mod.placeholderDesc;

    stepChips.forEach((chip, idx) => {
      chip.classList.toggle('is-current', idx === stepIndex);
      chip.classList.toggle('is-done', idx < stepIndex);
    });

    testPrevBtn.disabled = stepIndex === 0;

    const isLast = stepIndex === TEST_MODULES.length - 1;
    testNextBtn.classList.toggle('is-hidden', isLast);
    testSubmitBtn.classList.toggle('is-hidden', !isLast);

    startTimer(mod.durationSec);
  }

  studentLoginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const schoolId = studentSchoolInput.value.trim();
    const password = studentPasswordInput.value.trim();

    if (!schoolId || !password) {
      studentLoginError.textContent = 'Please enter both your School ID and Student Password to start.';
      return;
    }

    studentLoginError.textContent = '';
    state.studentSession.schoolId = schoolId.toUpperCase();
    activeSchoolBadge.textContent = state.studentSession.schoolId;

    setStudentStage('test');
    renderTestModule(0);
  });

  stepChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const targetStep = Number(chip.dataset.step);
      if (!Number.isNaN(targetStep)) {
        renderTestModule(targetStep);
      }
    });
  });

  testPrevBtn.addEventListener('click', () => {
    if (state.studentSession.currentStep > 0) {
      renderTestModule(state.studentSession.currentStep - 1);
    }
  });

  testNextBtn.addEventListener('click', () => {
    if (state.studentSession.currentStep < TEST_MODULES.length - 1) {
      renderTestModule(state.studentSession.currentStep + 1);
    }
  });

  testSubmitBtn.addEventListener('click', () => {
    stopTimer();
    completeSchoolId.textContent = state.studentSession.schoolId;
    setStudentStage('complete');
  });

  function resetStudentSession() {
    stopTimer();
    studentLoginForm.reset();
    studentLoginError.textContent = '';
    setStudentStage('login');
  }

  testExitBtn.addEventListener('click', resetStudentSession);
  completeNewBtn.addEventListener('click', resetStudentSession);

  /* ------------------------------------------------------------------------
     Counselor Portal Logic
     ------------------------------------------------------------------------ */
  function setCounselorStage(stageName) {
    Object.entries(counselorStages).forEach(([key, el]) => {
      el.classList.toggle('is-active', key === stageName);
    });
  }

  function renderStudentDirectory() {
    const query = studentSearchInput.value.trim().toLowerCase();
    const classFilter = classFilterSelect.value;
    const statusFilter = statusFilterSelect.value;

    const filtered = state.students.filter((student) => {
      const matchesQuery =
        !query ||
        student.name.toLowerCase().includes(query) ||
        student.id.toLowerCase().includes(query);
      const matchesClass = classFilter === 'all' || student.className === classFilter;
      const matchesStatus = statusFilter === 'all' || student.status === statusFilter;
      return matchesQuery && matchesClass && matchesStatus;
    });

    recordCountLabel.textContent =
      filtered.length === 1 ? '1 student' : `${filtered.length} students`;

    studentTableBody.innerHTML = '';

    if (filtered.length === 0) {
      emptyDatabaseState.classList.remove('is-hidden');
      return;
    }

    emptyDatabaseState.classList.add('is-hidden');

    filtered.forEach((student) => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><strong>${student.name}</strong></td>
        <td>${student.id}</td>
        <td>${student.className}</td>
        <td>${student.date}</td>
        <td>${student.status}</td>
        <td class="col-action">
          <button type="button" class="btn btn-secondary btn-sm">Open Report</button>
        </td>
      `;
      studentTableBody.appendChild(row);
    });
  }

  counselorLoginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const schoolName = counselorSchoolNameInput.value.trim();
    const schoolCode = counselorSchoolCodeInput.value.trim();
    const password = counselorPasswordInput.value.trim();

    if (!schoolName || !schoolCode || !password) {
      counselorLoginError.textContent =
        'Please enter your School Name, School Code, and Counselor Personal Password.';
      return;
    }

    counselorLoginError.textContent = '';
    state.counselorSession = {
      authenticated: true,
      schoolName,
      schoolCode: schoolCode.toUpperCase()
    };

    workspaceSchoolName.textContent = state.counselorSession.schoolName;
    workspaceSchoolCode.textContent = state.counselorSession.schoolCode;

    setCounselorStage('workspace');
    renderStudentDirectory();
  });

  counselorLogoutBtn.addEventListener('click', () => {
    state.counselorSession = {
      authenticated: false,
      schoolName: '',
      schoolCode: ''
    };
    counselorLoginForm.reset();
    studentSearchInput.value = '';
    classFilterSelect.value = 'all';
    statusFilterSelect.value = 'all';
    setCounselorStage('login');
  });

  studentSearchInput.addEventListener('input', renderStudentDirectory);
  classFilterSelect.addEventListener('change', renderStudentDirectory);
  statusFilterSelect.addEventListener('change', renderStudentDirectory);

  /* ------------------------------------------------------------------------
     Initial Route Sync
     ------------------------------------------------------------------------ */
  const initialHash = window.location.hash.replace('#', '');
  if (views[initialHash]) {
    setActiveView(initialHash);
  }
})();
