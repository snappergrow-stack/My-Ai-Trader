/**
 * Generates a ready-to-paste Google Apps Script (`Code.gs`) bound to the user's Google Sheet.
 * Enables:
 *  1) Zero-expiry 24/7 Google Sheets writes & boot-time hydration (never limited by 60m OAuth tokens)
 *  2) Optional Google Cloud time-driven keep-alive trigger so the published server runs autonomously
 *     even when the user's phone is completely off.
 */
export function buildGoogleAppsScriptTemplate(params: {
  bridgeSecret: string;
  serverBaseUrl: string;
  spreadsheetId?: string | null;
}): string {
  const safeSecret = params.bridgeSecret.replace(/['"\\]/g, '');
  const safeServerUrl = params.serverBaseUrl.replace(/\/+$/, '').replace(/['"\\]/g, '');
  const safeSheetId = (params.spreadsheetId || '').replace(/['"\\]/g, '');

  return `// =========================================================================
// My AI TRADER — 24/7 Autonomous Google Sheet Bridge & Auto-Tick Trigger
// 1. Open your Google Sheet -> Extensions -> Apps Script -> paste this code
// 2. Click Save -> Deploy -> New deployment -> Web app
//    - Execute as: Me
//    - Who has access: Anyone
// 3. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
//    and paste it inside My AI TRADER -> Cloud Server -> Connect 24/7 Bridge.
// 4. (Optional for 24/7 phone-off auto-capture): Select "setupAutoMarketTrigger"
//    above and click Run once to arm a 1-minute / 5-minute Google Cloud trigger.
// =========================================================================

var BRIDGE_SECRET = '${safeSecret}';
var SERVER_URL = '${safeServerUrl}';
var TARGET_SPREADSHEET_ID = '${safeSheetId}';

var TRADE_JOURNAL_TAB = 'Trade_Journal';
var APP_STATE_TAB = '_AppState';

var LOG_HEADERS = [
  'Snapshot_ID', 'Date_IST', 'Time_IST', 'Captured_At_Ms', 'Trigger_Type',
  'Index', 'Expiry', 'Spot_Price', 'Scenario_No', 'Scenario_Bias',
  'Support_Strike', 'Support_State', 'Support_Pct', 'Support_Target',
  'Resistance_Strike', 'Resistance_State', 'Resistance_Pct', 'Resistance_Target',
  'EOS_Price', 'EOR_Price', 'PCR', 'Recommended_Side', 'Rule_Signal',
  'Source', 'Has_Chain_Data'
];

var CHAIN_HEADERS = [
  'Batch_ID', 'Date_IST', 'Time_IST', 'Captured_At_Ms', 'Trigger_Type',
  'Index', 'Expiry', 'Spot_Price', 'Scenario_No', 'EOS_Price', 'EOR_Price',
  'Strike', 'CE_OI', 'CE_Chg_OI', 'CE_Vol', 'CE_LTP', 'CE_Chg_LTP', 'CE_IV',
  'PE_OI', 'PE_Chg_OI', 'PE_Vol', 'PE_LTP', 'PE_Chg_LTP', 'PE_IV'
];

var JOURNAL_HEADERS = [
  'Trade_ID', 'Created_IST', 'Created_At_Ms', 'Updated_At_Ms', 'Index',
  'Scenario_No', 'Side', 'Strike_Price', 'Entry_Zone', 'Entry_Spot',
  'Option_LTP', 'Target_Spot', 'Stop_Loss_Spot', 'Status', 'Notes'
];

function getTargetSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  if (TARGET_SPREADSHEET_ID) return SpreadsheetApp.openById(TARGET_SPREADSHEET_ID);
  throw new Error('Open this Apps Script inside your Google Sheet or set TARGET_SPREADSHEET_ID.');
}

function ensureTabWithHeaders_(ss, title, headers, bgHex) {
  var sheet = ss.getSheetByName(title);
  if (!sheet) {
    sheet = ss.insertSheet(title);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground(bgHex || '#0F172A')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
  } else if (sheet.getLastRow() === 0) {
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sheet;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var secret = (e && e.parameter && e.parameter.secret) || '';
    if (secret !== BRIDGE_SECRET) {
      return jsonOut_({ ok: false, error: 'Unauthorized bridge secret' });
    }
    var action = (e && e.parameter && e.parameter.action) || 'hydrate';
    var ss = getTargetSpreadsheet_();

    if (action === 'ping') {
      return jsonOut_({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetName: ss.getName()
      });
    }

    var allSheets = ss.getSheets();
    var logSheets = [];
    var chainSheets = [];
    var journalRows = [];
    var appState = {};

    for (var i = 0; i < allSheets.length; i++) {
      var name = allSheets[i].getName();
      if (name.indexOf('_Log_5m') !== -1) logSheets.push(name);
      else if (name.indexOf('_Chain_15m') !== -1) chainSheets.push(name);
    }
    logSheets.sort();
    chainSheets.sort();
    logSheets = logSheets.slice(-3);
    chainSheets = chainSheets.slice(-3);

    var logRows = [];
    for (var l = 0; l < logSheets.length; l++) {
      var ls = ss.getSheetByName(logSheets[l]);
      if (ls && ls.getLastRow() > 1) {
        var vals = ls.getRange(2, 1, ls.getLastRow() - 1, 25).getValues();
        for (var r = 0; r < vals.length; r++) {
          logRows.push({ tab: logSheets[l], row: vals[r] });
        }
      }
    }

    var chainRows = [];
    for (var c = 0; c < chainSheets.length; c++) {
      var cs = ss.getSheetByName(chainSheets[c]);
      if (cs && cs.getLastRow() > 1) {
        var cVals = cs.getRange(2, 1, cs.getLastRow() - 1, 24).getValues();
        for (var cr = 0; cr < cVals.length; cr++) {
          chainRows.push(cVals[cr]);
        }
      }
    }

    var js = ss.getSheetByName(TRADE_JOURNAL_TAB);
    if (js && js.getLastRow() > 1) {
      journalRows = js.getRange(2, 1, js.getLastRow() - 1, 15).getValues();
    }

    var stateSheet = ss.getSheetByName(APP_STATE_TAB);
    if (stateSheet && stateSheet.getLastRow() > 1) {
      var sVals = stateSheet.getRange(2, 1, stateSheet.getLastRow() - 1, 2).getValues();
      for (var s = 0; s < sVals.length; s++) {
        var k = String(sVals[s][0] || '');
        if (k) appState[k] = String(sVals[s][1] || '');
      }
    }

    return jsonOut_({
      ok: true,
      spreadsheetId: ss.getId(),
      spreadsheetUrl: ss.getUrl(),
      spreadsheetName: ss.getName(),
      tabs: allSheets.map(function (sh) { return sh.getName(); }),
      logRows: logRows,
      chainRows: chainRows,
      journalRows: journalRows,
      appState: appState
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.secret !== BRIDGE_SECRET) {
      return jsonOut_({ ok: false, error: 'Unauthorized bridge secret' });
    }
    var ss = getTargetSpreadsheet_();
    var action = payload.action;

    if (action === 'appendCapture') {
      if (payload.logTab && payload.logRow && payload.logRow.length) {
        var lSheet = ensureTabWithHeaders_(ss, payload.logTab, LOG_HEADERS, '#0F172A');
        lSheet.appendRow(payload.logRow);
      }
      if (payload.chainTab && payload.chainRows && payload.chainRows.length) {
        var cSheet = ensureTabWithHeaders_(ss, payload.chainTab, CHAIN_HEADERS, '#054E3A');
        var startRow = cSheet.getLastRow() + 1;
        cSheet.getRange(startRow, 1, payload.chainRows.length, CHAIN_HEADERS.length).setValues(payload.chainRows);
      }
      return jsonOut_({ ok: true, spreadsheetUrl: ss.getUrl() });
    }

    if (action === 'saveTradePlan') {
      var jSheet = ensureTabWithHeaders_(ss, TRADE_JOURNAL_TAB, JOURNAL_HEADERS, '#1E293B');
      jSheet.appendRow(payload.row);
      return jsonOut_({ ok: true });
    }

    if (action === 'rewriteTradeJournal') {
      var rSheet = ensureTabWithHeaders_(ss, TRADE_JOURNAL_TAB, JOURNAL_HEADERS, '#1E293B');
      if (rSheet.getLastRow() > 1) {
        rSheet.getRange(2, 1, rSheet.getLastRow() - 1, JOURNAL_HEADERS.length).clearContent();
      }
      if (payload.rows && payload.rows.length) {
        rSheet.getRange(2, 1, payload.rows.length, JOURNAL_HEADERS.length).setValues(payload.rows);
      }
      return jsonOut_({ ok: true });
    }

    if (action === 'saveAppState') {
      var stSheet = ensureTabWithHeaders_(ss, APP_STATE_TAB, ['Key', 'Value'], '#1E293B');
      if (!stSheet.isSheetHidden()) {
        try { stSheet.hideSheet(); } catch (ignore) {}
      }
      var entries = payload.entries || [];
      var existing = stSheet.getLastRow() > 1
        ? stSheet.getRange(2, 1, stSheet.getLastRow() - 1, 2).getValues()
        : [];
      var map = {};
      for (var i = 0; i < existing.length; i++) {
        if (existing[i][0]) map[String(existing[i][0])] = String(existing[i][1] || '');
      }
      for (var j = 0; j < entries.length; j++) {
        map[String(entries[j][0])] = String(entries[j][1] || '');
      }
      var out = [];
      for (var key in map) {
        if (Object.prototype.hasOwnProperty.call(map, key)) {
          out.push([key, map[key]]);
        }
      }
      if (stSheet.getLastRow() > 1) {
        stSheet.getRange(2, 1, stSheet.getLastRow() - 1, 2).clearContent();
      }
      if (out.length) {
        stSheet.getRange(2, 1, out.length, 2).setValues(out);
      }
      return jsonOut_({ ok: true });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Run ONCE from Apps Script editor to keep your Published App Server awake & auto-capturing during 08:45-15:50 IST!
function setupAutoMarketTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'autoTickMarketServer') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('autoTickMarketServer')
    .timeBased()
    .everyMinutes(1)
    .create();
}

function autoTickMarketServer() {
  if (!SERVER_URL || SERVER_URL.indexOf('https://') !== 0) return;
  var now = new Date();
  var istStr = Utilities.formatDate(now, 'Asia/Kolkata', 'HH:mm');
  var parts = istStr.split(':');
  var mins = Number(parts[0]) * 60 + Number(parts[1]);
  // Run during 08:45 - 15:50 IST (Mon-Fri)
  var day = Utilities.formatDate(now, 'Asia/Kolkata', 'u');
  if (day === '6' || day === '7') return;
  if (mins < 525 || mins > 950) return;

  UrlFetchApp.fetch(SERVER_URL + '/api/cron/tick', {
    method: 'post',
    muteHttpExceptions: true
  });
}
`;
}
