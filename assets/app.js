(function (root) {
  'use strict';

  const EXPORT_MATRIX = [
    { item: 'Users list', method: 'csv', label: 'CSV Export', note: 'Exportable separately from Users > Export CSV before Dec 31.' },
    { item: 'Leads list', method: 'csv', label: 'CSV Export', note: 'Exportable separately from Leads > Export CSV.' },
    { item: 'Course Progress (per course)', method: 'csv', label: 'CSV Export', note: 'Must be exported per course; no single site-wide dump.' },
    { item: 'Quiz & Survey Results', method: 'csv', label: 'CSV Export', note: 'Exports student submissions/results ONLY — NOT the quiz questions themselves.' },
    { item: 'PDFs, Audio, & Media Assets', method: 'manual', label: 'Download Individually', note: 'Must be downloaded file-by-file; no one-click full course ZIP.' },
    { item: 'Text Lessons, Quizzes, & Surveys', method: 'manual', label: 'Manual Copy-Paste', note: 'No native bulk text/quiz export from Course Builder.' },
    { item: 'Single-file Full Course Archive', method: 'blocked', label: 'Not Exportable', note: 'Course Builder cannot export an entire course as one file.' },
    { item: 'Quiz Questions Themselves', method: 'blocked', label: 'Not Exportable', note: 'Quiz Results CSV does NOT include question banks; copy manually.' },
    { item: 'Community Posts, Comments & Reactions', method: 'blocked', label: 'Not Exportable', note: 'Thinkific does not provide a native export for Community content.' },
    { item: 'Course Reviews', method: 'blocked', label: 'Not Exportable', note: 'Not included in native exports; capture screenshots or copy manually.' }
  ];

  function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function detectCsvType(headers) {
    const h = headers.map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const has = (k) => h.some((col) => col.includes(k));
    if (has('percentagecompleted') || has('progress') || has('completedat') || has('coursename')) return 'course_progress';
    if (has('quiz') || has('survey') || has('score') || has('question')) return 'quiz_survey_results';
    if (has('lead') || has('source')) return 'leads';
    if (has('email') && (has('firstname') || has('lastname') || has('userid'))) return 'users';
    return 'generic_csv';
  }

  function parseExportCsv(rawText, filename) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return null;
    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map(parseCsvLine);
    const csvType = detectCsvType(headers);
    const emailIdx = headers.findIndex((h) => /email/i.test(h));
    const uniqueEmails = new Set();
    if (emailIdx >= 0) {
      for (const r of rows) {
        const em = (r[emailIdx] || '').trim().toLowerCase();
        if (em) uniqueEmails.add(em);
      }
    }
    return {
      filename: filename || 'pasted.csv',
      csvType,
      headers,
      rowCount: rows.length,
      uniqueEmails: uniqueEmails.size
    };
  }

  function evaluateAccountStatus(plan) {
    if (plan === 'free') {
      return {
        severity: 'danger',
        headline: 'Moves to Limited Free on Dec 31, 2026',
        detail: 'Starting Dec 31, 2026: cannot create/edit/publish content, cannot self-export, and new students cannot enroll or purchase. Existing students keep 60 days of access. Content is NOT deleted; you can still contact Support later for temporary export access or student records, or upgrade to Start ($109/mo or $978/yr).'
      };
    }
    if (plan === 'basic') {
      return {
        severity: 'ok',
        headline: 'Existing Basic Plan Is Unchanged (Unless You Cancel/Switch)',
        detail: 'Basic closed to new sign-ups, upgrades, and downgrades on Nov 1, 2026 — but existing Basic accounts keep their current plan, price, and features. Note: if you cancel or switch plans, you cannot return to Basic, and canceling after Dec 31 moves the account to limited Free.'
      };
    }
    if (plan === 'paid_canceling') {
      return {
        severity: 'warn',
        headline: 'Canceling or Failed Renewal After Dec 31 Moves to Limited Free',
        detail: 'Export all Users, Leads, per-course Progress, and Quiz/Survey Results CSVs — plus manual copies of text lessons, quiz questions, reviews, and community posts — BEFORE canceling so you do not have to request temporary export access from Support.'
      };
    }
    return {
      severity: 'ok',
      headline: 'Active Paid Plan (Start / Grow / Expand) Remains Unchanged',
      detail: 'Active paid accounts keep full self-export and publishing access. Lowest plan for new creators is Start ($109/mo or $978/yr).'
    };
  }

  const SAMPLE_PROGRESS_CSV = [
    'User ID,First Name,Last Name,Email,Course Name,Percentage Completed,Started At,Completed At',
    '1001,Alex,Rivera,alex@example.invalid,Intro to Product Design,100%,2026-10-05,2026-11-01',
    '1002,Sam,Patel,sam@example.invalid,Intro to Product Design,65%,2026-11-12,',
    '1003,Jordan,Lee,jordan@example.invalid,Intro to Product Design,20%,2026-12-02,',
    '1004,Taylor,Kim,taylor@example.invalid,Intro to Product Design,85%,2026-12-10,'
  ].join('\n');

  const api = {
    EXPORT_MATRIX,
    parseExportCsv,
    evaluateAccountStatus,
    SAMPLE_PROGRESS_CSV
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ThinkificExit = api;
  }

  if (typeof document === 'undefined') return;

  function isProUnlocked() {
    const cfg = root.THKEX_CONFIG || {};
    if (cfg.proPreunlocked) return true;
    try { return localStorage.getItem('thinkificexit_pro_unlocked') === '1'; } catch (_e) { return false; }
  }

  function validateUnlockCode(code) {
    const prefix = (root.THKEX_CONFIG && root.THKEX_CONFIG.unlockPrefix) || 'THKEX-PRO-';
    const clean = String(code || '').trim().toUpperCase();
    return clean.startsWith(prefix) && clean.length >= prefix.length + 4;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const parsedFiles = [];

  function renderPlanStatus() {
    const plan = document.getElementById('planSelect').value;
    const res = evaluateAccountStatus(plan);
    const el = document.getElementById('planBanner');
    el.className = 'alert ' + res.severity;
    el.innerHTML = '<strong>' + escapeHtml(res.headline) + ':</strong> ' + escapeHtml(res.detail);
  }

  function renderFilesSummary() {
    const typesPresent = new Set(parsedFiles.map((f) => f.csvType));
    const totalRows = parsedFiles.reduce((acc, f) => acc + f.rowCount, 0);
    const maxEmails = parsedFiles.reduce((acc, f) => Math.max(acc, f.uniqueEmails), 0);

    document.getElementById('kpiFiles').textContent = parsedFiles.length;
    document.getElementById('kpiRows').textContent = totalRows.toLocaleString();
    document.getElementById('kpiEmails').textContent = maxEmails.toLocaleString();

    const missingCore = [];
    if (!typesPresent.has('users')) missingCore.push('Users CSV');
    if (!typesPresent.has('leads')) missingCore.push('Leads CSV');
    if (!typesPresent.has('course_progress')) missingCore.push('Course Progress CSV');
    if (!typesPresent.has('quiz_survey_results')) missingCore.push('Quiz/Survey Results CSV');
    document.getElementById('kpiMissingCsv').textContent = missingCore.length;
    document.getElementById('kpiMissingSub').textContent = missingCore.length ? ('Missing: ' + missingCore.join(', ')) : 'All 4 core CSV types loaded!';

    const tbody = document.getElementById('filesBody');
    tbody.innerHTML = parsedFiles.map((f) =>
      '<tr><td class="mono">' + escapeHtml(f.filename) + '</td><td><span class="pill csv">' +
      escapeHtml(f.csvType) + '</span></td><td class="mono">' + f.rowCount +
      '</td><td class="mono">' + f.uniqueEmails + '</td></tr>'
    ).join('') || '<tr><td colspan="4" class="muted">No CSVs loaded yet. Drop exported Thinkific CSVs or load the synthetic demo.</td></tr>';
  }

  function updateProUi() {
    const unlocked = isProUnlocked();
    const badge = document.getElementById('proStatusBadge');
    ['btnExportChecklist', 'btnExportManifest', 'btnExportIcs'].forEach((id) => {
      document.getElementById(id).disabled = !unlocked;
    });
    badge.textContent = unlocked ? 'Pro Unlocked' : 'Free Mode (Preview)';
    badge.className = unlocked ? 'badge ok' : 'badge accent';
  }

  function buildChecklistMd() {
    const plan = document.getElementById('planSelect').value;
    const status = evaluateAccountStatus(plan);
    const loadedLines = parsedFiles.map((f) => '- `' + f.filename + '` (' + f.csvType + ', ' + f.rowCount + ' rows, ' + f.uniqueEmails + ' unique emails)').join('\n');
    const matrixLines = EXPORT_MATRIX.map((m) => '- [' + m.label + '] **' + m.item + '**: ' + m.note).join('\n');
    return [
      '# Thinkific Pre-Dec-31 Backup & Migration Checklist',
      '',
      '- **Account Status**: ' + status.headline,
      '- **Key Rule**: Starting Dec 31, 2026, limited Free accounts cannot self-export (contact Thinkific Support later for temporary export access or student record copies). Existing students keep 60 days of access; content is not deleted.',
      '- **Lowest New Paid Tier**: Start ($109/month or $978/year). Existing Basic plans remain unchanged unless canceled/switched.',
      '',
      '## Local CSV Exports Reconciled',
      loadedLines || '- None loaded yet',
      '',
      '## Official Export Matrix & Non-Exportable Gaps',
      matrixLines,
      '',
      '## Immediate Action Steps Before Dec 31, 2026',
      '1. Export Users, Leads, per-course Progress, and Quiz/Survey Results CSVs.',
      '2. Download PDFs, audio, and media files individually from Course Builder.',
      '3. Manually copy text lessons, quiz questions (not in Quiz Results CSV), community posts/comments/reactions, and course reviews.',
      '4. Notify existing students about the 60-day access window if moving to limited Free.'
    ].join('\n') + '\n';
  }

  function buildIcs() {
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ThinkificExit//Offline Calendar//EN',
      'BEGIN:VEVENT',
      'UID:thinkific-20261231@thinkificexit.local',
      'DTSTAMP:20261227T000000Z',
      'DTSTART;VALUE=DATE:20261231',
      'DTEND;VALUE=DATE:20270101',
      'SUMMARY:Thinkific Free Accounts Move to Limited Free (Self-Export Ends)',
      'DESCRIPTION:Starting Dec 31 2026 existing Free accounts move to limited Free. Self-export stops (contact Support later for temporary export access). Existing students keep 60 days of access.',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:thinkific-60day-20270301@thinkificexit.local',
      'DTSTAMP:20261227T000000Z',
      'DTSTART;VALUE=DATE:20270301',
      'DTEND;VALUE=DATE:20270302',
      'SUMMARY:Thinkific Limited Free — 60-Day Existing Student Access Window Ends',
      'DESCRIPTION:60 days after Dec 31 2026 limited Free transition.',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n') + '\r\n';
  }

  document.addEventListener('DOMContentLoaded', function () {
    const cfg = root.THKEX_CONFIG || {};
    document.querySelectorAll('.js-price').forEach((el) => { el.textContent = '$' + (cfg.priceUsd || 15); });
    const checkout = document.getElementById('proCheckoutLink');
    if (checkout && cfg.checkoutUrl) checkout.href = cfg.checkoutUrl;

    const matrixBody = document.getElementById('matrixBody');
    matrixBody.innerHTML = EXPORT_MATRIX.map((m) =>
      '<tr><td><strong>' + escapeHtml(m.item) + '</strong></td><td><span class="pill ' + m.method + '">' +
      escapeHtml(m.label) + '</span></td><td>' + escapeHtml(m.note) + '</td></tr>'
    ).join('');

    document.getElementById('planSelect').addEventListener('change', renderPlanStatus);

    document.getElementById('btnLoadDemo').addEventListener('click', function () {
      parsedFiles.length = 0;
      const demo = parseExportCsv(SAMPLE_PROGRESS_CSV, 'course-progress-demo.csv');
      if (demo) parsedFiles.push(demo);
      document.getElementById('csvInput').value = SAMPLE_PROGRESS_CSV;
      renderFilesSummary();
    });

    document.getElementById('btnParseText').addEventListener('click', function () {
      const res = parseExportCsv(document.getElementById('csvInput').value, 'pasted-' + (parsedFiles.length + 1) + '.csv');
      if (res) {
        parsedFiles.push(res);
        renderFilesSummary();
      }
    });

    document.getElementById('btnClear').addEventListener('click', function () {
      parsedFiles.length = 0;
      document.getElementById('csvInput').value = '';
      renderFilesSummary();
    });

    document.getElementById('csvFiles').addEventListener('change', function (ev) {
      const files = Array.from(ev.target.files || []);
      files.forEach((f) => {
        const reader = new FileReader();
        reader.onload = function () {
          const parsed = parseExportCsv(String(reader.result || ''), f.name);
          if (parsed) {
            parsedFiles.push(parsed);
            renderFilesSummary();
          }
        };
        reader.readAsText(f);
      });
    });

    document.getElementById('btnUnlock').addEventListener('click', function () {
      const code = document.getElementById('unlockCode').value;
      const msg = document.getElementById('unlockMsg');
      if (validateUnlockCode(code)) {
        try { localStorage.setItem('thinkificexit_pro_unlocked', '1'); } catch (_e) {}
        msg.textContent = 'Unlocked! Pre-Dec-31 backup checklist, manifest, and .ics exports are active.';
        msg.style.color = '#86efac';
        updateProUi();
      } else {
        msg.textContent = 'Invalid code format. Expected ' + (cfg.unlockPrefix || 'THKEX-PRO-') + 'XXXX.';
        msg.style.color = '#fca5a5';
      }
    });

    document.getElementById('btnExportChecklist').addEventListener('click', function () {
      if (!isProUnlocked()) return;
      downloadFile('thinkific-pre-dec31-backup-checklist.md', buildChecklistMd(), 'text/markdown;charset=utf-8');
    });
    document.getElementById('btnExportManifest').addEventListener('click', function () {
      if (!isProUnlocked()) return;
      downloadFile('thinkific-csv-inventory.json', JSON.stringify({ files: parsedFiles, exportMatrix: EXPORT_MATRIX }, null, 2) + '\n', 'application/json;charset=utf-8');
    });
    document.getElementById('btnExportIcs').addEventListener('click', function () {
      if (!isProUnlocked()) return;
      downloadFile('thinkific-dec31-deadlines.ics', buildIcs(), 'text/calendar;charset=utf-8');
    });

    const demo = parseExportCsv(SAMPLE_PROGRESS_CSV, 'course-progress-demo.csv');
    if (demo) parsedFiles.push(demo);
    document.getElementById('csvInput').value = SAMPLE_PROGRESS_CSV;
    renderPlanStatus();
    renderFilesSummary();
    updateProUi();
  });
})(typeof window !== 'undefined' ? window : globalThis);
