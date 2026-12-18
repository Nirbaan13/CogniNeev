/**
 * CogniNeev — Layout & Navigation Logic
 * Handles Home / Student / Counselor views, 5-part timed test shell,
 * and counselor school-scoped directory login & filtering.
 */

(function () {
  'use strict';

  const TOTAL_PARTS = 5;

  const state = {
    activeView: 'home',
    studentSession: {
      schoolId: '',
      currentStep: 0,
      elapsedSec: 0,
      timerId: null
    },
    counselorSession: {
      authenticated: false,
      schoolName: '',
      schoolCode: ''
    },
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
  const canvasModuleTitle = document.getElementById('canvas-module-title');
  const canvasIconBox = document.querySelector('.canvas-icon-box');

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

  function startSessionTimer() {
    stopTimer();
    state.studentSession.elapsedSec = 0;
    testTimerDisplay.textContent = formatTime(0);

    state.studentSession.timerId = setInterval(() => {
      state.studentSession.elapsedSec += 1;
      testTimerDisplay.textContent = formatTime(state.studentSession.elapsedSec);
    }, 1000);
  }

  function renderTestPart(stepIndex) {
    if (stepIndex < 0 || stepIndex >= TOTAL_PARTS) return;

    state.studentSession.currentStep = stepIndex;
    const partNumber = stepIndex + 1;

    testStepLabel.textContent = `Part ${partNumber} of ${TOTAL_PARTS}`;
    canvasModuleTitle.textContent = `Part ${partNumber}`;
    canvasIconBox.textContent = String(partNumber).padStart(2, '0');

    stepChips.forEach((chip, idx) => {
      chip.classList.toggle('is-current', idx === stepIndex);
      chip.classList.toggle('is-done', idx < stepIndex);
    });

    testPrevBtn.disabled = stepIndex === 0;

    const isLast = stepIndex === TOTAL_PARTS - 1;
    testNextBtn.classList.toggle('is-hidden', isLast);
    testSubmitBtn.classList.toggle('is-hidden', !isLast);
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
    renderTestPart(0);
    startSessionTimer();
  });

  stepChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const targetStep = Number(chip.dataset.step);
      if (!Number.isNaN(targetStep)) {
        renderTestPart(targetStep);
      }
    });
  });

  testPrevBtn.addEventListener('click', () => {
    if (state.studentSession.currentStep > 0) {
      renderTestPart(state.studentSession.currentStep - 1);
    }
  });

  testNextBtn.addEventListener('click', () => {
    if (state.studentSession.currentStep < TOTAL_PARTS - 1) {
      renderTestPart(state.studentSession.currentStep + 1);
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
