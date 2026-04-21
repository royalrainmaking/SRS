/* ============================================================
   SRS — Safety Reporting System
   app.js  |  Frontend Logic & Google Sheets Integration
   ============================================================ */

'use strict';

// ============================================================
// CONFIG & STATE
// ============================================================
const CONFIG = {
  SHEET_ID: '1kDSrdRg2auUc1cLw-HLV7_Ms8ryS567SX7hNANIdqXI',
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzPlIyxw6owLVZ9RIxuC9MUsloaf11wQq2X34AAM613onYmxG0h7-Zm0qR6B6I3RumX/exec',
  ORG_PREFIX: 'SRS',
  ORG_NAME: 'Safety Reporting Department',
};

let allRecords = [];
let selectedReportType = 'voluntary';
let currentEditRefNo = null;
let charts = {};
let isAdmin = false;
let currentStep = 1;
const totalSteps = 5;

// ============================================================
// ADMIN COMMANDS
// ============================================================
function loginAdmin() {
  const pwd = document.getElementById('adminPwd').value;
  if (pwd === 'admin123') {
    isAdmin = true;
    showToast('เข้าสู่ระบบสิทธิ์ Admin สำเร็จ', 'success');
    document.getElementById('adminAuthBlock').innerHTML = '<span class="admin-logged-in"><span class="material-symbols-outlined" style="vertical-align:bottom; font-size:1.1rem; margin-right:4px;">verified_user</span> Admin Mode</span> <button onclick="logoutAdmin()" class="admin-btn"><span class="material-symbols-outlined" style="font-size: 1.1rem; line-height: 1;">lock</span></button>';
    renderRecords(allRecords);
  } else {
    showToast('รหัสผ่านไม่ถูกต้อง', 'error');
  }
}

function logoutAdmin() {
  isAdmin = false;
  showToast('ออกจากระบบ Admin แล้ว', 'info');
  document.getElementById('adminAuthBlock').innerHTML = `
    <input type="password" id="adminPwd" placeholder="Admin Pass" class="admin-input" />
    <button onclick="loginAdmin()" class="admin-btn"><span class="material-symbols-outlined" style="font-size: 1.1rem; line-height: 1;">lock_open</span></button>
  `;
  renderRecords(allRecords);
}

// ============================================================
// UTILITIES
// ============================================================
function generateRefNo() {
  const now = new Date();
  const ymd = now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${CONFIG.ORG_PREFIX}-${ymd}-${rand}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' });
}

function showToast(msg, type = 'info', duration = 4000) {
  const icons = { success: 'check_circle', error: 'cancel', info: 'info', warning: 'warning' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="material-symbols-outlined emoji-icon">${icons[type] || 'info'}</span><span>${msg}</span>`;
  document.getElementById('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), duration);
}

function setLoading(loading) {
  const btn = document.getElementById('submitBtn');
  const txt = btn.querySelector('.btn-text');
  const ldr = btn.querySelector('.btn-loader');
  btn.disabled = loading;
  txt.classList.toggle('hidden', loading);
  ldr.classList.toggle('visible', loading);
}

// ============================================================
// NAVIGATION
// ============================================================
function initNav() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('view' + capitalize(view)).classList.add('active');
      if (view === 'dashboard') initDashboard();
      if (view === 'records') loadRecords();
    });
  });
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ============================================================
// REPORT TYPE SELECTION
// ============================================================
document.querySelectorAll('.type-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.type-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedReportType = card.dataset.type;

    // Auto-check confidential toggle for confidential type
    const confToggle = document.getElementById('isConfidential');
    if (selectedReportType === 'confidential') {
      confToggle.checked = true;
      toggleConfidential(confToggle);
    } else {
      confToggle.checked = false;
      toggleConfidential(confToggle);
    }
  });
});

// ============================================================
// SEVERITY SELECTOR
// ============================================================
function setSeverity(val) {
  document.querySelectorAll('.sev-opt').forEach(o => o.classList.remove('active'));
  document.querySelector(`.sev-opt[data-val="${val}"]`).classList.add('active');
  document.getElementById('severityLevel').value = val;
}

// ============================================================
// CONFIDENTIAL TOGGLE
// ============================================================
function toggleConfidential(checkbox) {
  const fields = document.getElementById('reporterFields');
  if (checkbox.checked) {
    fields.classList.add('blurred');
    showToast('โหมดปกปิดชื่อ: ข้อมูลผู้รายงานจะถูก De-identified', 'info', 3000);
  } else {
    fields.classList.remove('blurred');
  }
}

// ============================================================
// REF NO PREVIEW
// ============================================================
function updateRefPreview() {
  const dateEl = document.getElementById('occurrenceDate');
  const prefix = CONFIG.ORG_PREFIX;
  if (dateEl.value) {
    const d = dateEl.value.replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    document.getElementById('refNoPreview').textContent = `${prefix}-${d}-${rand}`;
  } else {
    document.getElementById('refNoPreview').textContent = `${prefix}-YYYYMMDD-####`;
  }
}
document.getElementById('occurrenceDate').addEventListener('change', updateRefPreview);
updateRefPreview();

// ============================================================
// FORM VALIDATION
// ============================================================
function validateForm() {
  const required = ['occurrenceDate', 'occurrenceTime', 'location', 'eventTitle', 'eventDescription'];
  let valid = true;
  required.forEach(id => {
    const el = document.getElementById(id);
    el.classList.remove('error');
    if (!el.value.trim()) {
      el.classList.add('error');
      valid = false;
    }
  });
  if (!document.querySelector('input[name="reportCategory"]:checked')) {
    showToast('กรุณาเลือกประเภทรายงาน (Type of Report)', 'error');
    valid = false;
  }
  if (!document.getElementById('severityLevel').value) {
    showToast('กรุณาเลือกระดับความรุนแรง (Severity Level)', 'error');
    valid = false;
  }
  return valid;
}

// ============================================================
// BUILD JSON PAYLOAD
// ============================================================
function buildPayload() {
  const isConf = document.getElementById('isConfidential').checked;
  const hfChecked = [...document.querySelectorAll('input[name="hf"]:checked')].map(el => el.value);
  const refNo = generateRefNo();

  const payload = {
    refNo,
    timestamp: new Date().toISOString(),
    reportType: document.querySelector('.type-card.selected')?.querySelector('.type-label')?.textContent || selectedReportType,
    reportCategory: document.querySelector('input[name="reportCategory"]:checked')?.value || '',
    severityLevel: document.getElementById('severityLevel').value,
    occurrenceDate: document.getElementById('occurrenceDate').value,
    occurrenceTime: document.getElementById('occurrenceTime').value,
    location: document.getElementById('location').value,
    aircraftType: document.getElementById('aircraftType').value,
    aircraftReg: document.getElementById('aircraftReg').value,
    ataChapter: document.getElementById('ataChapter').value,
    eventTitle: document.getElementById('eventTitle').value,
    eventDescription: document.getElementById('eventDescription').value,
    actionTaken: document.getElementById('actionTaken').value,
    weatherCondition: document.getElementById('weatherCondition').value,
    lightCondition: document.getElementById('lightCondition').value,
    humanFactors: hfChecked.join(', '),
    rootCauseWhys: document.getElementById('rootCauseWhys').value,
    isConfidential: isConf ? 'Yes' : 'No',
    reporterName: isConf ? '[CONFIDENTIAL]' : document.getElementById('reporterName').value,
    reporterContact: isConf ? '[CONFIDENTIAL]' : document.getElementById('reporterContact').value,
    status: 'รอดำเนินการ',
    safetyAction: '',
  };
  return payload;
}

// ============================================================
// SUBMIT FORM → GOOGLE SHEETS
// ============================================================
document.getElementById('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateForm()) return;

  if (!CONFIG.SCRIPT_URL) {
    showToast('กรุณาตั้งค่า Apps Script URL ก่อน (ไปที่เมนู ⚙️ ตั้งค่า)', 'error', 5000);
    return;
  }

  setLoading(true);

  try {
    const payload = buildPayload();
    // Save to localStorage as fallback
    saveToLocal(payload);

    // POST to Google Apps Script
    // หมายเหตุ: ใช้ Content-Type: text/plain เพราะ application/json ถูกบล็อกใน no-cors mode
    await fetch(CONFIG.SCRIPT_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'addReport', data: payload }),
    });

    showToast(`ส่งรายงานสำเร็จ! Ref No.: ${payload.refNo}`, 'success', 6000);
    document.getElementById('refNoPreview').textContent = payload.refNo;
    setTimeout(() => resetForm(), 1500);
  } catch (err) {
    console.error(err);
    showToast('เกิดข้อผิดพลาดในการส่งข้อมูล — บันทึกไว้ใน Local Storage แล้ว', 'warning', 5000);
  } finally {
    setLoading(false);
  }
});

// ============================================================
// LOCAL STORAGE FALLBACK
// ============================================================
function saveToLocal(payload) {
  const stored = getLocalRecords();
  stored.unshift(payload);
  localStorage.setItem('srs_records', JSON.stringify(stored));
}

function getLocalRecords() {
  try { return JSON.parse(localStorage.getItem('srs_records') || '[]'); }
  catch { return []; }
}

// ============================================================
// RESET FORM
// ============================================================
function resetForm() {
  document.getElementById('reportForm').reset();
  document.querySelectorAll('.field-input').forEach(el => el.classList.remove('error'));
  document.querySelectorAll('.sev-opt').forEach(o => o.classList.remove('active'));
  document.getElementById('severityLevel').value = '';
  document.getElementById('isConfidential').checked = false;
  document.getElementById('reporterFields').classList.remove('blurred');
  updateRefPreview();
  currentStep = 1;
  updateStepView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  showToast('ล้างข้อมูลแบบฟอร์มแล้ว', 'info', 2000);
}

// ============================================================
// STEP WIZARD
// ============================================================
function updateStepView() {
  const sections = document.querySelectorAll('.form-section');
  sections.forEach((sec, idx) => {
    if (idx === currentStep - 1) {
      sec.classList.add('active-step');
    } else {
      sec.classList.remove('active-step');
    }
  });

  const progress = (currentStep / totalSteps) * 100;
  document.getElementById('stepProgressFill').style.width = `${progress}%`;
  document.getElementById('stepText').textContent = `ขั้นตอน ${currentStep} จาก ${totalSteps}`;

  document.getElementById('btnPrevStep').style.display = currentStep > 1 ? 'inline-flex' : 'none';
  if (currentStep === totalSteps) {
    document.getElementById('btnNextStep').style.display = 'none';
    document.getElementById('submitBtn').style.display = 'inline-flex';
  } else {
    document.getElementById('btnNextStep').style.display = 'inline-flex';
    document.getElementById('submitBtn').style.display = 'none';
  }
}

function nextStep() {
  if (!validateCurrentStep()) return;
  if (currentStep < totalSteps) {
    currentStep++;
    updateStepView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function prevStep() {
  if (currentStep > 1) {
    currentStep--;
    updateStepView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function validateCurrentStep() {
  const activeSection = document.querySelectorAll('.form-section')[currentStep - 1];
  if (!activeSection) return true;

  const inputs = activeSection.querySelectorAll('[required]');
  let valid = true;

  inputs.forEach(el => {
    el.classList.remove('error');
    if (!el.value.trim()) {
      el.classList.add('error');
      valid = false;
    }
  });

  if (currentStep === 2) {
    if (!document.querySelector('input[name="reportCategory"]:checked')) {
      showToast('กรุณาเลือกประเภทของเหตุการณ์', 'error');
      return false;
    }
    if (!document.getElementById('severityLevel').value) {
      showToast('กรุณาเลือกระดับความรุนแรง', 'error');
      return false;
    }
  }

  if (!valid) {
    showToast('กรุณากรอกข้อมูลที่จำเป็น (*) ให้ครบถ้วน', 'warning');
  }
  return valid;
}

// ============================================================
// LOAD RECORDS
// ============================================================
async function loadRecords() {
  const tbody = document.getElementById('recordsBody');

  // ① แสดง localStorage ทันทีก่อนเลย (ไม่รอ Sheet)
  const localData = getLocalRecords();
  if (localData.length > 0) {
    allRecords = localData;
    renderRecords(allRecords);
  } else {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">⏳ กำลังโหลดจาก Google Sheets...</td></tr>';
  }

  // ② โหลดจาก Google Sheets ด้านหลัง (ไม่บล็อก UI)
  if (CONFIG.SCRIPT_URL) {
    fetchFromSheet()
      .then(sheetData => {
        // ✅ ใช้ข้อมูลจาก Sheet เฉพาะเมื่อมีข้อมูลจริง (> 0 แถว)
        // ป้องกัน Sheet ว่าง / Sheet ใหม่ยังไม่มีข้อมูล มา override local data
        if (sheetData && sheetData.length > 0) {
          const sheetRefs = new Set(sheetData.map(r => String(r.refNo)));
          const localOnly = localData.filter(r => !sheetRefs.has(String(r.refNo)));
          allRecords = [...localOnly, ...sheetData];
          allRecords.sort((a, b) =>
            new Date(b.timestamp || b.occurrenceDate) - new Date(a.timestamp || a.occurrenceDate)
          );
          renderRecords(allRecords);
          showToast(`โหลดจาก Google Sheets สำเร็จ — ${sheetData.length} รายการ`, 'success', 3000);
        } else {
          // Sheet ว่าง → คง local data ไว้ แต่แจ้งเตือน
          if (localData.length > 0) {
            showToast('Google Sheets ยังไม่มีข้อมูล — แสดงจาก Local Storage', 'info', 3000);
          } else {
            document.getElementById('recordsBody').innerHTML =
              '<tr><td colspan="6" class="empty-state">ยังไม่มีรายการรายงาน<br><small style="color:#94a3b8">ส่งรายงานก่อน หรือกด 🔄 รีเฟรช</small></td></tr>';
          }
        }
      })
      .catch(err => {
        console.warn('Sheet fetch failed, showing local data only:', err);
        if (localData.length === 0) {
          document.getElementById('recordsBody').innerHTML =
            '<tr><td colspan="6" class="empty-state">ไม่สามารถเชื่อมต่อ Google Sheets<br><small style="color:#94a3b8">กด 🔄 รีเฟรช เพื่อลองใหม่</small></td></tr>';
        }
      });
  }
}


function renderRecords(records) {
  const tbody = document.getElementById('recordsBody');
  if (records.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">ไม่พบรายการที่ตรงกับเงื่อนไข</td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => {
    const isConf = r.isConfidential === 'Yes' || r.reportType === 'รายงานปกปิดชื่อ';
    const isBlurred = isConf && !isAdmin;
    const blurClass = isBlurred ? 'row-blurred' : '';
    const clickHandler = isBlurred ? `onclick="showToast('กรุณาเข้าสู่ระบบ Admin เพื่อดูข้อมูลปกปิดชื่อ', 'error')"` : `onclick="openRecordModal('${r.refNo}')"`;

    return `
    <tr ${clickHandler} style="cursor: pointer;" class="clickable-row ${blurClass}">
      <td><span class="refno-tag">${r.refNo || '—'}</span></td>
      <td>${formatDate(r.occurrenceDate)}</td>
      <td><span style="font-size:0.82rem">${r.reportType || '—'}</span></td>
      <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${r.eventTitle || ''}">${r.eventTitle || '—'}</td>
      <td><span class="sev-badge sev-b${r.severityLevel || 1}">${r.severityLevel || '—'}</span></td>
      <td>${statusBadge(r.status)}</td>
    </tr>
  `}).join('');
}

function statusBadge(status) {
  const map = {
    'รอดำเนินการ': 'wait',
    'กำลังวิเคราะห์': 'analyse',
    'ดำเนินการแล้ว': 'done',
    'ปิดเคส': 'closed',
  };
  const cls = map[status] || 'wait';
  return `<span class="status-badge status-${cls}">${status || 'รอดำเนินการ'}</span>`;
}

function filterRecords() {
  const search = document.getElementById('searchFilter').value.toLowerCase();
  const typeF = document.getElementById('typeFilter').value;
  const statF = document.getElementById('statusFilter').value;

  const filtered = allRecords.filter(r => {
    const matchSearch = !search || [r.refNo, r.eventTitle, r.reporterPosition, r.location]
      .some(v => (v || '').toLowerCase().includes(search));
    const matchType = !typeF || (r.reportType || '') === typeF;
    const matchStat = !statF || (r.status || '') === statF;
    return matchSearch && matchType && matchStat;
  });
  renderRecords(filtered);
}

// ============================================================
// PRINT REPORT
// ============================================================
function printCurrentRecord() {
  window.print();
}

// ============================================================
// MODAL — VIEW RECORD
// ============================================================
function openRecordModal(refNo) {
  const record = allRecords.find(r => r.refNo === refNo);
  if (!record) return;
  currentEditRefNo = refNo;

  document.getElementById('modalTitle').innerHTML = `<span class="material-symbols-outlined" style="vertical-align:bottom; margin-right:6px;">description</span> ${record.refNo}`;
  document.getElementById('statusUpdate').value = record.status || 'รอดำเนินการ';
  document.getElementById('actionUpdate').value = record.safetyAction || '';

  const body = document.getElementById('modalBody');
  body.innerHTML = `
    <div class="modal-detail-grid">
      <div class="detail-item"><span class="detail-key">Ref No.</span><span class="detail-val"><span class="refno-tag">${record.refNo}</span></span></div>
      <div class="detail-item"><span class="detail-key">วันที่เกิดเหตุ</span><span class="detail-val">${formatDate(record.occurrenceDate)} ${record.occurrenceTime || ''}</span></div>
      <div class="detail-item"><span class="detail-key">ประเภท</span><span class="detail-val">${record.reportType || '—'}</span></div>
      <div class="detail-item"><span class="detail-key">หมวด</span><span class="detail-val">${record.reportCategory || '—'}</span></div>
      <div class="detail-item"><span class="detail-key">ความรุนแรง</span><span class="detail-val"><span class="sev-badge sev-b${record.severityLevel || 1}">${record.severityLevel || '—'}</span></span></div>
      <div class="detail-item"><span class="detail-key">สถานที่</span><span class="detail-val">${record.location || '—'}</span></div>
      <div class="detail-item"><span class="detail-key">อากาศยาน</span><span class="detail-val">${record.aircraftType || '—'} ${record.aircraftReg || ''}</span></div>
      <div class="detail-item"><span class="detail-key">ATA Chapter</span><span class="detail-val">${record.ataChapter || '—'}</span></div>
      <div class="detail-item full"><span class="detail-key">หัวข้อ</span><span class="detail-val">${record.eventTitle || '—'}</span></div>
      <div class="detail-item full"><span class="detail-key">รายละเอียด</span><span class="detail-val" style="white-space:pre-wrap">${record.eventDescription || '—'}</span></div>
      <div class="detail-item full"><span class="detail-key">การแก้ไขเบื้องต้น</span><span class="detail-val">${record.actionTaken || '—'}</span></div>
      <div class="detail-item full"><span class="detail-key">Human Factors</span><span class="detail-val">${record.humanFactors || '—'}</span></div>
      <div class="detail-item full"><span class="detail-key">5 Whys</span><span class="detail-val" style="white-space:pre-wrap">${record.rootCauseWhys || '—'}</span></div>
      <div class="detail-item"><span class="detail-key">ผู้รายงาน</span><span class="detail-val">${record.reporterName || '—'}</span></div>
      <div class="detail-item"><span class="detail-key">ปกปิดชื่อ</span><span class="detail-val">${record.isConfidential === 'Yes' ? '<span class="material-symbols-outlined emoji-icon" style="color:var(--amber-500)">lock</span> ใช่' : 'ไม่'}</span></div>
      <div class="detail-item"><span class="detail-key">สถานะ</span><span class="detail-val">${statusBadge(record.status)}</span></div>
      ${record.safetyAction ? `<div class="detail-item full"><span class="detail-key">Safety Dept. Action</span><span class="detail-val">${record.safetyAction}</span></div>` : ''}
    </div>
  `;

  document.getElementById('adminUpdateSection').style.display = isAdmin ? 'block' : 'none';
  document.getElementById('btnSaveUpdate').style.display = isAdmin ? 'inline-flex' : 'none';

  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  currentEditRefNo = null;
}

async function updateRecord() {
  if (!currentEditRefNo) return;
  const newStatus = document.getElementById('statusUpdate').value;
  const safetyAction = document.getElementById('actionUpdate').value;

  // Update in localStorage
  const local = getLocalRecords();
  const idx = local.findIndex(r => r.refNo === currentEditRefNo);
  if (idx >= 0) {
    local[idx].status = newStatus;
    local[idx].safetyAction = safetyAction;
    localStorage.setItem('srs_records', JSON.stringify(local));
    allRecords = local;
  }

  // Update in Google Sheets
  if (CONFIG.SCRIPT_URL) {
    try {
      await fetch(CONFIG.SCRIPT_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'updateReport', refNo: currentEditRefNo, status: newStatus, safetyAction }),
      });
    } catch (err) { console.warn(err); }
  }

  showToast(`อัปเดตรายงาน ${currentEditRefNo} เรียบร้อย`, 'success');
  closeModal();
  renderRecords(allRecords);
}

// ============================================================
// DASHBOARD
// ============================================================
function initDashboard() {
  // ① แสดงข้อมูลจาก Local ก่อนเพื่อให้เห็นทันที
  const local = getLocalRecords();
  allRecords = local.length ? local : allRecords;
  updateDashboardUI();

  // ② ดึงข้อมูลจาก Google Sheets จริงเพื่อความแม่นยำ
  if (CONFIG.SCRIPT_URL) {
    fetchFromSheet()
      .then(sheetData => {
        if (sheetData && sheetData.length > 0) {
          allRecords = sheetData;
          updateDashboardUI();
        }
      })
      .catch(err => console.warn('Dashboard sheet fetch skipped:', err));
  }
}

function updateDashboardUI() {

  const now = new Date();
  document.getElementById('statTotal').textContent = allRecords.length;
  document.getElementById('statThisMonth').textContent = allRecords.filter(r => {
    const d = new Date(r.timestamp || r.occurrenceDate);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  document.getElementById('statCritical').textContent = allRecords.filter(r => Number(r.severityLevel) >= 4).length;
  document.getElementById('statClosed').textContent = allRecords.filter(r => r.status === 'ปิดเคส' || r.status === 'ดำเนินการแล้ว').length;

  destroyCharts();

  /* Chart 1: Type Doughnut */
  const typeCounts = countBy(allRecords, 'reportCategory');
  charts.type = new Chart(document.getElementById('chartType'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(typeCounts),
      datasets: [{ data: Object.values(typeCounts), backgroundColor: ['#ef4444', '#f59e0b', '#f97316', '#3b82f6'], borderWidth: 0, hoverOffset: 6 }]
    },
    options: { plugins: { legend: { labels: { color: '#8899cc', font: { family: 'IBM Plex Sans Thai' } } } }, cutout: '65%' }
  });

  /* Chart 2: Severity Bar */
  const sevLabels = ['1-เล็กน้อย', '2-ต่ำ', '3-ปานกลาง', '4-สูง', '5-วิกฤติ'];
  const sevCounts = [1, 2, 3, 4, 5].map(n => allRecords.filter(r => Number(r.severityLevel) === n).length);
  charts.sev = new Chart(document.getElementById('chartSeverity'), {
    type: 'bar',
    data: {
      labels: sevLabels,
      datasets: [{
        label: 'จำนวน',
        data: sevCounts,
        backgroundColor: [
          '#94a3b8', // 1-เทา
          '#3b82f6', // 2-ฟ้า
          '#f59e0b', // 3-เหลือง
          '#f97316', // 4-ส้ม
          '#ef4444'  // 5-แดง
        ],
        borderRadius: 6,
        borderSkipped: false
      }]
    },
    options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8899cc' }, grid: { display: false } }, y: { ticks: { color: '#8899cc', stepSize: 1 }, grid: { color: 'rgba(99,136,255,0.08)' } } } }
  });

  /* Chart 3: Trend Line */
  const months = [];
  const monthCounts = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
    months.push({ key, label });
    monthCounts[key] = 0;
  }
  allRecords.forEach(r => {
    const d = new Date(r.timestamp || r.occurrenceDate);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (monthCounts[key] !== undefined) monthCounts[key]++;
  });
  charts.trend = new Chart(document.getElementById('chartTrend'), {
    type: 'line',
    data: {
      labels: months.map(m => m.label),
      datasets: [{
        label: 'รายงาน',
        data: months.map(m => monthCounts[m.key]),
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59,130,246,0.1)',
        tension: 0.4,
        fill: true,
        pointBackgroundColor: '#60a5fa',
        pointRadius: 5,
      }]
    },
    options: { plugins: { legend: { labels: { color: '#8899cc' } } }, scales: { x: { ticks: { color: '#8899cc' }, grid: { color: 'rgba(99,136,255,0.06)' } }, y: { ticks: { color: '#8899cc', stepSize: 1 }, grid: { color: 'rgba(99,136,255,0.08)' } } } }
  });

  /* Chart 4: Human Factors */
  const hfAll = {};
  allRecords.forEach(r => {
    (r.humanFactors || '').split(',').map(s => s.trim()).filter(Boolean).forEach(hf => {
      hfAll[hf] = (hfAll[hf] || 0) + 1;
    });
  });
  const hfSorted = Object.entries(hfAll).sort((a, b) => b[1] - a[1]).slice(0, 5);
  charts.hf = new Chart(document.getElementById('chartHF'), {
    type: 'bar',
    data: {
      labels: hfSorted.map(([k]) => k.length > 20 ? k.substring(0, 18) + '…' : k),
      datasets: [{ label: 'ครั้ง', data: hfSorted.map(([, v]) => v), backgroundColor: '#c084fc', borderRadius: 6, borderSkipped: false }]
    },
    options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8899cc', stepSize: 1 }, grid: { color: 'rgba(99,136,255,0.08)' } }, y: { ticks: { color: '#8899cc', font: { size: 11 } }, grid: { display: false } } } }
  });

  /* Chart 5: ATA Chapter */
  const ataCounts = countBy(allRecords, 'ataChapter');
  const ataTop = Object.entries(ataCounts).sort((a, b) => b[1] - a[1]).slice(0, 7);
  charts.ata = new Chart(document.getElementById('chartATA'), {
    type: 'bar',
    data: {
      labels: ataTop.map(([k]) => k || 'N/A'),
      datasets: [{ label: 'ครั้ง', data: ataTop.map(([, v]) => v), backgroundColor: '#22d3ee', borderRadius: 6, borderSkipped: false }]
    },
    options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8899cc', stepSize: 1 }, grid: { color: 'rgba(99,136,255,0.08)' } }, y: { ticks: { color: '#8899cc', font: { size: 11 } }, grid: { display: false } } } }
  });
}


function countBy(arr, key) {
  return arr.reduce((acc, r) => {
    const val = r[key] || 'Unknown';
    acc[val] = (acc[val] || 0) + 1;
    return acc;
  }, {});
}

function destroyCharts() {
  Object.values(charts).forEach(c => c && c.destroy && c.destroy());
  charts = {};
}

// ============================================================
// SETTINGS
// ============================================================
function saveSettings() {
  const url = document.getElementById('scriptUrl').value.trim();
  localStorage.setItem('srs_script_url', url);
  CONFIG.SCRIPT_URL = url;

  const badge = document.getElementById('connectionStatus');
  if (url) {
    badge.textContent = 'เชื่อมต่อแล้ว';
    document.querySelector('.badge-dot').style.background = 'var(--green-400)';
  }

  showToast('บันทึกการตั้งค่า Google Sheets แล้ว', 'success');
}

function saveOrgSettings() {
  const name = document.getElementById('orgName').value.trim();
  const email = document.getElementById('safetyEmail').value.trim();
  const prefix = document.getElementById('orgPrefix').value.trim() || 'SRS';
  localStorage.setItem('srs_org_name', name);
  localStorage.setItem('srs_org_email', email);
  localStorage.setItem('srs_org_prefix', prefix);
  CONFIG.ORG_PREFIX = prefix;
  updateRefPreview();
  showToast('บันทึกข้อมูลองค์กรแล้ว', 'success');
}

async function testConnection() {
  const url = document.getElementById('scriptUrl').value.trim();
  const resultEl = document.getElementById('connectionResult');
  resultEl.className = 'connection-result';
  resultEl.textContent = '⏳ กำลังทดสอบ...';

  if (!url) {
    resultEl.classList.add('error');
    resultEl.textContent = '❌ กรุณากรอก Apps Script URL ก่อน';
    return;
  }

  try {
    // ใช้ script-tag (JSONP-like) เพื่อ ping จาก file:// ได้
    const result = await jsonpFetch(`${url}?action=ping`);
    if (result && result.status === 'ok') {
      resultEl.classList.add('success');
      resultEl.textContent = `✅ เชื่อมต่อสำเร็จ! Google Sheets พร้อมใช้งาน (${result.sheetName || 'Sheet'}) — พร้อมรับรายงาน`;
    } else throw new Error('Bad response');
  } catch {
    resultEl.classList.add('error');
    resultEl.textContent = '❌ ไม่สามารถเชื่อมต่อได้ — ตรวจสอบ URL หรือ Deploy Permissions อีกครั้ง';
  }
}

// ---- Helper: fetch via <script> tag (bypass CORS from file://) ----
function jsonpFetch(url) {
  return new Promise((resolve, reject) => {
    const cbName = '_srs_cb_' + Date.now();
    const script = document.createElement('script');
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Timeout'));
    }, 8000);

    window[cbName] = (data) => {
      cleanup();
      resolve(data);
    };

    function cleanup() {
      clearTimeout(timeout);
      delete window[cbName];
      script.remove();
    }

    // Apps Script doGet returns JSON — wrap it with our callback
    script.src = `${url}&callback=${cbName}`;
    script.onerror = () => { cleanup(); reject(new Error('Script load error')); };
    document.head.appendChild(script);
  });
}

// ---- Helper: fetch records from Google Sheets ----
function fetchFromSheet() {
  return new Promise((resolve, reject) => {
    const cbName = '_srs_data_' + Date.now();
    const script = document.createElement('script');
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Timeout'));
    }, 10000);

    window[cbName] = (data) => {
      cleanup();
      resolve(data && data.data ? data.data : []);
    };

    function cleanup() {
      clearTimeout(timeout);
      delete window[cbName];
      script.remove();
    }

    script.src = `${CONFIG.SCRIPT_URL}?action=getReports&callback=${cbName}`;
    script.onerror = () => { cleanup(); reject(new Error('Script load error')); };
    document.head.appendChild(script);
  });
}

// ============================================================
// POPULATE APPS SCRIPT CODE
// ============================================================
const GAS_CODE = `// ============================================================
// Google Apps Script — SRS Safety Reporting System v2
// อัปเดต: รองรับ text/plain POST และ JSONP callback
// ============================================================

const SHEET_ID   = '1kDSrdRg2auUc1cLw-HLV7_Ms8ryS567SX7hNANIdqXI';
const SHEET_NAME = 'Reports';

const HEADERS = [
  'Ref No.', 'Timestamp', 'Report Type', 'Report Category',
  'Severity Level', 'Occurrence Date', 'Occurrence Time',
  'Location', 'Aircraft Type', 'Aircraft Reg', 'Serial Number',
  'ATA Chapter', 'Event Title', 'Event Description', 'Action Taken',
  'Weather Condition', 'Light Condition', 'Human Factors',
  'Root Cause (5 Whys)', 'Is Confidential',
  'Reporter Name', 'Reporter Position', 'Reporter License',
  'Reporter Contact', 'Status', 'Safety Action'
];

// ---- รับ POST จาก Web App ----
function doPost(e) {
  try {
    // รองรับทั้ง application/json และ text/plain
    const raw  = e.postData.contents;
    const body = JSON.parse(raw);
    const ss   = SpreadsheetApp.openById(SHEET_ID);
    let sheet  = ss.getSheetByName(SHEET_NAME);

    // สร้าง Sheet ใหม่พร้อม Header ถ้ายังไม่มี
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
      const hr = sheet.getRange(1, 1, 1, HEADERS.length);
      hr.setBackground('#1a237e').setFontColor('#ffffff').setFontWeight('bold').setFontSize(10);
      sheet.setColumnWidth(13, 300);
      sheet.setColumnWidth(14, 250);
    }

    // --- เพิ่มรายงานใหม่ ---
    if (body.action === 'addReport') {
      const d = body.data;
      sheet.appendRow([
        d.refNo,            d.timestamp,         d.reportType,
        d.reportCategory,   d.severityLevel,     d.occurrenceDate,
        d.occurrenceTime,   d.location,          d.aircraftType,
        d.aircraftReg,      d.serialNumber,      d.ataChapter,
        d.eventTitle,       d.eventDescription,  d.actionTaken,
        d.weatherCondition, d.lightCondition,    d.humanFactors,
        d.rootCauseWhys,    d.isConfidential,    d.reporterName,
        d.reporterPosition, d.reporterLicense,   d.reporterContact,
        d.status,           d.safetyAction || ''
      ]);
      // ระบายสีตามความรุนแรง
      const sev    = parseInt(d.severityLevel) || 1;
      const colors = ['#f8f9fa','#e3f2fd','#fff8e1','#fff3e0','#ffebee'];
      const lastRow = sheet.getLastRow();
      sheet.getRange(lastRow, 1, 1, HEADERS.length).setBackground(colors[sev - 1] || '#f8f9fa');
    }

    // --- อัปเดตสถานะ ---
    if (body.action === 'updateReport') {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === body.refNo) {
          sheet.getRange(i + 1, 25).setValue(body.status);
          sheet.getRange(i + 1, 26).setValue(body.safetyAction);
          break;
        }
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok' }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ---- รับ GET พร้อม JSONP callback support ----
function doGet(e) {
  const action   = e.parameter.action;
  const callback = e.parameter.callback; // JSONP

  let result;

  if (action === 'ping') {
    const ss    = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    result = { status: 'ok', sheetName: sheet ? SHEET_NAME : 'Not created yet', rows: sheet ? sheet.getLastRow() - 1 : 0 };
  }
  else if (action === 'getReports') {
    const ss    = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      result = { data: [] };
    } else {
      const rows = sheet.getDataRange().getValues();
      const keys = rows[0];
      const data = rows.slice(1)
        .map(row => {
          const obj = {};
          keys.forEach((k, i) => { obj[toCamelCase(k)] = row[i]; });
          return obj;
        })
        .filter(r => r.refNo);
      result = { data };
    }
  }
  else {
    result = { status: 'ok', message: 'SRS API running' };
  }

  const json = JSON.stringify(result);

  // ถ้ามี callback = ส่ง JSONP (ใช้กับ script-tag จาก file://)
  if (callback) {
    return ContentService
      .createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  // ถ้าไม่มี callback = ส่ง JSON ปกติ
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

// Helper: แปลง "Ref No." → "refNo"
function toCamelCase(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/[^a-z0-9]/g, '')
    .replace(/^(.)/, s => s.toLowerCase());
}`;


// ============================================================
// DASHBOARD NAVIGATION (Demos only)
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  initNav();
  updateDashboardUI(); // Initial drawing

  // Trigger initial fetch
  fetchFromSheet();

  // Set today's date as default
  const dateInput = document.getElementById('occurrenceDate');
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  if (dateInput) dateInput.value = `${yyyy}-${mm}-${dd}`;

  // Set current time as default
  const timeInput = document.getElementById('occurrenceTime');
  if (timeInput) timeInput.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Connection badge status
  const badge = document.getElementById('connectionStatus');
  const badgeDot = document.querySelector('.badge-dot');
  if (badge && badgeDot) {
    badge.textContent = 'เชื่อมต่อแล้ว';
    badgeDot.style.background = 'var(--green-400)';
    badgeDot.style.boxShadow = '0 0 0 2px rgba(22,163,74,0.2)';
  }

  // Initialize step wizard view
  updateStepView();

  console.log('%c✈️ SRS Safety Reporting System Loaded', 'color:#60a5fa;font-size:16px;font-weight:bold');
  console.log('%cCompliant with FAA, EASA & ICAO Annex 19', 'color:#8899cc');
});

