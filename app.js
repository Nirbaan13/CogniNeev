/**
 * CogniNeev — School Registration, Local Database, Student & Counselor Flows
 *
 * Uses a consistent "School ID" across the entire app.
 * Data is persisted locally in localStorage so schools can register,
 * download Excel/CSV student passwords, students can take the test and attach
 * their name to their password, and counselors can search/filter & open reports.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'cognineev_schools_db_v1';

  /* ------------------------------------------------------------------------
     Database Helpers (localStorage-backed, starts completely empty)
     ------------------------------------------------------------------------ */
  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { schools: {} };
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed.schools === 'object' ? parsed : { schools: {} };
    } catch (_) {
      return { schools: {} };
    }
  }

  function saveDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function randomCode(length, alphabet) {
    const chars = alphabet || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < length; i += 1) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function generateSchoolId(db) {
    let candidate = '';
    do {
      candidate = 'CN-' + randomCode(4, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
    } while (db.schools[candidate]);
    return candidate;
  }

  function generateCounselorPassword() {
    return 'CNS-' + randomCode(6);
  }

  function generateStudentPasswords(count, existingSet) {
    const seen = new Set(existingSet || []);
    const created = [];
    for (let i = 0; i < count; i += 1) {
      let pw = '';
      do {
        pw = 'STU-' + randomCode(6);
      } while (seen.has(pw));
      seen.add(pw);
      created.push({
        password: pw,
        studentName: '',
        className: '',
        status: 'Not Taken',
        submittedAt: '',
        durationSec: 0
      });
    }
    return created;
  }

  function csvEscape(val) {
    const str = String(val == null ? '' : val);
    if (/[",\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function downloadPasswordsCSV(school) {
    const headers = ['School Name', 'School ID', 'Student Password', 'Status', 'Student Name', 'Class', 'Submitted'];
    const rows = school.records.map((rec) => [
      school.schoolName,
      school.schoolId,
      rec.password,
      rec.status,
      rec.studentName || '',
      rec.className || '',
      rec.submittedAt || ''
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${school.schoolId}-student-passwords.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function copyText(text, buttonEl) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const original = buttonEl.textContent;
      buttonEl.textContent = 'Copied';
      setTimeout(() => {
        buttonEl.textContent = original;
      }, 1400);
    });
  }

  /* ------------------------------------------------------------------------
     Runtime State
     ------------------------------------------------------------------------ */
  const state = {
    activeView: 'home',
    lastRegisteredSchoolId: '',
    studentSession: {
      schoolId: '',
      password: '',
      studentName: '',
      className: '',
      elapsedSec: 0,
      timerId: null
    },
    counselorSession: {
      authenticated: false,
      schoolId: ''
    }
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

  // Home / Registration DOM
  const regFormStage = document.getElementById('reg-form-stage');
  const regSuccessStage = document.getElementById('reg-success-stage');
  const schoolRegisterForm = document.getElementById('school-register-form');
  const regSchoolNameInput = document.getElementById('reg-school-name');
  const regStudentCountInput = document.getElementById('reg-student-count');
  const regError = document.getElementById('reg-error');
  const regResultSchoolName = document.getElementById('reg-result-school-name');
  const regResultSchoolId = document.getElementById('reg-result-school-id');
  const regResultCounselorPw = document.getElementById('reg-result-counselor-pw');
  const regResultCount = document.getElementById('reg-result-count');
  const copySchoolIdBtn = document.getElementById('copy-school-id-btn');
  const copyCounselorPwBtn = document.getElementById('copy-counselor-pw-btn');
  const regDownloadCsvBtn = document.getElementById('reg-download-csv-btn');
  const regAnotherBtn = document.getElementById('reg-another-btn');

  // Student DOM
  const studentStages = {
    login: document.getElementById('student-login-stage'),
    test: document.getElementById('student-test-stage'),
    complete: document.getElementById('student-complete-stage')
  };
  const studentLoginForm = document.getElementById('student-login-form');
  const studentNameInput = document.getElementById('student-name');
  const studentClassSelect = document.getElementById('student-class');
  const studentSchoolInput = document.getElementById('student-school-id');
  const studentPasswordInput = document.getElementById('student-password');
  const studentLoginError = document.getElementById('student-login-error');

  const activeSchoolBadge = document.getElementById('active-school-badge');
  const activeStudentName = document.getElementById('active-student-name');
  const activeSetLabel = document.getElementById('active-set-label');
  const testCanvasArea = document.getElementById('test-canvas-area');
  const testTimerDisplay = document.getElementById('test-timer-display');
  const testExitBtn = document.getElementById('test-exit-btn');
  const completeStudentName = document.getElementById('complete-student-name');
  const completeSchoolId = document.getElementById('complete-school-id');
  const completeNewBtn = document.getElementById('complete-new-btn');

  // Counselor DOM
  const counselorStages = {
    login: document.getElementById('counselor-login-stage'),
    workspace: document.getElementById('counselor-workspace-stage')
  };
  const counselorLoginForm = document.getElementById('counselor-login-form');
  const counselorSchoolIdInput = document.getElementById('counselor-school-id');
  const counselorPasswordInput = document.getElementById('counselor-password');
  const counselorLoginError = document.getElementById('counselor-login-error');

  const workspaceSchoolId = document.getElementById('workspace-school-id');
  const workspaceSchoolName = document.getElementById('workspace-school-name');
  const statTotal = document.getElementById('stat-total');
  const statCompleted = document.getElementById('stat-completed');
  const statAvailable = document.getElementById('stat-available');
  const counselorAddPasswordsBtn = document.getElementById('counselor-add-passwords-btn');
  const counselorDownloadCsvBtn = document.getElementById('counselor-download-csv-btn');
  const counselorLogoutBtn = document.getElementById('counselor-logout-btn');
  const studentSearchInput = document.getElementById('student-search-input');
  const classFilterSelect = document.getElementById('class-filter-select');
  const statusFilterSelect = document.getElementById('status-filter-select');
  const studentTableBody = document.getElementById('student-table-body');
  const emptyDatabaseState = document.getElementById('empty-database-state');

  // Report Modal DOM
  const reportModal = document.getElementById('report-modal');
  const reportModalTitle = document.getElementById('report-modal-title');
  const reportSchoolId = document.getElementById('report-school-id');
  const reportClass = document.getElementById('report-class');
  const reportPassword = document.getElementById('report-password');
  const reportDate = document.getElementById('report-date');
  const reportMetricsContainer = document.getElementById('report-metrics-container');
  const closeReportModalBtn = document.getElementById('close-report-modal-btn');

  let activeRunner = null;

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

    if (viewName === 'counselor' && state.counselorSession.authenticated) {
      renderCounselorWorkspace();
    }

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
     Home: School Registration
     ------------------------------------------------------------------------ */
  schoolRegisterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const schoolName = regSchoolNameInput.value.trim();
    const count = parseInt(regStudentCountInput.value, 10);

    if (!schoolName) {
      regError.textContent = 'Please enter your school name.';
      return;
    }

    if (Number.isNaN(count) || count < 1 || count > 500) {
      regError.textContent = 'Please enter a number of student passwords between 1 and 500.';
      return;
    }

    regError.textContent = '';

    const db = loadDB();
    const schoolId = generateSchoolId(db);
    const counselorPassword = generateCounselorPassword();
    const records = generateStudentPasswords(count);

    db.schools[schoolId] = {
      schoolId,
      schoolName,
      counselorPassword,
      createdAt: new Date().toISOString(),
      records
    };
    saveDB(db);

    state.lastRegisteredSchoolId = schoolId;

    regResultSchoolName.textContent = schoolName;
    regResultSchoolId.textContent = schoolId;
    regResultCounselorPw.textContent = counselorPassword;
    regResultCount.textContent = count === 1 ? '1 password' : `${count} passwords`;

    regFormStage.classList.remove('is-active');
    regSuccessStage.classList.add('is-active');
  });

  copySchoolIdBtn.addEventListener('click', () => {
    copyText(regResultSchoolId.textContent, copySchoolIdBtn);
  });

  copyCounselorPwBtn.addEventListener('click', () => {
    copyText(regResultCounselorPw.textContent, copyCounselorPwBtn);
  });

  regDownloadCsvBtn.addEventListener('click', () => {
    const db = loadDB();
    const school = db.schools[state.lastRegisteredSchoolId];
    if (school) downloadPasswordsCSV(school);
  });

  regAnotherBtn.addEventListener('click', () => {
    schoolRegisterForm.reset();
    regStudentCountInput.value = '10';
    regError.textContent = '';
    regSuccessStage.classList.remove('is-active');
    regFormStage.classList.add('is-active');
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

  studentLoginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const studentName = studentNameInput.value.trim();
    const className = studentClassSelect.value;
    const schoolId = studentSchoolInput.value.trim().toUpperCase();
    const password = studentPasswordInput.value.trim().toUpperCase();

    if (!studentName || !className || !schoolId || !password) {
      studentLoginError.textContent = 'Please fill in your name, class, School ID, and Student Password.';
      return;
    }

    const db = loadDB();
    const school = db.schools[schoolId];

    if (!school) {
      studentLoginError.textContent = 'School ID not found. Please check with your school counselor.';
      return;
    }

    const record = school.records.find((r) => r.password.toUpperCase() === password);
    if (!record) {
      studentLoginError.textContent = 'Invalid Student Password for this School ID.';
      return;
    }

    if (record.status === 'Completed') {
      studentLoginError.textContent = 'This Student Password has already been used to submit a test.';
      return;
    }

    studentLoginError.textContent = '';
    launchStudentRunner({
      schoolId,
      password: record.password,
      studentName,
      className,
      previewOnly: false
    });
  });

  function launchStudentRunner(cfg) {
    state.studentSession.schoolId = cfg.schoolId;
    state.studentSession.password = cfg.password;
    state.studentSession.studentName = cfg.studentName;
    state.studentSession.className = cfg.className;
    state.studentSession.previewOnly = Boolean(cfg.previewOnly);

    activeSchoolBadge.textContent = cfg.previewOnly ? 'PREVIEW' : cfg.schoolId;
    activeStudentName.textContent = cfg.previewOnly
      ? 'Quick Try (Not Saved)'
      : `${cfg.studentName} · ${cfg.className}`;

    setStudentStage('test');
    startSessionTimer();

    if (activeRunner) activeRunner.destroy();
    activeRunner = new window.CogniNeevTests.TestRunner({
      container: testCanvasArea,
      stageLabelEl: activeSetLabel,
      onComplete: (results) => {
        saveStudentSubmission(results);
      }
    });
    activeRunner.start();
  }

  function startQuickTry() {
    studentLoginError.textContent = '';
    setActiveView('student');
    launchStudentRunner({
      schoolId: 'PREVIEW',
      password: '',
      studentName: 'Guest Preview',
      className: '',
      previewOnly: true
    });
  }

  const studentQuickTryBtn = document.getElementById('student-quick-try-btn');
  if (studentQuickTryBtn) {
    studentQuickTryBtn.addEventListener('click', startQuickTry);
  }

  const homeQuickTryBtn = document.getElementById('home-quick-try-btn');
  if (homeQuickTryBtn) {
    homeQuickTryBtn.addEventListener('click', startQuickTry);
  }

  function saveStudentSubmission(metrics) {
    stopTimer();
    if (activeRunner) {
      activeRunner.destroy();
      activeRunner = null;
    }

    if (!state.studentSession.previewOnly) {
      const db = loadDB();
      const school = db.schools[state.studentSession.schoolId];
      if (school) {
        const record = school.records.find((r) => r.password === state.studentSession.password);
        if (record) {
          record.studentName = state.studentSession.studentName;
          record.className = state.studentSession.className;
          record.status = 'Completed';
          record.submittedAt = new Date().toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
          record.durationSec = state.studentSession.elapsedSec;
          record.metrics = metrics || null;
          saveDB(db);
        }
      }
    }

    completeStudentName.textContent = state.studentSession.studentName;
    completeSchoolId.textContent = state.studentSession.previewOnly
      ? 'Not Saved'
      : state.studentSession.schoolId;
    setStudentStage('complete');
  }

  function resetStudentSession() {
    stopTimer();
    if (activeRunner) {
      activeRunner.destroy();
      activeRunner = null;
    }
    testCanvasArea.innerHTML = '';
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

  function openReportModal(schoolId, record) {
    reportModalTitle.textContent = record.studentName;
    reportSchoolId.textContent = schoolId;
    reportClass.textContent = record.className || '—';
    reportPassword.textContent = record.password;
    reportDate.textContent = record.submittedAt || '—';

    const m = record.metrics;
    if (!m) {
      reportMetricsContainer.innerHTML = '<p class="text-muted">No recorded metrics for this session.</p>';
    } else {
      const badge = (level) => {
        const map = {
          typical: { cls: 'ind-pill--good', text: 'Typical' },
          watch: { cls: 'ind-pill--warn', text: 'Watch' },
          review: { cls: 'ind-pill--flag', text: 'Review' },
          skipped: { cls: 'ind-pill--muted', text: 'Skipped' }
        };
        const cfg = map[level] || map.skipped;
        return `<span class="ind-pill ${cfg.cls}">${cfg.text}</span>`;
      };

      const cptLvl = !m.cpt
        ? 'skipped'
        : m.cpt.omissionRate > 40 || m.cpt.commissionRate > 25
          ? 'review'
          : m.cpt.omissionRate > 20 || m.cpt.commissionRate > 12
            ? 'watch'
            : 'typical';

      const huntLvl = !m.letterHunt
        ? 'skipped'
        : m.letterHunt.recall < 65 || m.letterHunt.accuracy < 75
          ? 'review'
          : m.letterHunt.recall < 85
            ? 'watch'
            : 'typical';

      const wordLvl = !m.wordLab
        ? 'skipped'
        : m.wordLab.accuracy < 60
          ? 'review'
          : m.wordLab.accuracy < 80
            ? 'watch'
            : 'typical';

      const seqLvl = !m.sequenceFlash
        ? 'skipped'
        : m.sequenceFlash.accuracy < 50
          ? 'review'
          : m.sequenceFlash.accuracy < 75
            ? 'watch'
            : 'typical';

      const flexLvl = !m.flexSocial
        ? 'skipped'
        : m.flexSocial.switchAccuracy < 60 || m.flexSocial.socialAccuracy < 50
          ? 'review'
          : m.flexSocial.switchAccuracy < 80 || m.flexSocial.socialAccuracy < 75
            ? 'watch'
            : 'typical';

      const audioLvl = !m.audioDecoding || m.audioDecoding.skipped
        ? 'skipped'
        : m.audioDecoding.accuracy < 60
          ? 'review'
          : m.audioDecoding.accuracy < 80
            ? 'watch'
            : 'typical';

      const readLvl = !m.readingCamera || m.readingCamera.skipped
        ? 'skipped'
        : m.readingCamera.compAccuracy < 60 || m.readingCamera.wpm < 90
          ? 'review'
          : m.readingCamera.compAccuracy < 80 || m.readingCamera.wpm < 130
            ? 'watch'
            : 'typical';

      reportMetricsContainer.innerHTML = `
        <div class="report-domain-grid">
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>1. Attention &amp; Impulsivity</h4>
              ${badge(cptLvl)}
            </div>
            <p>Omissions: <strong>${m.cpt ? m.cpt.omissionRate + '%' : '—'}</strong> &middot; Commissions: <strong>${m.cpt ? m.cpt.commissionRate + '%' : '—'}</strong></p>
            <p>Mean RT: <strong>${m.cpt ? m.cpt.meanRT + ' ms' : '—'}</strong> &middot; Variability: <strong>${m.cpt ? m.cpt.rtVariability + ' ms' : '—'}</strong></p>
          </div>
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>2. Visual Letter Scan</h4>
              ${badge(huntLvl)}
            </div>
            <p>Accuracy: <strong>${m.letterHunt ? m.letterHunt.accuracy + '%' : '—'}</strong> &middot; Recall: <strong>${m.letterHunt ? m.letterHunt.recall + '%' : '—'}</strong></p>
            <p>Hits / Misses: <strong>${m.letterHunt ? m.letterHunt.hits + ' / ' + m.letterHunt.misses : '—'}</strong></p>
          </div>
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>3. Word &amp; Orthography</h4>
              ${badge(wordLvl)}
            </div>
            <p>Score: <strong>${m.wordLab ? m.wordLab.correct + '/' + m.wordLab.total + ' (' + m.wordLab.accuracy + '%)' : '—'}</strong></p>
            <p>Avg Response: <strong>${m.wordLab ? m.wordLab.meanRT + ' ms' : '—'}</strong></p>
          </div>
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>4. Working Memory</h4>
              ${badge(seqLvl)}
            </div>
            <p>Forward Span: <strong>${m.sequenceFlash ? m.sequenceFlash.maxForwardSpan : '—'}</strong> &middot; Reverse Span: <strong>${m.sequenceFlash ? m.sequenceFlash.maxReverseSpan : '—'}</strong></p>
            <p>Accuracy: <strong>${m.sequenceFlash ? m.sequenceFlash.accuracy + '%' : '—'}</strong></p>
          </div>
          <div class="report-domain-card report-domain-card--wide">
            <div class="report-card-head">
              <h4>5. Flexibility &amp; Social Cues</h4>
              ${badge(flexLvl)}
            </div>
            <p>Rule Switch: <strong>${m.flexSocial ? m.flexSocial.switchAccuracy + '%' : '—'}</strong> &middot; Perseverative Errors: <strong>${m.flexSocial ? m.flexSocial.perseverativeErrors : '—'}</strong> &middot; Expressions: <strong>${m.flexSocial ? m.flexSocial.socialCorrect + '/' + m.flexSocial.socialTotal + ' (' + m.flexSocial.socialAccuracy + '%)' : '—'}</strong></p>
          </div>
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>6. Audio Decoding (Optional)</h4>
              ${badge(audioLvl)}
            </div>
            ${
              !m.audioDecoding || m.audioDecoding.skipped
                ? '<p class="text-muted">Skipped by student / school</p>'
                : `<p>Score: <strong>${m.audioDecoding.correct}/${m.audioDecoding.total} (${m.audioDecoding.accuracy}%)</strong></p>
                   <p>Replays: <strong>${m.audioDecoding.replays}</strong> &middot; Avg RT: <strong>${m.audioDecoding.meanRT} ms</strong></p>`
            }
          </div>
          <div class="report-domain-card">
            <div class="report-card-head">
              <h4>7. Reading &amp; Motion (Optional)</h4>
              ${badge(readLvl)}
            </div>
            ${
              !m.readingCamera || m.readingCamera.skipped
                ? '<p class="text-muted">Skipped by student / school</p>'
                : `<p>Speed: <strong>${m.readingCamera.wpm} WPM</strong> &middot; Comprehension: <strong>${m.readingCamera.compCorrect}/${m.readingCamera.compTotal}</strong></p>
                   <p>Webcam Motion: <strong>${m.readingCamera.cameraUsed ? m.readingCamera.microevents + ' events (' + m.readingCamera.timeActivePct + '% active)' : 'Camera off'}</strong></p>`
            }
          </div>
        </div>
      `;
    }

    reportModal.classList.remove('is-hidden');
  }

  function closeReportModal() {
    reportModal.classList.add('is-hidden');
  }

  closeReportModalBtn.addEventListener('click', closeReportModal);
  reportModal.addEventListener('click', (event) => {
    if (event.target === reportModal) closeReportModal();
  });

  function renderCounselorWorkspace() {
    const db = loadDB();
    const school = db.schools[state.counselorSession.schoolId];
    if (!school) return;

    workspaceSchoolId.textContent = school.schoolId;
    workspaceSchoolName.textContent = school.schoolName;

    const total = school.records.length;
    const completed = school.records.filter((r) => r.status === 'Completed').length;
    const available = total - completed;

    statTotal.textContent = String(total);
    statCompleted.textContent = String(completed);
    statAvailable.textContent = String(available);

    const query = studentSearchInput.value.trim().toLowerCase();
    const classFilter = classFilterSelect.value;
    const statusFilter = statusFilterSelect.value;

    const filtered = school.records.filter((rec) => {
      const matchesQuery =
        !query ||
        rec.studentName.toLowerCase().includes(query) ||
        rec.password.toLowerCase().includes(query);
      const matchesClass = classFilter === 'all' || rec.className === classFilter;
      const matchesStatus = statusFilter === 'all' || rec.status === statusFilter;
      return matchesQuery && matchesClass && matchesStatus;
    });

    studentTableBody.innerHTML = '';

    if (filtered.length === 0) {
      emptyDatabaseState.classList.remove('is-hidden');
      return;
    }

    emptyDatabaseState.classList.add('is-hidden');

    filtered.forEach((rec) => {
      const row = document.createElement('tr');
      const isDone = rec.status === 'Completed';

      const nameCell = document.createElement('td');
      if (isDone) {
        const nameBtn = document.createElement('button');
        nameBtn.type = 'button';
        nameBtn.className = 'student-name-btn';
        nameBtn.textContent = rec.studentName;
        nameBtn.addEventListener('click', () => openReportModal(school.schoolId, rec));
        nameCell.appendChild(nameBtn);
      } else {
        nameCell.innerHTML = '<span class="text-muted">Not assigned yet</span>';
      }

      const pwCell = document.createElement('td');
      const pwCode = document.createElement('code');
      pwCode.className = 'password-code';
      pwCode.textContent = rec.password;
      pwCell.appendChild(pwCode);

      const classCell = document.createElement('td');
      classCell.textContent = rec.className || '—';

      const statusCell = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = 'status-pill ' + (isDone ? 'status-pill--done' : 'status-pill--pending');
      pill.textContent = rec.status;
      statusCell.appendChild(pill);

      const dateCell = document.createElement('td');
      dateCell.textContent = rec.submittedAt || '—';

      const reportCell = document.createElement('td');
      reportCell.className = 'col-action';
      if (isDone) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn btn-secondary btn-xs';
        openBtn.textContent = 'Open Report';
        openBtn.addEventListener('click', () => openReportModal(school.schoolId, rec));
        reportCell.appendChild(openBtn);
      } else {
        reportCell.innerHTML = '<span class="text-muted">&mdash;</span>';
      }

      row.appendChild(nameCell);
      row.appendChild(pwCell);
      row.appendChild(classCell);
      row.appendChild(statusCell);
      row.appendChild(dateCell);
      row.appendChild(reportCell);
      studentTableBody.appendChild(row);
    });
  }

  counselorLoginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const schoolId = counselorSchoolIdInput.value.trim().toUpperCase();
    const password = counselorPasswordInput.value.trim().toUpperCase();

    if (!schoolId || !password) {
      counselorLoginError.textContent = 'Please enter both your School ID and Counselor Password.';
      return;
    }

    const db = loadDB();
    const school = db.schools[schoolId];

    if (!school || school.counselorPassword.toUpperCase() !== password) {
      counselorLoginError.textContent = 'Invalid School ID or Counselor Password.';
      return;
    }

    counselorLoginError.textContent = '';
    state.counselorSession = {
      authenticated: true,
      schoolId: school.schoolId
    };

    setCounselorStage('workspace');
    renderCounselorWorkspace();
  });

  counselorAddPasswordsBtn.addEventListener('click', () => {
    const db = loadDB();
    const school = db.schools[state.counselorSession.schoolId];
    if (!school) return;

    const existing = school.records.map((r) => r.password);
    const added = generateStudentPasswords(5, existing);
    school.records.push(...added);
    saveDB(db);
    renderCounselorWorkspace();
  });

  counselorDownloadCsvBtn.addEventListener('click', () => {
    const db = loadDB();
    const school = db.schools[state.counselorSession.schoolId];
    if (school) downloadPasswordsCSV(school);
  });

  counselorLogoutBtn.addEventListener('click', () => {
    state.counselorSession = {
      authenticated: false,
      schoolId: ''
    };
    counselorLoginForm.reset();
    studentSearchInput.value = '';
    classFilterSelect.value = 'all';
    statusFilterSelect.value = 'all';
    setCounselorStage('login');
  });

  studentSearchInput.addEventListener('input', renderCounselorWorkspace);
  classFilterSelect.addEventListener('change', renderCounselorWorkspace);
  statusFilterSelect.addEventListener('change', renderCounselorWorkspace);

  /* ------------------------------------------------------------------------
     Initial Route Sync
     ------------------------------------------------------------------------ */
  const initialHash = window.location.hash.replace('#', '');
  if (initialHash === 'try') {
    setActiveView('student');
    launchStudentRunner({
      schoolId: 'PREVIEW',
      password: '',
      studentName: 'Guest Preview',
      className: '',
      previewOnly: true
    });
  } else if (views[initialHash]) {
    setActiveView(initialHash);
  }
})();
