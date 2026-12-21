/**
 * Generates a single, self-contained, error-free Google Apps Script (`Code.gs`)
 * bound to the user's Google Sheet. Google Apps Script automatically detects all
 * required scopes (Sheets, Triggers, UrlFetchApp) — no manual `appsscript.json` edit needed.
 */
export function buildGoogleAppsScriptManifestJson(): string {
  return JSON.stringify(
    {
      timeZone: 'Asia/Kolkata',
      dependencies: {},
      exceptionLogging: 'STACKDRIVER',
      runtimeVersion: 'V8',
      webapp: {
        executeAs: 'USER_DEPLOYING',
        access: 'ANYONE_ANONYMOUS',
      },
      oauthScopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/script.external_request',
        'https://www.googleapis.com/auth/script.scriptapp',
      ],
    },
    null,
    2
  );
}

export function buildGoogleAppsScriptTemplate(params: {
  bridgeSecret: string;
  serverBaseUrl: string;
  spreadsheetId?: string | null;
}): string {
  const safeSecret = params.bridgeSecret.replace(/['"\\\r\n]/g, '').trim();
  const safeServerUrl = params.serverBaseUrl.replace(/\/+$/, '').replace(/['"\\\r\n]/g, '').trim();
  const safeSheetId = (params.spreadsheetId || '').replace(/['"\\\r\n]/g, '').trim();

  return `// =========================================================================
// My AI TRADER — Single-File 24/7 Google Sheet Bridge (Code.gs)
// 1. Open your Google Sheet -> Extensions -> Apps Script
// 2. Replace everything in Code.gs with this code -> rename project -> Save
// 3. Deploy -> New deployment -> Web app (Execute as: Me, Access: Anyone)
// 4. Copy the Web App URL & paste in My AI TRADER -> Cloud Server
// 5. Select "setupAutoMarketTrigger" -> Run once (allows 1-min market ticks)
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
  throw new Error('Open this script from your Google Sheet (Extensions -> Apps Script).');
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
    if (String(secret).trim() !== BRIDGE_SECRET) {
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
          if (vals[r][1] instanceof Date) {
            vals[r][1] = Utilities.formatDate(vals[r][1], 'Asia/Kolkata', 'yyyy-MM-dd');
          }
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
  var hasLock = false;
  try {
    hasLock = lock.tryLock(15000);
    if (!hasLock) {
      return jsonOut_({ ok: false, error: 'Sheet busy, please retry.' });
    }
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (String(payload.secret || '').trim() !== BRIDGE_SECRET) {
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

    if (action === 'deleteDateData') {
      var dateKey = String(payload.dateKey || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey) {
        var parsedDk = new Date(dateKey);
        if (!isNaN(parsedDk.getTime())) {
          dateKey = Utilities.formatDate(parsedDk, 'Asia/Kolkata', 'yyyy-MM-dd');
        }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return jsonOut_({ ok: false, error: 'Invalid dateKey format (expected YYYY-MM-DD)' });
      }
      var targetTabs = [dateKey + '_Log_5m', dateKey + '_Chain_15m'];
      var deletedTabs = [];
      for (var tIdx = 0; tIdx < targetTabs.length; tIdx++) {
        var tName = targetTabs[tIdx];
        if (tName === TRADE_JOURNAL_TAB || tName === APP_STATE_TAB) continue;
        var sh = ss.getSheetByName(tName);
        if (sh) {
          // Ensure spreadsheet always keeps at least 1 sheet tab
          if (ss.getSheets().length <= 1) {
            ensureTabWithHeaders_(ss, TRADE_JOURNAL_TAB, JOURNAL_HEADERS, '#1E293B');
          }
          ss.deleteSheet(sh);
          deletedTabs.push(tName);
        }
      }
      return jsonOut_({ ok: true, deletedTabs: deletedTabs });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }
}

function setupAutoMarketTrigger() {
  var ss = getTargetSpreadsheet_();
  Logger.log('Connected Sheet: ' + ss.getName());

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

  Logger.log('READY: 1-minute autoTickMarketServer trigger created (Mon-Fri 08:00-16:00 IST).');
}

function autoTickMarketServer() {
  if (!SERVER_URL || SERVER_URL.indexOf('https://') !== 0) return;
  try {
    var now = new Date();
    var dayName = Utilities.formatDate(now, 'Asia/Kolkata', 'EEE');
    if (dayName === 'Sat' || dayName === 'Sun') return;

    var istStr = Utilities.formatDate(now, 'Asia/Kolkata', 'HH:mm');
    var parts = istStr.split(':');
    var mins = Number(parts[0]) * 60 + Number(parts[1]);
    if (mins < 480 || mins > 960) return;

    UrlFetchApp.fetch(SERVER_URL + '/api/cron/tick', {
      method: 'post',
      contentType: 'application/json',
      payload: '{}',
      muteHttpExceptions: true
    });
  } catch (err) {
    Logger.log('autoTickMarketServer warning: ' + String(err));
  }
}
`;
}
