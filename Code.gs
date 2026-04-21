// ============================================================
// Code.gs — Google Apps Script
// SRS Safety Reporting System
// วิธีใช้: คัดลอกไฟล์นี้ทั้งหมด วางใน Google Apps Script Editor
//         แล้ว Deploy → New deployment → Web App
//         Execute as: Me | Who has access: Anyone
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

// ============================================================
// doPost — รับข้อมูลจาก Web App (ส่งรายงาน / อัปเดตสถานะ)
// รองรับทั้ง Content-Type: application/json และ text/plain
// ============================================================
function doPost(e) {
  try {
    const raw  = e.postData.contents;
    const body = JSON.parse(raw);

    const ss    = SpreadsheetApp.openById(SHEET_ID);
    let   sheet = ss.getSheetByName(SHEET_NAME);

    // สร้าง Sheet "Reports" ใหม่ถ้ายังไม่มี
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);

      const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
      headerRange
        .setBackground('#1a237e')
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setFontSize(10);

      sheet.setColumnWidth(13, 320);  // Event Title
      sheet.setColumnWidth(14, 400);  // Event Description
      sheet.setColumnWidth(19, 300);  // 5 Whys
    }

    // ---- เพิ่มรายงานใหม่ ----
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

      // ระบายสีแถวตามระดับความรุนแรง
      const sevColors = {
        1: '#f8f9fa',  // เล็กน้อย — เทา
        2: '#e3f2fd',  // ต่ำ     — ฟ้าอ่อน
        3: '#fff8e1',  // ปานกลาง— เหลืองอ่อน
        4: '#fff3e0',  // สูง    — ส้มอ่อน
        5: '#ffebee',  // วิกฤติ  — แดงอ่อน
      };
      const sev     = parseInt(d.severityLevel) || 1;
      const lastRow = sheet.getLastRow();
      sheet.getRange(lastRow, 1, 1, HEADERS.length)
           .setBackground(sevColors[sev] || '#f8f9fa');
    }

    // ---- อัปเดตสถานะและ Safety Action ----
    if (body.action === 'updateReport') {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(body.refNo)) {
          sheet.getRange(i + 1, 25).setValue(body.status);
          sheet.getRange(i + 1, 26).setValue(body.safetyAction || '');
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

// ============================================================
// doGet — ส่งข้อมูลกลับ + รองรับ JSONP callback
// (จำเป็นสำหรับการโหลดประวัติจาก file:// โดยไม่ติด CORS)
//
// Parameters:
//   ?action=ping                    → ทดสอบการเชื่อมต่อ
//   ?action=getReports              → ดึงรายการรายงานทั้งหมด
//   ?action=ping&callback=fnName    → JSONP mode
// ============================================================
function doGet(e) {
  const action   = e.parameter.action   || '';
  const callback = e.parameter.callback || '';   // JSONP callback name

  let result;

  // ---- ทดสอบการเชื่อมต่อ ----
  if (action === 'ping') {
    const ss    = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    result = {
      status:    'ok',
      sheetName: sheet ? SHEET_NAME : 'ยังไม่มี Sheet (จะถูกสร้างอัตโนมัติเมื่อส่งรายงานแรก)',
      rows:      sheet ? Math.max(sheet.getLastRow() - 1, 0) : 0,
    };
  }

  // ---- ดึงรายการรายงานทั้งหมด ----
  else if (action === 'getReports') {
    const ss    = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);

    if (!sheet || sheet.getLastRow() <= 1) {
      result = { data: [] };
    } else {
      const rows = sheet.getDataRange().getValues();
      const keys = rows[0];
      const data = rows
        .slice(1)
        .map(row => {
          const obj = {};
          keys.forEach((k, i) => { obj[toCamelCase(k)] = row[i]; });
          return obj;
        })
        .filter(r => r.refNo);   // กรองแถวว่าง
      result = { data };
    }
  }

  // ---- Default ----
  else {
    result = { status: 'ok', message: 'SRS API is running ✅' };
  }

  const json = JSON.stringify(result);

  // ถ้ามี callback → ส่งแบบ JSONP (ใช้กับ <script> tag จาก file://)
  if (callback) {
    return ContentService
      .createTextOutput(`${callback}(${json})`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  // ถ้าไม่มี callback → ส่ง JSON ปกติ
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// Helper: แปลง Header ชื่อ column → camelCase key
// เช่น "Ref No." → "refNo", "Event Title" → "eventTitle"
// ============================================================
function toCamelCase(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/[^a-z0-9]/g, '')
    .replace(/^(.)/, s => s.toLowerCase());
}
