(function () {
  'use strict';

  const cfg = window.APP_CONFIG || {};
  const Logic = window.TelecoopLogic;
  const Receipt = window.TelecoopReceipt;

  const SESSION_PIN_KEY = 'telecoop_pos2_pin';
  const isDemoMode = !String(cfg.GAS_WEB_APP_URL || '').trim();

  const state = {
    pin: '',
    cashierEmail: cfg.DEMO_CASHIER_EMAIL || 'evangelinelagasca17@gmail.com',
    members: [],
    paidMap: {},
    lastReceiptNo: cfg.DEMO_LAST_RECEIPT_NO || 22000695,
    selectedMember: null,
    selectedMonth: '',
    submitting: false,
    memberReceipts: [],
    memberReceiptsLoading: false,
    memberReceiptsReqId: 0,
    pendingGapMonth: '',
    demoReceiptsStore: [],
    currentReceipt: null
  };

  const $ = (id) => document.getElementById(id);

  // =========================================================
  // API LAYER (GAS Web App OR Built-In Demo Mode)
  // =========================================================
  async function callApi(action, payload) {
    if (isDemoMode) {
      return handleDemoApi(action, payload);
    }

    const res = await fetch(cfg.GAS_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action }, payload))
    });

    if (!res.ok) {
      throw new Error('Network error (' + res.status + ') reaching GAS Web App.');
    }
    const data = await res.json();
    if (!data || !data.ok) {
      const err = new Error((data && data.error) || 'Request failed.');
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function handleDemoApi(action, payload) {
    const expectedPin = String(cfg.DEMO_PIN || '0000');
    if (String(payload.pin || '').trim() !== expectedPin) {
      const err = new Error('Invalid 4-digit PIN.');
      err.code = 'INVALID_PIN';
      throw err;
    }

    if (action === 'bootstrap') {
      // Strictly filter out Free & Yearly via shared Logic module
      const searchable = Logic.filterSearchableMembers(cfg.DEMO_MEMBERS || []);
      const clonedPaid = JSON.parse(JSON.stringify(cfg.DEMO_PAID_MAP || {}));
      return {
        ok: true,
        members: searchable,
        paidMap: clonedPaid,
        cashierEmail: cfg.DEMO_CASHIER_EMAIL,
        lastReceiptNo: state.lastReceiptNo,
        serverDate: Logic.getTodayISO()
      };
    }

    if (action === 'submitPayment') {
      const acct = String(payload.accountNumber || '').trim();
      const member = state.members.find((m) => String(m.accountNumber) === acct);
      if (!member || !Logic.isAllowedStatus(member.status)) {
        const err = new Error('Member not eligible.');
        err.code = 'MEMBER_NOT_ELIGIBLE';
        throw err;
      }
      if (Logic.isMonthPaid(state.paidMap, acct, payload.year, payload.month)) {
        const err = new Error(member.fullname + ' already paid for ' + payload.month + ' ' + payload.year + '.');
        err.code = 'ALREADY_PAID';
        throw err;
      }

      state.lastReceiptNo += 1;
      const now = new Date();
      const remarks = Logic.computeRemarks(member.dueDate, payload.month, payload.year, now);

      const createdReceipt = {
        receiptNo: state.lastReceiptNo,
        timestamp: now.toLocaleString('en-US'),
        accountNumber: member.accountNumber,
        fullname: member.fullname,
        status: member.status,
        dueDate: member.dueDate,
        membershipLevel: member.membershipLevel,
        month: payload.month,
        year: Number(payload.year),
        modeOfPayment: 'CASH',
        remarks: remarks,
        receivedDate: payload.receivedDate,
        receivedDisplay: Logic.formatReceiptDate(payload.receivedDate),
        amount: Number(payload.amount),
        server: member.server,
        useremail: state.cashierEmail
      };
      state.demoReceiptsStore.unshift(Object.assign({ fromSheet: true }, createdReceipt));

      return {
        ok: true,
        receipt: createdReceipt
      };
    }

    if (action === 'getMemberReceipts') {
      const acct = String(payload.accountNumber || '').trim();
      const filtered = state.demoReceiptsStore.filter((r) => String(r.accountNumber) === acct);
      return {
        ok: true,
        accountNumber: acct,
        receipts: filtered,
        paidByYear: (state.paidMap && state.paidMap[acct]) || {}
      };
    }

    if (action === 'saveReceiptImage') {
      const cleanBase64 = Logic.stripDataUrlPrefix(payload.imageBase64);
      if (!cleanBase64 || cleanBase64.length < 100) {
        throw new Error('Missing receipt PNG image payload.');
      }
      return {
        ok: true,
        alreadyExists: false,
        fileId: 'demo-' + payload.receiptNo,
        fileName: payload.fileName || Logic.buildReceiptFileName(payload),
        folderPath: 'Receipts/' + payload.year + '/' + payload.month,
        demo: true
      };
    }

    throw new Error('Unknown action: ' + action);
  }

  // =========================================================
  // SPLASH SCREEN (3.5 SECONDS)
  // =========================================================
  function startSplash() {
    const duration = Number(cfg.SPLASH_DURATION_MS || 3500);
    const start = Date.now();
    const progressEl = $('splash-progress');
    const statusEl = $('splash-status');

    const stages = [
      'Initializing secure connection...',
      'Connecting to TELECOOP database...',
      'Syncing receipt & payment channels...',
      'Ready for cashier access'
    ];

    const savedPin = sessionStorage.getItem(SESSION_PIN_KEY);
    let preloadPromise = null;
    if (savedPin) {
      preloadPromise = callApi('bootstrap', { pin: savedPin }).catch(() => null);
    }

    const timer = setInterval(async () => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      progressEl.style.width = pct + '%';
      statusEl.textContent = stages[Math.min(Math.floor(pct / 26), stages.length - 1)];

      if (elapsed >= duration) {
        clearInterval(timer);
        let preloaded = null;
        if (preloadPromise) {
          preloaded = await preloadPromise;
        }
        $('screen-splash').classList.add('fade-out');
        setTimeout(() => {
          $('screen-splash').classList.add('hidden');
          if (preloaded && preloaded.ok) {
            applyBootstrapData(savedPin, preloaded);
            showFormScreen();
          } else {
            sessionStorage.removeItem(SESSION_PIN_KEY);
            showPinScreen();
          }
        }, 320);
      }
    }, 80);
  }

  // =========================================================
  // 4-DIGIT PIN PAD
  // =========================================================
  let pinBuffer = '';
  let pinBusy = false;

  function setPinVisualState(mode) {
    const dots = $('pin-dots');
    const anim = $('pin-status-anim');
    anim.classList.remove('state-loading', 'state-success', 'state-error');

    if (mode === 'dots') {
      anim.classList.add('hidden');
      dots.classList.remove('hidden');
      return;
    }

    dots.classList.add('hidden');
    anim.classList.remove('hidden');
    // Force reflow so SVG draw animations replay cleanly on repeated attempts
    void anim.offsetWidth;
    if (mode === 'loading') anim.classList.add('state-loading');
    else if (mode === 'success') anim.classList.add('state-success');
    else if (mode === 'error') anim.classList.add('state-error');
  }

  function showPinScreen() {
    pinBuffer = '';
    pinBusy = false;
    renderPinDots();
    setPinVisualState('dots');
    $('pin-error').textContent = '';
    $('pin-subtitle').textContent = isDemoMode
      ? 'Enter 4-digit POS 2 PIN to unlock (demo: 0000)'
      : 'Enter 4-digit POS 2 PIN to unlock';
    $('screen-form').classList.add('hidden');
    $('screen-pin').classList.remove('hidden');
  }

  function renderPinDots() {
    const dots = $('pin-dots').querySelectorAll('.pin-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < pinBuffer.length);
    });
  }

  async function handlePinInput(key) {
    if (pinBusy) return;
    $('pin-error').textContent = '';

    if (key === 'clear') {
      pinBuffer = '';
      renderPinDots();
      return;
    }
    if (key === 'back') {
      pinBuffer = pinBuffer.slice(0, -1);
      renderPinDots();
      return;
    }
    if (!/^\d$/.test(key) || pinBuffer.length >= 4) return;

    pinBuffer += key;
    renderPinDots();

    if (pinBuffer.length === 4) {
      pinBusy = true;
      const verifyStart = Date.now();
      const MIN_SPIN_MS = 450;
      setPinVisualState('loading');
      $('pin-subtitle').textContent = 'Verifying PIN...';
      try {
        const data = await callApi('bootstrap', { pin: pinBuffer });
        const elapsed = Date.now() - verifyStart;
        if (elapsed < MIN_SPIN_MS) {
          await new Promise((r) => setTimeout(r, MIN_SPIN_MS - elapsed));
        }
        sessionStorage.setItem(SESSION_PIN_KEY, pinBuffer);
        applyBootstrapData(pinBuffer, data);
        setPinVisualState('success');
        $('pin-subtitle').textContent = 'PIN verified';
        setTimeout(() => {
          showFormScreen();
          pinBusy = false;
        }, 650);
      } catch (err) {
        const elapsed = Date.now() - verifyStart;
        if (elapsed < MIN_SPIN_MS) {
          await new Promise((r) => setTimeout(r, MIN_SPIN_MS - elapsed));
        }
        setPinVisualState('error');
        $('pin-error').textContent = err.message || 'Incorrect PIN.';
        $('pin-subtitle').textContent = isDemoMode
          ? 'Enter 4-digit POS 2 PIN to unlock (demo: 0000)'
          : 'Enter 4-digit POS 2 PIN to unlock';
        setTimeout(() => {
          pinBuffer = '';
          renderPinDots();
          setPinVisualState('dots');
          pinBusy = false;
        }, 850);
      }
    }
  }

  function applyBootstrapData(pin, data) {
    state.pin = pin;
    state.members = Logic.filterSearchableMembers(data.members || []);
    state.paidMap = data.paidMap || {};
    state.cashierEmail = data.cashierEmail || state.cashierEmail;
    if (data.lastReceiptNo) {
      state.lastReceiptNo = data.lastReceiptNo;
    }
    $('cashier-label').textContent = state.cashierEmail;
  }

  // =========================================================
  // MAIN PAYMENT FORM
  // =========================================================
  function showFormScreen() {
    $('screen-pin').classList.add('hidden');
    $('screen-form').classList.remove('hidden');

    if (isDemoMode) {
      $('demo-badge').classList.remove('hidden');
      $('demo-banner').classList.remove('hidden');
    }

    initDefaults();
    updateFormState();
  }

  function initDefaults() {
    const years = cfg.YEARS || [2026, 2027, 2028];
    const yearSelect = $('field-year');
    yearSelect.innerHTML = years
      .map((y) => `<option value="${y}">${y}</option>`)
      .join('');
    yearSelect.value = String(Logic.getDefaultYear(years));

    $('field-received-date').value = Logic.getTodayISO();
  }

  function selectMember(member) {
    state.selectedMember = member;
    $('member-search').value = member.fullname;
    $('btn-clear-search').classList.remove('hidden');
    $('search-results').classList.add('hidden');
    $('form-error').classList.add('hidden');

    $('field-acct').textContent = member.accountNumber;
    $('field-due').textContent = member.dueDate || '—';
    $('field-level').textContent = member.membershipLevel || '—';
    $('field-server').textContent = member.server || '—';

    const statusBadge = $('field-status-badge');
    statusBadge.textContent = member.status;
    statusBadge.className = 'status-pill ' + statusClassFor(member.status);

    const defAmt = member.defaultAmount || Logic.extractDefaultAmount(member.membershipLevel);
    $('field-amount').value = defAmt > 0 ? String(defAmt) : '';

    // Clear selectedMonth if already paid for this member in the selected year
    const yr = $('field-year').value;
    if (state.selectedMonth && Logic.isMonthPaid(state.paidMap, member.accountNumber, yr, state.selectedMonth)) {
      clearSelectedMonth();
    }

    updateFormState();
    loadMemberReceipts(member);
  }

  function clearMemberSelection() {
    state.selectedMember = null;
    state.memberReceipts = [];
    state.memberReceiptsLoading = false;
    state.memberReceiptsReqId += 1;
    $('member-search').value = '';
    $('btn-clear-search').classList.add('hidden');
    $('search-results').classList.add('hidden');
    $('field-acct').textContent = '—';
    $('field-due').textContent = '—';
    $('field-level').textContent = '—';
    $('field-server').textContent = '—';
    $('field-amount').value = '';
    $('field-status-badge').textContent = 'Not Selected';
    $('field-status-badge').className = 'status-pill status-idle';
    clearSelectedMonth();
    renderAccountReceipts();
    updateFormState();
  }

  function clearSelectedMonth() {
    state.selectedMonth = '';
    const lbl = $('selected-month-label');
    lbl.textContent = 'Select month';
    lbl.classList.add('placeholder-text');
  }

  function statusClassFor(status) {
    const lower = String(status || '').toLowerCase();
    if (lower === 'active') return 'status-active';
    if (lower === 'caste') return 'status-caste';
    if (lower === 'inactive') return 'status-inactive';
    return 'status-idle';
  }

  function renderSearchItems(box, items, headerLabel) {
    const headerHtml = headerLabel
      ? `<div class="search-section-header">${escapeHtml(headerLabel)}</div>`
      : '';
    box.innerHTML = headerHtml + items
      .map((m) => `
        <button type="button" class="search-item" role="option" data-acct="${escapeAttr(m.accountNumber)}">
          <div>
            <div class="search-item-name">${escapeHtml(m.fullname)}</div>
            <div class="search-item-meta">${escapeHtml(m.accountNumber)} · ${escapeHtml(m.dueDate)} · ${escapeHtml(m.membershipLevel)}</div>
          </div>
          <span class="status-pill ${statusClassFor(m.status)}">${escapeHtml(m.status)}</span>
        </button>
      `)
      .join('');

    box.querySelectorAll('.search-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acct = btn.getAttribute('data-acct');
        const found = state.members.find((x) => String(x.accountNumber) === acct);
        if (found) selectMember(found);
      });
    });
  }

  function renderSearchDropdown(query, showSuggestionsWhenEmpty) {
    const box = $('search-results');
    const trimmed = String(query || '').trim();
    $('btn-clear-search').classList.toggle('hidden', trimmed.length === 0);

    if (!trimmed) {
      if (showSuggestionsWhenEmpty) {
        const suggestions = Logic.getRecentInstallSuggestions(state.members, 3);
        if (suggestions.length) {
          renderSearchItems(box, suggestions, 'Recent Installs');
          box.classList.remove('hidden');
          return;
        }
      }
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const matches = Logic.searchMembers(state.members, trimmed, 25);
    if (!matches.length) {
      box.innerHTML = '<div class="search-empty">No searchable member found.</div>';
    } else {
      renderSearchItems(box, matches, '');
    }
    box.classList.remove('hidden');
  }

  function commitSelectedMonth(monthName) {
    state.selectedMonth = monthName;
    const lbl = $('selected-month-label');
    lbl.textContent = state.selectedMonth;
    lbl.classList.remove('placeholder-text');
    $('month-confirm-modal').classList.add('hidden');
    $('month-sheet').classList.add('hidden');
    $('form-error').classList.add('hidden');
    state.pendingGapMonth = '';
    updateFormState();
  }

  function openGapConfirmModal(monthName) {
    const yr = $('field-year').value;
    state.pendingGapMonth = monthName;
    const detail = state.selectedMember
      ? state.selectedMember.fullname + ' · ' + monthName + ' ' + yr
      : monthName + ' ' + yr;
    $('month-confirm-detail').textContent = detail;
    $('month-confirm-modal').classList.remove('hidden');
  }

  function openMonthPicker() {
    const yr = $('field-year').value;
    const member = state.selectedMember;
    const paidCount = member && state.paidMap[member.accountNumber] && state.paidMap[member.accountNumber][yr]
      ? state.paidMap[member.accountNumber][yr].length
      : 0;

    $('month-sheet-sub').textContent = member
      ? member.fullname + ' · ' + yr + ' (' + paidCount + ' paid)'
      : 'Year ' + yr + ' — Select a member to check Paid status';

    const grid = $('month-grid');
    grid.innerHTML = Logic.MONTHS.map((mo) => {
      const paid = member ? Logic.isMonthPaid(state.paidMap, member.accountNumber, yr, mo) : false;
      const isGap = !paid && member ? Logic.isSkippedUnpaidMonth(state.paidMap, member.accountNumber, yr, mo, new Date()) : false;
      const selected = state.selectedMonth === mo;
      const pillHtml = paid
        ? '<span class="paid-pill">Paid</span>'
        : isGap
          ? '<span class="warn-pill" title="Confirm this month to Eron">!</span>'
          : '';
      return `
        <button
          type="button"
          class="month-btn ${selected ? 'selected' : ''}"
          data-month="${mo}"
          data-gap="${isGap ? 'true' : 'false'}"
          ${paid ? 'disabled' : ''}
        >
          <span>${mo}</span>
          ${pillHtml}
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.month-btn:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mo = btn.getAttribute('data-month');
        if (btn.getAttribute('data-gap') === 'true') {
          openGapConfirmModal(mo);
        } else {
          commitSelectedMonth(mo);
        }
      });
    });

    $('month-sheet').classList.remove('hidden');
  }

  function updateFormState() {
    const yr = Number($('field-year').value);
    const amt = Number($('field-amount').value);
    const rcv = $('field-received-date').value;
    const member = state.selectedMember;

    const isPaid = member && state.selectedMonth
      ? Logic.isMonthPaid(state.paidMap, member.accountNumber, yr, state.selectedMonth)
      : false;

    const valid = Boolean(
      !state.submitting &&
      member &&
      state.selectedMonth &&
      !isPaid &&
      /^\d{4}-\d{2}-\d{2}$/.test(rcv) &&
      Number.isFinite(amt) &&
      amt > 0
    );

    $('btn-submit').disabled = !valid;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (state.submitting || !state.selectedMember || !state.selectedMonth) return;

    const member = state.selectedMember;
    const month = state.selectedMonth;
    const year = Number($('field-year').value);
    const receivedDate = $('field-received-date').value;
    const amount = Number($('field-amount').value);

    if (Logic.isMonthPaid(state.paidMap, member.accountNumber, year, month)) {
      showFormError('This month is already marked Paid.');
      return;
    }

    setSubmitting(true);
    $('form-error').classList.add('hidden');

    try {
      const res = await callApi('submitPayment', {
        pin: state.pin,
        accountNumber: member.accountNumber,
        month: month,
        year: year,
        receivedDate: receivedDate,
        amount: amount
      });

      const receipt = res.receipt;
      receipt.driveStatus = 'saving';
      recordLocalPaidMonth(receipt.accountNumber, receipt.year, receipt.month);
      state.memberReceipts.unshift(receipt);
      renderAccountReceipts();
      openReceiptModal(receipt);
      autoUploadReceiptToDrive(receipt);
    } catch (err) {
      showFormError(err.message || 'Failed to submit payment.');
      if (err.code === 'ALREADY_PAID') {
        recordLocalPaidMonth(member.accountNumber, year, month);
        clearSelectedMonth();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function setSubmitting(flag) {
    state.submitting = flag;
    $('submit-spinner').classList.toggle('hidden', !flag);
    $('submit-label').textContent = flag ? 'Recording Payment...' : 'Submit Payment & Issue Receipt';
    updateFormState();
  }

  function showFormError(msg) {
    const el = $('form-error');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function recordLocalPaidMonth(accountNumber, year, month) {
    const acct = String(accountNumber).trim();
    const yrKey = String(year);
    if (!state.paidMap[acct]) state.paidMap[acct] = {};
    if (!state.paidMap[acct][yrKey]) state.paidMap[acct][yrKey] = [];
    if (!state.paidMap[acct][yrKey].includes(month)) {
      state.paidMap[acct][yrKey].push(month);
    }
  }

  async function loadMemberReceipts(member) {
    if (!member || !member.accountNumber || !state.pin) {
      state.memberReceipts = [];
      state.memberReceiptsLoading = false;
      renderAccountReceipts();
      return;
    }

    const acct = String(member.accountNumber).trim();
    const reqId = ++state.memberReceiptsReqId;
    state.memberReceipts = [];
    state.memberReceiptsLoading = true;
    renderAccountReceipts();

    try {
      const data = await callApi('getMemberReceipts', {
        pin: state.pin,
        accountNumber: acct
      });
      if (reqId !== state.memberReceiptsReqId) return;
      if (!state.selectedMember || String(state.selectedMember.accountNumber).trim() !== acct) return;

      // Sync live paid months for this member so direct sheet deletions immediately reflect
      if (data.paidByYear && typeof data.paidByYear === 'object') {
        state.paidMap[acct] = data.paidByYear;
        const yr = $('field-year').value;
        if (state.selectedMonth && Logic.isMonthPaid(state.paidMap, acct, yr, state.selectedMonth)) {
          clearSelectedMonth();
        }
        updateFormState();
      }

      state.memberReceipts = Array.isArray(data.receipts) ? data.receipts : [];
    } catch (err) {
      if (reqId !== state.memberReceiptsReqId) return;
      state.memberReceipts = [];
    } finally {
      if (reqId === state.memberReceiptsReqId) {
        state.memberReceiptsLoading = false;
        renderAccountReceipts();
      }
    }
  }

  function renderAccountReceipts() {
    const section = $('history-section');
    const listEl = $('history-list');
    const countEl = $('history-count');
    const subEl = $('history-sub');

    if (!state.selectedMember) {
      section.classList.add('hidden');
      listEl.innerHTML = '';
      countEl.textContent = '0';
      return;
    }

    section.classList.remove('hidden');

    if (state.memberReceiptsLoading) {
      countEl.textContent = '...';
      if (subEl) subEl.textContent = 'Syncing with POS2_Receipts...';
      listEl.innerHTML = '<div class="history-empty">Syncing receipts for ' + escapeHtml(state.selectedMember.fullname) + '...</div>';
      return;
    }

    const acct = String(state.selectedMember.accountNumber).trim();
    const selectedYear = $('field-year') ? $('field-year').value : '';
    const yearEl = $('history-year');
    if (yearEl) yearEl.textContent = selectedYear;

    const scoped = Logic.filterReceiptsByAccountAndYear(state.memberReceipts, acct, selectedYear);
    countEl.textContent = String(scoped.length);
    if (subEl) subEl.textContent = 'Synced with POS2_Receipts';

    if (!scoped.length) {
      listEl.innerHTML = '<div class="history-empty">No receipts recorded for ' + escapeHtml(selectedYear || 'this account') + '.</div>';
      return;
    }

    listEl.innerHTML = scoped
      .map((r, idx) => {
        let tag = '';
        if (r.driveStatus === 'saved') {
          tag = '<span class="history-drive-tag history-drive-saved">Drive ✓</span>';
        } else if (r.driveStatus === 'error') {
          tag = '<span class="history-drive-tag history-drive-error">Drive Retry</span>';
        } else if (r.driveStatus === 'saving') {
          tag = '<span class="history-drive-tag history-drive-saving">Saving...</span>';
        }
        return `
          <button type="button" class="history-card" data-idx="${idx}">
            <div>
              <div class="history-name">#${escapeHtml(r.receiptNo)} · ${escapeHtml(r.month)} ${escapeHtml(r.year)}${tag}</div>
              <div class="history-meta">${escapeHtml(r.receivedDisplay || r.receivedDate || '')}${r.remarks ? ' · ' + escapeHtml(r.remarks) : ''}</div>
            </div>
            <div class="history-amt">${escapeHtml(Logic.formatCurrencyPHP(r.amount))}</div>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('.history-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-idx'));
        if (scoped[idx]) {
          openReceiptModal(scoped[idx]);
        }
      });
    });
  }

  function updateDriveStatusBar(receipt) {
    if (!receipt || state.currentReceipt !== receipt) return;
    const bar = $('drive-status-bar');
    const txt = $('drive-status-text');
    const retryBtn = $('btn-retry-drive');
    if (!bar || !txt || !retryBtn) return;

    if (!receipt.driveStatus) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden', 'drive-saving', 'drive-saved', 'drive-error');
    if (receipt.driveStatus === 'saved') {
      bar.classList.add('drive-saved');
      const pathLabel = receipt.driveFolderPath || ('Receipts/' + receipt.year + '/' + receipt.month);
      txt.textContent = isDemoMode
        ? 'Demo Mode: Auto-saved to ' + pathLabel + ' ✓'
        : 'Saved to Google Drive: ' + pathLabel + ' ✓';
      retryBtn.classList.add('hidden');
    } else if (receipt.driveStatus === 'error') {
      bar.classList.add('drive-error');
      txt.textContent = 'Drive backup failed: ' + (receipt.driveError || 'Network error');
      retryBtn.classList.remove('hidden');
    } else {
      bar.classList.add('drive-saving');
      txt.textContent = 'Saving receipt copy to Google Drive...';
      retryBtn.classList.add('hidden');
    }
  }

  async function autoUploadReceiptToDrive(receipt) {
    if (!receipt) return;
    receipt.driveStatus = 'saving';
    receipt.driveError = '';
    updateDriveStatusBar(receipt);
    renderAccountReceipts();

    try {
      const png = Receipt.getReceiptPngBase64(receipt);
      const res = await callApi('saveReceiptImage', {
        pin: state.pin,
        receiptNo: receipt.receiptNo,
        accountNumber: receipt.accountNumber,
        fullname: receipt.fullname,
        month: receipt.month,
        year: receipt.year,
        fileName: png.fileName,
        imageBase64: png.base64
      });
      receipt.driveStatus = 'saved';
      receipt.driveFolderPath = res.folderPath || ('Receipts/' + receipt.year + '/' + receipt.month);
      receipt.driveFileName = res.fileName || png.fileName;
      receipt.driveFileUrl = res.fileUrl || '';
    } catch (err) {
      receipt.driveStatus = 'error';
      receipt.driveError = err && err.message ? err.message : 'Upload failed.';
    } finally {
      updateDriveStatusBar(receipt);
      renderAccountReceipts();
    }
  }

  function openReceiptModal(receipt) {
    state.currentReceipt = receipt;
    Receipt.renderReceiptPreview($('receipt-preview-host'), receipt);
    updateDriveStatusBar(receipt);
    $('receipt-modal').classList.remove('hidden');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  // =========================================================
  // EVENT BINDINGS
  // =========================================================
  function bindEvents() {
    $('pin-keypad').querySelectorAll('.pin-key').forEach((btn) => {
      btn.addEventListener('click', () => handlePinInput(btn.getAttribute('data-key')));
    });

    document.addEventListener('keydown', (e) => {
      if (!$('screen-pin').classList.contains('hidden')) {
        if (/^\d$/.test(e.key)) handlePinInput(e.key);
        else if (e.key === 'Backspace') handlePinInput('back');
        else if (e.key === 'Escape') handlePinInput('clear');
      } else if (e.key === 'Escape') {
        $('month-sheet').classList.add('hidden');
        $('search-results').classList.add('hidden');
      }
    });

    $('member-search').addEventListener('focus', () => {
      if (!String($('member-search').value || '').trim()) {
        renderSearchDropdown('', true);
      }
    });

    $('member-search').addEventListener('input', (e) => {
      const val = e.target.value;
      if (state.selectedMember && val !== state.selectedMember.fullname) {
        state.selectedMember = null;
        state.memberReceipts = [];
        state.memberReceiptsLoading = false;
        state.memberReceiptsReqId += 1;
        $('field-acct').textContent = '—';
        $('field-due').textContent = '—';
        $('field-level').textContent = '—';
        $('field-server').textContent = '—';
        $('field-status-badge').textContent = 'Not Selected';
        $('field-status-badge').className = 'status-pill status-idle';
        renderAccountReceipts();
        updateFormState();
      }
      renderSearchDropdown(val, true);
    });

    $('btn-clear-search').addEventListener('click', () => {
      clearMemberSelection();
      $('member-search').focus();
      renderSearchDropdown('', true);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-group')) {
        $('search-results').classList.add('hidden');
      }
    });

    $('btn-month-picker').addEventListener('click', openMonthPicker);
    $('btn-close-month').addEventListener('click', () => $('month-sheet').classList.add('hidden'));
    $('month-sheet').addEventListener('click', (e) => {
      if (e.target === $('month-sheet')) $('month-sheet').classList.add('hidden');
    });

    $('btn-confirm-cancel').addEventListener('click', () => {
      state.pendingGapMonth = '';
      $('month-confirm-modal').classList.add('hidden');
    });

    $('btn-confirm-proceed').addEventListener('click', () => {
      if (state.pendingGapMonth) {
        commitSelectedMonth(state.pendingGapMonth);
      }
    });

    $('field-year').addEventListener('change', () => {
      const yr = $('field-year').value;
      if (
        state.selectedMember &&
        state.selectedMonth &&
        Logic.isMonthPaid(state.paidMap, state.selectedMember.accountNumber, yr, state.selectedMonth)
      ) {
        clearSelectedMonth();
      }
      renderAccountReceipts();
      updateFormState();
    });

    $('field-received-date').addEventListener('change', updateFormState);
    $('field-amount').addEventListener('input', updateFormState);
    $('payment-form').addEventListener('submit', handleSubmit);

    $('btn-download-png').addEventListener('click', () => {
      if (state.currentReceipt) {
        Receipt.downloadReceiptPng(state.currentReceipt, $('receipt-preview-host'));
      }
    });

    $('btn-retry-drive').addEventListener('click', () => {
      if (state.currentReceipt) {
        autoUploadReceiptToDrive(state.currentReceipt);
      }
    });

    $('btn-new-payment').addEventListener('click', () => {
      $('receipt-modal').classList.add('hidden');
      clearMemberSelection();
      initDefaults();
      $('member-search').focus();
    });

    $('btn-lock').addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_PIN_KEY);
      state.pin = '';
      $('month-sheet').classList.add('hidden');
      $('month-confirm-modal').classList.add('hidden');
      $('receipt-modal').classList.add('hidden');
      $('search-results').classList.add('hidden');
      showPinScreen();
      try {
        clearMemberSelection();
      } catch (_) {}
    });

    $('btn-refresh').addEventListener('click', async () => {
      if (!state.pin) return;
      const btn = $('btn-refresh');
      btn.disabled = true;
      try {
        const data = await callApi('bootstrap', { pin: state.pin });
        applyBootstrapData(state.pin, data);
        if (state.selectedMember) {
          const updated = state.members.find((m) => m.accountNumber === state.selectedMember.accountNumber);
          if (updated) selectMember(updated);
          else clearMemberSelection();
        }
      } catch (err) {
        showFormError('Refresh failed: ' + err.message);
      } finally {
        btn.disabled = false;
      }
    });
    document.addEventListener('dblclick', (e) => {
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('gesturestart', (e) => {
      e.preventDefault();
    }, { passive: false });
  }

  bindEvents();
  startSplash();
})();
