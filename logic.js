(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TelecoopLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const SHORT_MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  const ALLOWED_STATUSES = ['active', 'inactive', 'caste'];

  /**
   * Checks whether a member status is searchable (Active, Inactive, or Caste only).
   * Free, Yearly, and any other status are strictly excluded.
   */
  function isAllowedStatus(status) {
    const normalized = String(status || '').trim().toLowerCase();
    return ALLOWED_STATUSES.includes(normalized);
  }

  /**
   * Normalizes status casing to Active, Inactive, or Caste.
   */
  function normalizeStatus(status) {
    const lower = String(status || '').trim().toLowerCase();
    if (lower === 'active') return 'Active';
    if (lower === 'inactive') return 'Inactive';
    if (lower === 'caste') return 'Caste';
    return String(status || '').trim();
  }

  /**
   * Converts DATABASE_RAW Due Date values (AKINSE / ATRENTA / 15th / 30th) to '15th' or '30th'.
   */
  function convertDueDate(raw) {
    const val = String(raw || '').trim().toUpperCase();
    if (val === 'AKINSE' || val === '15' || val === '15TH') return '15th';
    if (val === 'ATRENTA' || val === '30' || val === '30TH') return '30th';
    return '';
  }

  /**
   * Extracts the default numeric amount from Membership Level (e.g., 'Level 1 - 1000' -> 1000).
   */
  function extractDefaultAmount(membershipLevel) {
    const raw = String(membershipLevel || '').trim();
    if (!raw) return 0;
    const afterDash = raw.match(/-\s*([\d,]+(?:\.\d+)?)/);
    if (afterDash && afterDash[1]) {
      const parsed = Number(afterDash[1].replace(/,/g, ''));
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    const trailing = raw.match(/(\d+(?:\.\d+)?)\s*$/);
    if (trailing && trailing[1]) {
      const parsed = Number(trailing[1]);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    return 0;
  }

  /**
   * Parses a Date or YYYY-MM-DD string into { year, monthIndex, day } in local/calendar terms.
   */
  function extractCalendarYMD(input) {
    if (typeof input === 'string') {
      const m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        return {
          year: Number(m[1]),
          monthIndex: Number(m[2]) - 1,
          day: Number(m[3])
        };
      }
      const d = new Date(input);
      if (!Number.isNaN(d.getTime())) {
        return { year: d.getFullYear(), monthIndex: d.getMonth(), day: d.getDate() };
      }
      return null;
    }
    if (input instanceof Date && !Number.isNaN(input.getTime())) {
      return {
        year: input.getFullYear(),
        monthIndex: input.getMonth(),
        day: input.getDate()
      };
    }
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth(), day: now.getDate() };
  }

  /**
   * Computes Remarks ('Delayed', 'Advanced', or '') using the strict window rule
   * against the selected Month & Year's due date (clamping Feb 30th to Feb 28/29).
   *
   * - diffDays > 0: 'Delayed'
   * - diffDays === 0: ''
   * - -7 <= diffDays <= -1: 'Advanced' (8th-14th for 15th; 23rd-29th for 30th)
   * - diffDays < -7: ''
   */
  function computeRemarks(dueDate, monthName, year, submissionDate) {
    const normalizedDue = convertDueDate(dueDate) || String(dueDate || '').trim();
    const monthIndex = MONTHS.findIndex(
      (m) => m.toLowerCase() === String(monthName || '').trim().toLowerCase()
    );
    const yr = Number(year);
    if (!normalizedDue || monthIndex < 0 || !Number.isFinite(yr)) return '';

    const lastDayOfMonth = new Date(Date.UTC(yr, monthIndex + 1, 0)).getUTCDate();
    const dueDay = normalizedDue === '15th' ? 15 : Math.min(30, lastDayOfMonth);

    const sub = extractCalendarYMD(submissionDate || new Date());
    if (!sub) return '';

    const dueUTC = Date.UTC(yr, monthIndex, dueDay);
    const subUTC = Date.UTC(sub.year, sub.monthIndex, sub.day);
    const diffDays = Math.round((subUTC - dueUTC) / 86400000);

    if (diffDays > 0) return 'Delayed';
    if (diffDays === 0) return '';
    if (diffDays >= -7 && diffDays <= -1) return 'Advanced';
    return '';
  }

  /**
   * Filters a list of raw member objects strictly to Active, Inactive, or Caste.
   */
  function filterSearchableMembers(rawMembers) {
    if (!Array.isArray(rawMembers)) return [];
    return rawMembers.filter((m) => m && isAllowedStatus(m.status));
  }

  /**
   * Searches members by Account Number or Fullname (strictly excluding Free/Yearly).
   * Ranks exact/prefix account number matches first, then name prefix, then substring.
   */
  function searchMembers(members, query, limit) {
    const maxResults = typeof limit === 'number' && limit > 0 ? limit : 25;
    const term = String(query || '').trim().toLowerCase();
    if (!term || !Array.isArray(members)) return [];

    const matches = [];
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (!m || !isAllowedStatus(m.status)) continue;
      const acct = String(m.accountNumber || '').trim().toLowerCase();
      const name = String(m.fullname || '').trim().toLowerCase();
      const acctIdx = acct.indexOf(term);
      const nameIdx = name.indexOf(term);
      if (acctIdx === -1 && nameIdx === -1) continue;

      let score = 4;
      if (acct === term) score = 0;
      else if (acctIdx === 0) score = 1;
      else if (nameIdx === 0) score = 2;
      else if (acctIdx > 0) score = 3;

      matches.push({ member: m, score });
    }

    matches.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return String(a.member.fullname || '').localeCompare(String(b.member.fullname || ''));
    });

    return matches.slice(0, maxResults).map((x) => x.member);
  }

  /**
   * Checks whether a given accountNumber + year + monthName is recorded as paid in paidMap.
   */
  function isMonthPaid(paidMap, accountNumber, year, monthName) {
    if (!paidMap || !accountNumber || !year || !monthName) return false;
    const acctKey = String(accountNumber).trim();
    const yearKey = String(year).trim();
    const targetMonth = String(monthName).trim().toLowerCase();
    const acctEntry = paidMap[acctKey];
    if (!acctEntry) return false;
    const monthsList = acctEntry[yearKey];
    if (!Array.isArray(monthsList)) return false;
    return monthsList.some((m) => String(m || '').trim().toLowerCase() === targetMonth);
  }

  /**
   * Formats a numeric value as Philippine Peso (e.g., ₱1,000.00).
   */
  function formatCurrencyPHP(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return '₱0.00';
    return '₱' + num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /**
   * Formats YYYY-MM-DD (or Date) to 'Nov 15, 2026'.
   */
  function formatReceiptDate(input) {
    const ymd = extractCalendarYMD(input);
    if (!ymd) return '';
    return SHORT_MONTHS[ymd.monthIndex] + ' ' + ymd.day + ', ' + ymd.year;
  }

  /**
   * Returns YYYY-MM-DD for a given Date (defaults to now).
   */
  function getTodayISO(date) {
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  /**
   * Returns the current year clamped to the allowed dropdown years (e.g., [2026, 2027, 2028]).
   */
  function getDefaultYear(years, date) {
    const list = Array.isArray(years) && years.length ? years.map(Number) : [2026, 2027, 2028];
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const current = d.getFullYear();
    if (list.includes(current)) return current;
    if (current < list[0]) return list[0];
    return list[list.length - 1];
  }

  /**
   * Returns top N searchable members ordered by Date of Install (latest to oldest).
   */
  function getRecentInstallSuggestions(members, count) {
    const limit = typeof count === 'number' && count > 0 ? count : 3;
    if (!Array.isArray(members)) return [];

    function parseInstallTime(val) {
      if (!val) return -Infinity;
      const ymd = extractCalendarYMD(val);
      if (ymd) return Date.UTC(ymd.year, ymd.monthIndex, ymd.day);
      const t = Date.parse(String(val));
      return Number.isFinite(t) ? t : -Infinity;
    }

    return members
      .filter((m) => m && isAllowedStatus(m.status))
      .map((m, idx) => ({ member: m, ts: parseInstallTime(m.dateOfInstall), idx: idx }))
      .sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        return b.idx - a.idx;
      })
      .slice(0, limit)
      .map((x) => x.member);
  }

  /**
   * Returns true if a month is UNPAID and should show the '!' warning pill
   * ("Confirm this month to Eron"):
   *   1. Unpaid gap strictly before a later PAID month in the same year
   *      (e.g., Jan-Feb Paid, Mar-May unpaid, Jun Paid -> Mar/Apr/May flagged), OR
   *   2. More than 3 months vacant (4+ unpaid months) after the last paid month
   *      up through the current month (indicating the account may be disconnected).
   */
  function isSkippedUnpaidMonth(paidMap, accountNumber, year, monthName, referenceDate) {
    if (!paidMap || !accountNumber || !year || !monthName) return false;
    if (isMonthPaid(paidMap, accountNumber, year, monthName)) return false;

    const targetIdx = MONTHS.findIndex(
      (m) => m.toLowerCase() === String(monthName).trim().toLowerCase()
    );
    if (targetIdx < 0) return false;

    const yr = Number(year);
    const acctKey = String(accountNumber).trim();
    const yearKey = String(yr);
    const paidList = paidMap[acctKey] && Array.isArray(paidMap[acctKey][yearKey])
      ? paidMap[acctKey][yearKey]
      : [];

    let maxPaidIdx = -1;
    for (let i = 0; i < paidList.length; i++) {
      const idx = MONTHS.findIndex(
        (m) => m.toLowerCase() === String(paidList[i] || '').trim().toLowerCase()
      );
      if (idx > maxPaidIdx) maxPaidIdx = idx;
    }

    // Rule 1: Unpaid gap before a later paid month in the same year
    if (maxPaidIdx > -1 && targetIdx < maxPaidIdx) {
      return true;
    }

    // Rule 2: More than 3 months vacant up to current month (likely disconnected)
    const ref = extractCalendarYMD(referenceDate || new Date());
    if (!ref || !Number.isFinite(yr) || yr > ref.year) {
      return false;
    }

    const upToIdx = yr < ref.year ? 11 : ref.monthIndex;
    const firstUnpaidIdx = maxPaidIdx + 1;
    const vacantCount = upToIdx - firstUnpaidIdx + 1;

    return vacantCount > 3 && targetIdx >= firstUnpaidIdx;
  }

  /**
   * Filters a list of receipts strictly by accountNumber and selected year.
   */
  function filterReceiptsByAccountAndYear(receipts, accountNumber, year) {
    if (!Array.isArray(receipts) || !accountNumber) return [];
    const acct = String(accountNumber).trim();
    const yr = String(year || '').trim();
    return receipts.filter((r) => {
      if (!r) return false;
      if (String(r.accountNumber || '').trim() !== acct) return false;
      if (yr && String(r.year || '').trim() !== yr) return false;
      return true;
    });
  }

  /**
   * Sanitizes a string for Drive / filesystem filenames and formats:
   * "<receiptNo> - <accountNumber> - <fullname> - <month> <year>.png"
   */
  function buildReceiptFileName(receipt) {
    if (!receipt) return 'TELECOOP-Receipt.png';
    const clean = (val) => String(val == null ? '' : val)
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const rcptNo = clean(receipt.receiptNo) || '0';
    const acct = clean(receipt.accountNumber) || '0';
    const name = clean(receipt.fullname) || 'Member';
    const month = clean(receipt.month) || 'Month';
    const yr = clean(receipt.year) || 'Year';
    return rcptNo + ' - ' + acct + ' - ' + name + ' - ' + month + ' ' + yr + '.png';
  }

  /**
   * Strips any leading data:image/...;base64, prefix from a data URL.
   */
  function stripDataUrlPrefix(dataUrl) {
    return String(dataUrl || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
  }

  return {
    MONTHS: MONTHS,
    SHORT_MONTHS: SHORT_MONTHS,
    ALLOWED_STATUSES: ALLOWED_STATUSES,
    isAllowedStatus: isAllowedStatus,
    normalizeStatus: normalizeStatus,
    convertDueDate: convertDueDate,
    extractDefaultAmount: extractDefaultAmount,
    computeRemarks: computeRemarks,
    filterSearchableMembers: filterSearchableMembers,
    searchMembers: searchMembers,
    isMonthPaid: isMonthPaid,
    formatCurrencyPHP: formatCurrencyPHP,
    formatReceiptDate: formatReceiptDate,
    getTodayISO: getTodayISO,
    getDefaultYear: getDefaultYear,
    getRecentInstallSuggestions: getRecentInstallSuggestions,
    isSkippedUnpaidMonth: isSkippedUnpaidMonth,
    filterReceiptsByAccountAndYear: filterReceiptsByAccountAndYear,
    buildReceiptFileName: buildReceiptFileName,
    stripDataUrlPrefix: stripDataUrlPrefix
  };
});
