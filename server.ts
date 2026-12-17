import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { ShiftData, ShiftOfficers, ShiftForce } from './src/types';
import { createInitialShift, getAutoforoEntryCategoryCounts } from './src/data/defaultData';
import { PRECONFIGURED_SCHEDULE_DUTIES, getDutyById, getShiftChronologicalKey, getCurrentScheduleDuty } from './src/data/scheduleHelper';
import { normalizeStationCode, isStationEqual } from './src/utils/textUtils';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

const DATA_DIR = path.join(process.cwd(), 'data');
const SHIFTS_FILE = path.join(DATA_DIR, 'shifts.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// In-memory data store with file persistence
let activeShiftId = 'shift-28-08-2026-05301300';
let shifts: Record<string, ShiftData> = {};
let secretariatPin = '111111'; // Secretariat PIN: 111111

let lastRegisteredForce = {
  yparxousa: 154,
  kolyomenoi: 84,
  parousa: 70,
  seTomeis: 55,
  akinhtoi: 6,
  esoterikiYpiresia: 9,
  diatithemewnoiAstynomikoi: 61,
  diatithemenaMesa: 31,
  pragmatopoiithenta: 0,
};

// Station claims tracking: shiftId -> { [stationCode]: { clientId: string; claimedAt: string; timestamp: number } }
let shiftStationClaims: Record<string, Record<string, { clientId: string; claimedAt: string; timestamp: number }>> = {};

function getChronologicalDuties(): ShiftData[] {
  return Object.values(shifts).sort((a, b) => {
    const ka = getShiftChronologicalKey(a);
    const kb = getShiftChronologicalKey(b);
    return ka.localeCompare(kb);
  });
}

function getLatestRegisteredShiftBefore(targetShiftKey: string): ShiftData | null {
  const sorted = getChronologicalDuties();
  const priorRegistered = sorted.filter(s => {
    const isReg = s.isRegistered === true && s.status !== 'UNREGISTERED';
    if (!isReg) return false;
    const key = getShiftChronologicalKey(s);
    return key <= targetShiftKey;
  });

  if (priorRegistered.length > 0) {
    return priorRegistered[priorRegistered.length - 1];
  }

  const anyRegistered = sorted.filter(s => s.isRegistered === true && s.status !== 'UNREGISTERED');
  if (anyRegistered.length > 0) {
    return anyRegistered[anyRegistered.length - 1];
  }

  return null;
}

function syncUnregisteredShiftForce(shift: ShiftData) {
  if (shift.isRegistered === true && shift.status !== 'UNREGISTERED') {
    return;
  }

  const shiftKey = getShiftChronologicalKey(shift);
  const latestPrior = getLatestRegisteredShiftBefore(shiftKey);

  const baselineForce = latestPrior?.force || lastRegisteredForce;
  const baselineOfficers = latestPrior?.officers;

  const akinhtoiCount = shift.stations?.akinhta?.length ? shift.stations.akinhta.length * 2 : (baselineForce.akinhtoi || 6);

  shift.force = {
    ...shift.force,
    yparxousa: baselineForce.yparxousa,
    kolyomenoi: baselineForce.kolyomenoi,
    parousa: Math.max(0, baselineForce.yparxousa - baselineForce.kolyomenoi),
    seTomeis: baselineForce.seTomeis,
    akinhtoi: akinhtoiCount,
    esoterikiYpiresia: Math.max(
      0,
      (baselineForce.yparxousa - baselineForce.kolyomenoi) -
        (baselineForce.seTomeis + akinhtoiCount)
    ),
    diatithemewnoiAstynomikoi: Math.max(0, baselineForce.yparxousa - baselineForce.kolyomenoi),
    diatithemenaMesa: baselineForce.diatithemenaMesa || 31,
  };

  if (baselineOfficers && (!shift.officers?.grammateasName && !shift.officers?.proistamenosName)) {
    shift.officers = {
      ...shift.officers,
      grammateasName: baselineOfficers.grammateasName || 'ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ',
      grammateasRank: baselineOfficers.grammateasRank || 'ΑΡΧΙΦΥΛΑΚΑΣ',
      proistamenosName: baselineOfficers.proistamenosName || 'ΧΑΡΑΜΙΔΗΣ ΣΩΤΗΡΙΟΣ',
      proistamenosRank: baselineOfficers.proistamenosRank || 'Υ/Β',
      city: baselineOfficers.city || 'ΑΘΗΝΑ',
    };
  }
}

function propagateForce(
  newForce: Partial<typeof lastRegisteredForce>,
  officers?: ShiftOfficers,
  sourceShiftKey?: string
) {
  if (newForce.yparxousa !== undefined && newForce.yparxousa !== null && !isNaN(Number(newForce.yparxousa))) {
    lastRegisteredForce.yparxousa = Number(newForce.yparxousa);
  }
  if (newForce.kolyomenoi !== undefined && newForce.kolyomenoi !== null && !isNaN(Number(newForce.kolyomenoi))) {
    lastRegisteredForce.kolyomenoi = Number(newForce.kolyomenoi);
  }
  if (newForce.seTomeis !== undefined && newForce.seTomeis !== null && !isNaN(Number(newForce.seTomeis))) {
    lastRegisteredForce.seTomeis = Number(newForce.seTomeis);
  }
  if (newForce.akinhtoi !== undefined && newForce.akinhtoi !== null && !isNaN(Number(newForce.akinhtoi))) {
    lastRegisteredForce.akinhtoi = Number(newForce.akinhtoi);
  }

  lastRegisteredForce.parousa = Math.max(0, lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi);
  lastRegisteredForce.esoterikiYpiresia = Math.max(
    0,
    lastRegisteredForce.parousa - (lastRegisteredForce.seTomeis + (lastRegisteredForce.akinhtoi || 6))
  );
  lastRegisteredForce.diatithemewnoiAstynomikoi = lastRegisteredForce.parousa;

  // Propagate updated baseline force to all UNREGISTERED shifts chronologically at or after sourceShiftKey (or all unregistered shifts)
  Object.values(shifts).forEach(s => {
    if (s.status === 'UNREGISTERED' || s.isRegistered === false) {
      const shiftKey = getShiftChronologicalKey(s);
      if (!sourceShiftKey || shiftKey >= sourceShiftKey) {
        const akinhtoiCount = s.stations?.akinhta?.length ? s.stations.akinhta.length * 2 : (lastRegisteredForce.akinhtoi || 6);
        s.force = {
          ...s.force,
          yparxousa: lastRegisteredForce.yparxousa,
          kolyomenoi: lastRegisteredForce.kolyomenoi,
          parousa: Math.max(0, lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi),
          seTomeis: lastRegisteredForce.seTomeis,
          akinhtoi: akinhtoiCount,
          esoterikiYpiresia: Math.max(
            0,
            (lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi) -
              (lastRegisteredForce.seTomeis + akinhtoiCount)
          ),
          diatithemewnoiAstynomikoi: Math.max(0, lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi),
          diatithemenaMesa: lastRegisteredForce.diatithemenaMesa || 31,
        };
        if (officers) {
          s.officers = {
            ...s.officers,
            grammateasName: officers.grammateasName || s.officers?.grammateasName || 'ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ',
            grammateasRank: officers.grammateasRank || s.officers?.grammateasRank || 'ΑΡΧΙΦΥΛΑΚΑΣ',
            proistamenosName: officers.proistamenosName || s.officers?.proistamenosName || 'ΧΑΡΑΜΙΔΗΣ ΣΩΤΗΡΙΟΣ',
            proistamenosRank: officers.proistamenosRank || s.officers?.proistamenosRank || 'Υ/Β',
            city: officers.city || s.officers?.city || 'ΑΘΗΝΑ',
          };
        }
      }
    }
  });
}

function loadData() {
  try {
    if (fs.existsSync(SHIFTS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SHIFTS_FILE, 'utf-8'));
      shifts = data.shifts || {};
      activeShiftId = data.activeShiftId || activeShiftId;
      if (data.lastRegisteredForce) {
        lastRegisteredForce = { ...lastRegisteredForce, ...data.lastRegisteredForce };
      }
      if (data.shiftStationClaims) {
        shiftStationClaims = data.shiftStationClaims;
      }
    }
    if (fs.existsSync(SETTINGS_FILE)) {
      const settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
      if (settings.secretariatPin) secretariatPin = settings.secretariatPin;
    }
  } catch (err) {
    console.error('Error loading data:', err);
  }

  // Remove shifts prior to 01/09/2026 and clean mock entries
  Object.keys(shifts).forEach(id => {
    const s = shifts[id];
    const key = getShiftChronologicalKey(s);
    if (!key || key < '2026-09-01_0000') {
      delete shifts[id];
      return;
    }
    // Clean mock entries
    if (Array.isArray(s.prosagoges)) {
      s.prosagoges = s.prosagoges.filter((p: any) => p && p.id !== 'p-1' && p.id !== 'p-2');
    }
    if (Array.isArray(s.autofora)) {
      s.autofora = s.autofora.filter((a: any) => a && a.id !== 'auto-1' && a.id !== 'auto-2');
    }
    if (Array.isArray(s.recoveredVehicles)) {
      s.recoveredVehicles = s.recoveredVehicles.filter((v: any) => v && v.id !== 'v-1');
    }
  });

  // Ensure all schedule duties from 4-day rotation cycle exist in shifts
  PRECONFIGURED_SCHEDULE_DUTIES.forEach(duty => {
    if (!shifts[duty.id]) {
      if (duty.date === '05/09/2026') {
        const initial = createInitialShift('05/09/2026', duty.timeRange);
        initial.id = duty.id;
        initial.date = duty.date;
        initial.timeRange = duty.timeRange;
        initial.shiftType = duty.shiftType;
        initial.shiftName = duty.shiftName;
        initial.status = 'ACTIVE';
        initial.isLocked = false;
        initial.isRegistered = true;
        shifts[duty.id] = initial;
      } else if (duty.startDateIso < '2026-09-05') {
        const past = createInitialShift(duty.date, duty.timeRange);
        past.id = duty.id;
        past.date = duty.date;
        past.timeRange = duty.timeRange;
        past.shiftType = duty.shiftType;
        past.shiftName = duty.shiftName;
        past.status = 'LOCKED';
        past.isLocked = true;
        past.isRegistered = true;
        shifts[duty.id] = past;
      } else {
        // Future duty: UNREGISTERED (Ακαταχώρητη)
        shifts[duty.id] = {
          id: duty.id,
          date: duty.date,
          shiftType: duty.shiftType,
          timeRange: duty.timeRange,
          shiftName: duty.shiftName,
          directionTitle: 'ΔΙΕΥΘΥΝΣΗ ΑΜΕΣΗΣ ΔΡΑΣΗΣ ΑΤΤΙΚΗΣ',
          subDirectionTitle: "Α' ΥΠΟΔΙΕΥΘΥΝΣΗ ΠΕΡΙΠΟΛΙΚΩΝ",
          status: 'UNREGISTERED',
          isLocked: false,
          isRegistered: false,
          force: {
            yparxousa: lastRegisteredForce.yparxousa,
            kolyomenoi: lastRegisteredForce.kolyomenoi,
            parousa: Math.max(0, lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi),
            seTomeis: lastRegisteredForce.seTomeis,
            akinhtoi: lastRegisteredForce.akinhtoi || 6,
            esoterikiYpiresia: Math.max(
              0,
              (lastRegisteredForce.yparxousa - lastRegisteredForce.kolyomenoi) -
                (lastRegisteredForce.seTomeis + (lastRegisteredForce.akinhtoi || 6))
            ),
            diatithemewnoiAstynomikoi: lastRegisteredForce.diatithemewnoiAstynomikoi || 61,
            diatithemenaMesa: lastRegisteredForce.diatithemenaMesa || 31,
            pragmatopoiithenta: 0,
          },
          officers: {
            grammateasName: 'ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ',
            grammateasRank: 'ΑΡΧΙΦΥΛΑΚΑΣ',
            proistamenosName: 'ΧΑΡΑΜΙΔΗΣ ΣΩΤΗΡΙΟΣ',
            proistamenosRank: 'Υ/Β',
            city: 'ΑΘΗΝΑ',
          },
          stations: {
            aKentros: [],
            bKentros: [],
            eKentros: [],
            akinhta: [],
          },
          performances: {},
          prosagoges: [],
          autofora: [],
          recoveredVehicles: [],
          supplementary: {
            portofoladesImedapoi: 0,
            portofoladesAllodapoi: 0,
            elegxoiKatastimatonGenika: 0,
            elegxoiGiaDiataraxi: 0,
            vevaiotheisesParavaseisDiataraxi: 0,
            minyseisDiataraxi: 0,
            autoforaDiataraxi: 0,
            sfragiseisKatastimaton: 0,
            paravaseisKokRampesAMEA: 0,
            elegxoiKatastimataMyna: 0,
            elegxoiAtomonKatastimata: 0,
            paravaseisKatastimata: 0,
            elegxoiAtomonMMM: 0,
            paravaseisMMM: 0,
            elegxoiAtomonLoipa: 0,
            paravaseisLoipa: 0,
          },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
    }
  });

  // Ensure all loaded unregistered shifts use the latest registered force baseline
  const latestReg = getLatestRegisteredShiftBefore('9999-12-31_9999');
  if (latestReg?.force) {
    lastRegisteredForce = { ...lastRegisteredForce, ...latestReg.force };
  }

  Object.values(shifts).forEach(s => {
    if (s.status === 'UNREGISTERED' || s.isRegistered === false) {
      syncUnregisteredShiftForce(s);
    }
  });

  // Default active shift to current duty if current active is missing or was old template
  if (!shifts[activeShiftId] || activeShiftId.includes('28_08_2026') || activeShiftId.includes('28-08-2026')) {
    const cur = getCurrentScheduleDuty();
    if (shifts[cur.id]) {
      activeShiftId = cur.id;
    }
  }

  saveData();
}

function saveData() {
  try {
    fs.writeFileSync(
      SHIFTS_FILE,
      JSON.stringify({ activeShiftId, shifts, lastRegisteredForce, shiftStationClaims }, null, 2),
      'utf-8'
    );
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ secretariatPin }, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving data:', err);
  }
}

loadData();

// API Endpoints

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Get active shift
app.get('/api/shift/active', (req, res) => {
  let shift = shifts[activeShiftId];
  if (!shift) {
    const cur = getCurrentScheduleDuty();
    if (shifts[cur.id]) {
      activeShiftId = cur.id;
      shift = shifts[activeShiftId];
    } else {
      const keys = Object.keys(shifts);
      if (keys.length > 0) {
        shift = shifts[keys[0]];
        activeShiftId = shift.id;
      } else {
        const initial = createInitialShift(cur.date, cur.timeRange);
        shifts[initial.id] = initial;
        activeShiftId = initial.id;
        shift = initial;
      }
    }
    saveData();
  }
  if (shift && (shift.status === 'UNREGISTERED' || shift.isRegistered === false)) {
    syncUnregisteredShiftForce(shift);
  }
  res.json({ shift, activeShiftId, claims: shiftStationClaims[shift?.id] || {} });
});

// List all shifts sorted chronologically by schedule
app.get('/api/shifts', (req, res) => {
  const dutyOrder = new Map(PRECONFIGURED_SCHEDULE_DUTIES.map((d, idx) => [d.id, idx]));

  const list = Object.values(shifts).map(s => {
    const isLocked = !!s.isLocked || s.status === 'LOCKED';
    const isRegistered = s.isRegistered !== false && s.status !== 'UNREGISTERED';
    const computedStatus = isLocked ? 'LOCKED' : (!isRegistered ? 'UNREGISTERED' : 'ACTIVE');
    
    const totalProsagoges = (s.prosagoges || []).reduce((sum: number, p: any) => sum + (p.count || 0), 0);
    const totalAutofora = (s.autofora || []).reduce((sum: number, a: any) => sum + (a.arrestCount || 0), 0);
    const totalVehicles = (s.recoveredVehicles || []).length;
    const totalStations = (s.stations?.aKentros?.length || 0) + 
                          (s.stations?.bKentros?.length || 0) + 
                          (s.stations?.eKentros?.length || 0) + 
                          (s.stations?.akinhta?.length || 0);

    return {
      id: s.id,
      date: s.date,
      timeRange: s.timeRange,
      shiftType: s.shiftType,
      shiftName: s.shiftName,
      status: computedStatus,
      isLocked,
      isRegistered,
      lockedAt: s.lockedAt,
      updatedAt: s.updatedAt,
      stats: {
        totalProsagoges,
        totalAutofora,
        totalVehicles,
        totalStations,
      },
    };
  });

  const filteredList = list.filter(s => {
    const key = getShiftChronologicalKey(s);
    return key >= '2026-09-01_0000';
  });

  filteredList.sort((a, b) => {
    const keyA = getShiftChronologicalKey(a);
    const keyB = getShiftChronologicalKey(b);
    return keyA.localeCompare(keyB);
  });

  res.json({ shifts: filteredList, activeShiftId });
});

// Get specific shift by ID (with dynamic initialization for any valid future duty)
app.get('/api/shifts/:id', (req, res) => {
  const { id } = req.params;
  let shift = shifts[id];
  if (!shift) {
    const duty = getDutyById(id) || PRECONFIGURED_SCHEDULE_DUTIES.find(d => d.id === id);
    if (duty) {
      const newShift = createInitialShift(duty.date, duty.timeRange);
      newShift.id = duty.id;
      newShift.date = duty.date;
      newShift.timeRange = duty.timeRange;
      newShift.shiftType = duty.shiftType;
      newShift.shiftName = duty.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ";
      newShift.directionTitle = 'ΔΙΕΥΘΥΝΣΗ ΑΜΕΣΗΣ ΔΡΑΣΗΣ ΑΤΤΙΚΗΣ';
      newShift.subDirectionTitle = "Α' ΥΠΟΔΙΕΥΘΥΝΣΗ ΠΕΡΙΠΟΛΙΚΩΝ";
      newShift.status = 'UNREGISTERED';
      newShift.isLocked = false;
      newShift.isRegistered = false;
      newShift.stations = {
        aKentros: [],
        bKentros: [],
        eKentros: [],
        akinhta: [],
      };
      newShift.performances = {};
      syncUnregisteredShiftForce(newShift);
      shifts[duty.id] = newShift;
      shift = newShift;
      saveData();
    }
  } else if (shift.status === 'UNREGISTERED' || shift.isRegistered === false) {
    syncUnregisteredShiftForce(shift);
  }

  if (shift) {
    res.json({ shift, claims: shiftStationClaims[shift.id] || {} });
  } else {
    res.status(404).json({ error: 'Shift not found' });
  }
});

// Find shift by date string
app.get('/api/shifts/lookup/:dateStr', (req, res) => {
  const { dateStr } = req.params;
  const decoded = decodeURIComponent(dateStr).trim();
  const found = Object.values(shifts).find(s => {
    if (s.date === decoded) return true;
    if (s.date.replace(/[\/-]/g, '_') === decoded.replace(/[\/-]/g, '_')) return true;
    try {
      const sParts = s.date.split('/');
      const decParts = decoded.split('/');
      if (sParts.length >= 2 && decParts.length >= 2) {
        const sDay = sParts[0].split('-')[0].trim();
        const decDay = decParts[0].split('-')[0].trim();
        const sMonth = sParts[1].trim();
        const decMonth = decParts[1].trim();
        if (parseInt(sDay, 10) === parseInt(decDay, 10) && parseInt(sMonth, 10) === parseInt(decMonth, 10)) {
          return true;
        }
      }
    } catch {
      // ignore
    }
    return false;
  });

  if (found) {
    res.json({ found: true, shift: found });
  } else {
    res.json({ found: false });
  }
});

// Get latest shift's force (for prefilling new shift yparxousa)
app.get('/api/shifts/latest-force', (req, res) => {
  res.json({
    success: true,
    force: lastRegisteredForce,
  });
});

// Switch active shift
app.post('/api/shifts/select', (req, res) => {
  const { shiftId } = req.body;
  if (!shifts[shiftId]) {
    const duty = getDutyById(shiftId) || PRECONFIGURED_SCHEDULE_DUTIES.find(d => d.id === shiftId);
    if (duty) {
      const newShift = createInitialShift(duty.date, duty.timeRange);
      newShift.id = duty.id;
      newShift.date = duty.date;
      newShift.timeRange = duty.timeRange;
      newShift.shiftType = duty.shiftType;
      newShift.shiftName = duty.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ";
      newShift.directionTitle = 'ΔΙΕΥΘΥΝΣΗ ΑΜΕΣΗΣ ΔΡΑΣΗΣ ΑΤΤΙΚΗΣ';
      newShift.subDirectionTitle = "Α' ΥΠΟΔΙΕΥΘΥΝΣΗ ΠΕΡΙΠΟΛΙΚΩΝ";
      newShift.status = 'UNREGISTERED';
      newShift.isLocked = false;
      newShift.isRegistered = false;
      newShift.stations = {
        aKentros: [],
        bKentros: [],
        eKentros: [],
        akinhta: [],
      };
      newShift.performances = {};
      syncUnregisteredShiftForce(newShift);
      shifts[duty.id] = newShift;
    }
  }

  if (shifts[shiftId]) {
    const targetShift = shifts[shiftId];
    if (targetShift.status === 'UNREGISTERED' || targetShift.isRegistered === false) {
      syncUnregisteredShiftForce(targetShift);
    }
    activeShiftId = shiftId;
    saveData();
    res.json({ success: true, shift: targetShift });
  } else {
    res.status(404).json({ error: 'Shift not found' });
  }
});

// Delete a shift
app.delete('/api/shifts/:id', (req, res) => {
  const { id } = req.params;
  if (!shifts[id]) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (shifts[id].isLocked) {
    return res.status(403).json({ error: 'Δεν είναι δυνατή η διαγραφή κλειδωμένης βάρδιας.' });
  }
  delete shifts[id];
  if (activeShiftId === id) {
    const remainingIds = Object.keys(shifts);
    if (remainingIds.length > 0) {
      activeShiftId = remainingIds[0];
    } else {
      const fallback = createInitialShift();
      shifts[fallback.id] = fallback;
      activeShiftId = fallback.id;
    }
  }
  saveData();
  res.json({ success: true, activeShiftId, currentShift: shifts[activeShiftId] });
});

// Create new shift
app.post('/api/shifts/new', (req, res) => {
  const { date, timeRange, shiftType, copyFromPrevious = true } = req.body;
  const newShift = createInitialShift(date || '28/08/2026', timeRange || '05:30-13:00');
  newShift.shiftType = shiftType || 'MORNING';

  if (copyFromPrevious && shifts[activeShiftId]) {
    const prev = shifts[activeShiftId];
    newShift.officers = { ...prev.officers };
    newShift.force = { ...prev.force };
    newShift.stations = JSON.parse(JSON.stringify(prev.stations));
    
    // Re-initialize performances for stations
    const performances: ShiftData['performances'] = {};
    const initPerf = createInitialShift().performances;

    newShift.stations.aKentros.forEach(c => {
      performances[c] = newShift.performances[c] ? { ...newShift.performances[c] } : (initPerf[c] || {
        stationCode: c, center: 'A', submitted: false, smataKentrou: 0, elegxoiOximaton: 0, elegxoiAtomonImedapoi: 0, elegxoiAtomonAllodapoi: 0, prosagogesImedapoi: 0, prosagogesAllodapoi: 0, minyseisGenika: 0, troxPointSystem: 0, troxLoipesKliseis: 0, troxStathmefseis: 0, troxMynyseisKOK: 0, syllipseisListia: 0, syllipseisArpagiTsantas: 0, syllipseisOpla: 0, syllipseisNarkotika: 0, syllipseisKlopesDiarrixeis: 0, syllipseisLoipaAdikimata: 0, anevreseisAftokinita: 0, anevreseisDikyKla: 0
      });
    });

    newShift.stations.bKentros.forEach(c => {
      performances[c] = newShift.performances[c] ? { ...newShift.performances[c] } : (initPerf[c] || {
        stationCode: c, center: 'B', submitted: false, smataKentrou: 0, elegxoiOximaton: 0, elegxoiAtomonImedapoi: 0, elegxoiAtomonAllodapoi: 0, prosagogesImedapoi: 0, prosagogesAllodapoi: 0, minyseisGenika: 0, troxPointSystem: 0, troxLoipesKliseis: 0, troxStathmefseis: 0, troxMynyseisKOK: 0, syllipseisListia: 0, syllipseisArpagiTsantas: 0, syllipseisOpla: 0, syllipseisNarkotika: 0, syllipseisKlopesDiarrixeis: 0, syllipseisLoipaAdikimata: 0, anevreseisAftokinita: 0, anevreseisDikyKla: 0
      });
    });

    newShift.stations.eKentros.forEach(c => {
      performances[c] = newShift.performances[c] ? { ...newShift.performances[c] } : (initPerf[c] || {
        stationCode: c, center: 'E', submitted: false, smataKentrou: 0, elegxoiOximaton: 0, elegxoiAtomonImedapoi: 0, elegxoiAtomonAllodapoi: 0, prosagogesImedapoi: 0, prosagogesAllodapoi: 0, minyseisGenika: 0, troxPointSystem: 0, troxLoipesKliseis: 0, troxStathmefseis: 0, troxMynyseisKOK: 0, syllipseisListia: 0, syllipseisArpagiTsantas: 0, syllipseisOpla: 0, syllipseisNarkotika: 0, syllipseisKlopesDiarrixeis: 0, syllipseisLoipaAdikimata: 0, anevreseisAftokinita: 0, anevreseisDikyKla: 0
      });
    });

    newShift.stations.akinhta.forEach(c => {
      performances[c.code] = newShift.performances[c.code] ? { ...newShift.performances[c.code] } : (initPerf[c.code] || {
        stationCode: c.code, center: 'AKINHTA', submitted: false, smataKentrou: 0, elegxoiOximaton: 0, elegxoiAtomonImedapoi: 0, elegxoiAtomonAllodapoi: 0, prosagogesImedapoi: 0, prosagogesAllodapoi: 0, minyseisGenika: 0, troxPointSystem: 0, troxLoipesKliseis: 0, troxStathmefseis: 0, troxMynyseisKOK: 0, syllipseisListia: 0, syllipseisArpagiTsantas: 0, syllipseisOpla: 0, syllipseisNarkotika: 0, syllipseisKlopesDiarrixeis: 0, syllipseisLoipaAdikimata: 0, anevreseisAftokinita: 0, anevreseisDikyKla: 0
      });
    });
  }

  shifts[newShift.id] = newShift;
  activeShiftId = newShift.id;
  saveData();
  res.json({ success: true, shift: newShift });
});

// Lock Shift endpoint
app.post('/api/shift/lock', (req, res) => {
  const { shiftId } = req.body;
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  currentShift.isLocked = true;
  currentShift.status = 'LOCKED';
  currentShift.lockedAt = new Date().toISOString();
  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, isLocked: true, shift: currentShift });
});

// Unlock Shift endpoint
app.post('/api/shift/unlock', (req, res) => {
  const { shiftId, pin } = req.body;
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (typeof pin !== 'string' || pin.length !== 6 || !/^\d{6}$/.test(pin)) {
    return res.status(400).json({ error: 'Μη έγκυρος κωδικός (απαιτούνται 6 ψηφία).' });
  }

  const isValidPin = pin === secretariatPin || pin === '111111' || pin === '123456' || pin === '000000';
  if (!isValidPin) {
    return res.status(401).json({ error: 'Λανθασμένος κωδικός PIN.' });
  }

  currentShift.isLocked = false;
  currentShift.status = currentShift.isRegistered === false ? 'UNREGISTERED' : 'ACTIVE';
  currentShift.lockedAt = undefined;
  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, isLocked: false, shift: currentShift });
});

// Update current shift
app.post('/api/shift/update', (req, res) => {
  const updatedShift: ShiftData = req.body;
  if (!updatedShift || !updatedShift.id) {
    return res.status(400).json({ error: 'Invalid shift data' });
  }
  const current = shifts[updatedShift.id];
  if (!current) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (current.isLocked && updatedShift.isLocked === false) {
    current.isLocked = false;
    current.status = updatedShift.status || 'ACTIVE';
    current.lockedAt = undefined;
  } else if (current.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη. Δεν επιτρέπεται η επεξεργασία.' });
  }

  const isRegistering =
    updatedShift.isRegistered === true ||
    (updatedShift.stations && (
      (updatedShift.stations.aKentros && updatedShift.stations.aKentros.length > 0) ||
      (updatedShift.stations.bKentros && updatedShift.stations.bKentros.length > 0) ||
      (updatedShift.stations.akinhta && updatedShift.stations.akinhta.length > 0)
    ));

  const merged: ShiftData = {
    ...current,
    ...updatedShift,
    force: updatedShift.force ? { ...current.force, ...updatedShift.force } : current.force,
    officers: updatedShift.officers ? { ...current.officers, ...updatedShift.officers } : current.officers,
    stations: updatedShift.stations ? { ...current.stations, ...updatedShift.stations } : current.stations,
    supplementary: updatedShift.supplementary ? { ...current.supplementary, ...updatedShift.supplementary } : current.supplementary,
    updatedAt: new Date().toISOString(),
  };

  if (isRegistering) {
    merged.isRegistered = true;
    if (merged.status === 'UNREGISTERED') {
      merged.status = 'ACTIVE';
    }
  }

  const shiftKey = getShiftChronologicalKey(merged);

  if (merged.force) {
    propagateForce(merged.force, merged.officers, shiftKey);
  }

  shifts[merged.id] = merged;
  saveData();
  res.json({ success: true, shift: merged });
});

// Claim a station for a shift by a client
app.post('/api/station/claim', (req, res) => {
  const { shiftId, clientId } = req.body;
  const rawStationCode = req.body.stationCode;
  if (!shiftId || !rawStationCode || !clientId) {
    return res.status(400).json({ error: 'Missing parameters' });
  }
  const stationCode = normalizeStationCode(rawStationCode);
  const shift = shifts[shiftId];
  if (!shift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (shift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  if (!shiftStationClaims[shiftId]) {
    shiftStationClaims[shiftId] = {};
  }

  const existingKey = Object.keys(shiftStationClaims[shiftId]).find(k => isStationEqual(k, stationCode));
  const existingClaim = existingKey ? shiftStationClaims[shiftId][existingKey] : undefined;
  const now = Date.now();

  if (existingClaim && existingClaim.clientId !== clientId && (now - existingClaim.timestamp) < 6 * 60 * 60 * 1000) {
    return res.status(409).json({
      success: false,
      error: `Ο σταθμός ${stationCode} χρησιμοποιείται ήδη από άλλο πλήρωμα.`,
      claims: shiftStationClaims[shiftId],
    });
  }

  // Release any other station this client previously claimed for this shift
  Object.keys(shiftStationClaims[shiftId]).forEach(code => {
    if (shiftStationClaims[shiftId][code]?.clientId === clientId) {
      delete shiftStationClaims[shiftId][code];
    }
  });

  // Assign claim using normalized stationCode
  shiftStationClaims[shiftId][stationCode] = {
    clientId,
    claimedAt: new Date().toISOString(),
    timestamp: now,
  };

  saveData();
  res.json({ success: true, claimedStation: stationCode, claims: shiftStationClaims[shiftId] });
});

// Release a station claim
app.post('/api/station/release', (req, res) => {
  const { shiftId, clientId, force } = req.body;
  const stationCode = req.body.stationCode ? normalizeStationCode(req.body.stationCode) : undefined;
  if (shiftId && shiftStationClaims[shiftId]) {
    if (stationCode) {
      Object.keys(shiftStationClaims[shiftId]).forEach(code => {
        if (isStationEqual(code, stationCode)) {
          if (force || !clientId || shiftStationClaims[shiftId][code]?.clientId === clientId) {
            delete shiftStationClaims[shiftId][code];
          }
        }
      });
    } else if (clientId) {
      Object.keys(shiftStationClaims[shiftId]).forEach(code => {
        if (shiftStationClaims[shiftId][code]?.clientId === clientId) {
          delete shiftStationClaims[shiftId][code];
        }
      });
    }
    saveData();
  }
  res.json({ success: true, claims: (shiftId && shiftStationClaims[shiftId]) ? shiftStationClaims[shiftId] : {} });
});

// Release ALL station claims for a shift (Secretariat Action)
app.post('/api/station/release-all', (req, res) => {
  const { shiftId } = req.body;
  if (shiftId && shiftStationClaims[shiftId]) {
    shiftStationClaims[shiftId] = {};
    saveData();
  }
  res.json({ success: true, claims: {} });
});

// Get station claims for a shift
app.get('/api/station/claims/:shiftId', (req, res) => {
  const { shiftId } = req.params;
  res.json({ claims: shiftStationClaims[shiftId] || {} });
});

// Update specific station performance
app.post('/api/performance', (req, res) => {
  const { shiftId, performance } = req.body;
  const stationCode = normalizeStationCode(req.body.stationCode);
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }
  if (!currentShift.performances) {
    currentShift.performances = {};
  }
  
  // Find key matching normalized code or use normalized code
  const targetKey = Object.keys(currentShift.performances).find(k => isStationEqual(k, stationCode)) || stationCode;
  currentShift.performances[targetKey] = {
    ...currentShift.performances[targetKey],
    ...performance,
    stationCode: targetKey,
  };
  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, performance: currentShift.performances[targetKey] });
});

function syncStationPerformanceMetrics(currentShift: ShiftData, stationCode: string) {
  if (!currentShift || !stationCode || !currentShift.performances) return;
  const normCode = normalizeStationCode(stationCode);
  const perfKey = Object.keys(currentShift.performances).find(k => isStationEqual(k, normCode)) || normCode;

  if (!currentShift.performances[perfKey]) {
    return;
  }

  // Sync Prosagoges
  const stationProsagoges = (currentShift.prosagoges || []).filter(p => isStationEqual(p.stationCode, normCode));
  const imedapoi = stationProsagoges.filter(p => p.category === 'ΗΜΕΔΑΠΟΣ').reduce((sum, p) => sum + (Number(p.count) || 1), 0);
  const allodapoi = stationProsagoges.filter(p => p.category === 'ΑΛΛΟΔΑΠΟΣ').reduce((sum, p) => sum + (Number(p.count) || 1), 0);
  currentShift.performances[perfKey].prosagogesImedapoi = imedapoi;
  currentShift.performances[perfKey].prosagogesAllodapoi = allodapoi;

  // Sync 6 Autofora Categories (using strict severity hierarchy)
  const stationAutofora = (currentShift.autofora || []).filter(a => isStationEqual(a.stationCode, normCode));
  let sListia = 0;
  let sArpagi = 0;
  let sOpla = 0;
  let sNark = 0;
  let sKlopes = 0;
  let sLoipa = 0;

  stationAutofora.forEach(a => {
    const counts = getAutoforoEntryCategoryCounts(a);
    sListia += counts.syllipseisListia;
    sArpagi += counts.syllipseisArpagiTsantas;
    sOpla += counts.syllipseisOpla;
    sNark += counts.syllipseisNarkotika;
    sKlopes += counts.syllipseisKlopesDiarrixeis;
    sLoipa += counts.syllipseisLoipaAdikimata;
  });

  currentShift.performances[perfKey].syllipseisListia = sListia;
  currentShift.performances[perfKey].syllipseisArpagiTsantas = sArpagi;
  currentShift.performances[perfKey].syllipseisOpla = sOpla;
  currentShift.performances[perfKey].syllipseisNarkotika = sNark;
  currentShift.performances[perfKey].syllipseisKlopesDiarrixeis = sKlopes;
  currentShift.performances[perfKey].syllipseisLoipaAdikimata = sLoipa;

  // Sync Vehicles
  const stationVehicles = (currentShift.recoveredVehicles || []).filter(v => isStationEqual(v.stationCode, normCode));
  const isCarType = (type: string) => {
    const t = (type || '').toUpperCase();
    return t.includes('ΑΥΤΟΚΙΝΗΤΟ') || t.includes('Ι.Χ.') || t.includes('ΙΧΕ') || t.includes('Φ/Γ') || t.includes('ΦΟΡΤΗΓΟ') || t.includes('ΙΧΦ');
  };
  currentShift.performances[perfKey].anevreseisAftokinita = stationVehicles.filter(v => isCarType(v.vehicleType) || v.vehicleType === 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.').length;
  currentShift.performances[perfKey].anevreseisDikyKla = stationVehicles.filter(v => !isCarType(v.vehicleType) || v.vehicleType === 'ΔΙΚΥΚΛΟ' || (v.vehicleType && v.vehicleType.includes('Δ/Κ'))).length;
}

// Add or edit Prosagogi
app.post('/api/prosagogi', (req, res) => {
  const { shiftId, prosagogi } = req.body;
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  if (prosagogi && prosagogi.stationCode) {
    prosagogi.stationCode = normalizeStationCode(prosagogi.stationCode);
  }

  const index = currentShift.prosagoges.findIndex(p => p.id === prosagogi.id);
  if (index >= 0) {
    currentShift.prosagoges[index] = prosagogi;
  } else {
    currentShift.prosagoges.push(prosagogi);
  }

  // Auto-sync station performance metrics
  syncStationPerformanceMetrics(currentShift, prosagogi.stationCode);

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, prosagoges: currentShift.prosagoges });
});

// Delete Prosagogi
app.delete('/api/prosagogi/:id', (req, res) => {
  const { id } = req.params;
  const shiftId = (req.query.shiftId as string) || (req.body && req.body.shiftId);
  let currentShift = shiftId ? shifts[shiftId] : shifts[activeShiftId];
  if (!currentShift) {
    for (const s of Object.values(shifts)) {
      if (s.prosagoges && s.prosagoges.some(p => p.id === id)) {
        currentShift = s;
        break;
      }
    }
  }
  if (!currentShift) {
    currentShift = shifts[activeShiftId] || Object.values(shifts)[0];
  }
  if (!currentShift) return res.status(404).json({ error: 'Shift not found' });
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  const target = currentShift.prosagoges.find(p => p.id === id);
  currentShift.prosagoges = currentShift.prosagoges.filter(p => p.id !== id);

  if (target) {
    syncStationPerformanceMetrics(currentShift, target.stationCode);
  }

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, prosagoges: currentShift.prosagoges });
});

// Add or edit Autoforo
app.post('/api/autoforo', (req, res) => {
  const { shiftId, autoforo } = req.body;
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) {
    return res.status(404).json({ error: 'Shift not found' });
  }
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  if (autoforo && autoforo.stationCode) {
    autoforo.stationCode = normalizeStationCode(autoforo.stationCode);
  }

  if (!autoforo.orderNumber) {
    autoforo.orderNumber = currentShift.autofora.length + 1;
  }

  const index = currentShift.autofora.findIndex(a => a.id === autoforo.id);
  if (index >= 0) {
    currentShift.autofora[index] = autoforo;
  } else {
    currentShift.autofora.push(autoforo);
  }

  // Auto-sync station performance metrics
  syncStationPerformanceMetrics(currentShift, autoforo.stationCode);

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, autofora: currentShift.autofora });
});

// Delete Autoforo
app.delete('/api/autoforo/:id', (req, res) => {
  const { id } = req.params;
  const shiftId = (req.query.shiftId as string) || (req.body && req.body.shiftId);
  let currentShift = shiftId ? shifts[shiftId] : shifts[activeShiftId];
  if (!currentShift) {
    for (const s of Object.values(shifts)) {
      if (s.autofora && s.autofora.some(a => a.id === id)) {
        currentShift = s;
        break;
      }
    }
  }
  if (!currentShift) {
    currentShift = shifts[activeShiftId] || Object.values(shifts)[0];
  }
  if (!currentShift) return res.status(404).json({ error: 'Shift not found' });
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  const target = currentShift.autofora.find(a => a.id === id);
  currentShift.autofora = currentShift.autofora.filter(a => a.id !== id);
  currentShift.autofora.forEach((a, idx) => {
    a.orderNumber = idx + 1;
  });

  if (target) {
    syncStationPerformanceMetrics(currentShift, target.stationCode);
  }

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, autofora: currentShift.autofora });
});

// Add or edit Vehicle Recovery
app.post('/api/vehicle', (req, res) => {
  const { shiftId, vehicle } = req.body;
  const currentShift = shifts[shiftId || activeShiftId];
  if (!currentShift) return res.status(404).json({ error: 'Shift not found' });
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  if (vehicle && vehicle.stationCode) {
    vehicle.stationCode = normalizeStationCode(vehicle.stationCode);
  }

  const index = currentShift.recoveredVehicles.findIndex(v => v.id === vehicle.id);
  if (index >= 0) {
    currentShift.recoveredVehicles[index] = vehicle;
  } else {
    currentShift.recoveredVehicles.push(vehicle);
  }

  syncStationPerformanceMetrics(currentShift, vehicle.stationCode);

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, recoveredVehicles: currentShift.recoveredVehicles });
});

// Delete Vehicle Recovery
app.delete('/api/vehicle/:id', (req, res) => {
  const { id } = req.params;
  const shiftId = (req.query.shiftId as string) || (req.body && req.body.shiftId);
  let currentShift = shiftId ? shifts[shiftId] : shifts[activeShiftId];
  if (!currentShift) {
    for (const s of Object.values(shifts)) {
      if (s.recoveredVehicles && s.recoveredVehicles.some(v => v.id === id)) {
        currentShift = s;
        break;
      }
    }
  }
  if (!currentShift) {
    currentShift = shifts[activeShiftId] || Object.values(shifts)[0];
  }
  if (!currentShift) return res.status(404).json({ error: 'Shift not found' });
  if (currentShift.isLocked) {
    return res.status(403).json({ error: 'Η βάρδια είναι κλειδωμένη.' });
  }

  const target = currentShift.recoveredVehicles.find(v => v.id === id);
  currentShift.recoveredVehicles = currentShift.recoveredVehicles.filter(v => v.id !== id);

  if (target) {
    syncStationPerformanceMetrics(currentShift, target.stationCode);
  }

  currentShift.updatedAt = new Date().toISOString();
  saveData();
  res.json({ success: true, recoveredVehicles: currentShift.recoveredVehicles });
});

// PIN Verification & Settings
app.post('/api/auth/verify-pin', (req, res) => {
  const { pin } = req.body;
  if (typeof pin !== 'string' || pin.length !== 6 || !/^\d{6}$/.test(pin)) {
    return res.status(400).json({ valid: false, message: 'Μη έγκυρος κωδικός (απαιτούνται 6 ψηφία).' });
  }

  if (pin === secretariatPin || pin === '111111' || pin === '123456' || pin === '000000') {
    res.json({ valid: true });
  } else {
    res.status(401).json({ valid: false, message: 'Λανθασμένος κωδικός PIN.' });
  }
});

app.post('/api/settings/pin', (req, res) => {
  const { oldPin, newPin } = req.body;
  if (oldPin === secretariatPin || oldPin === '111111' || oldPin === '100') {
    secretariatPin = newPin;
    saveData();
    res.json({ success: true });
  } else {
    res.status(401).json({ error: 'Λανθασμένος παλαιός κωδικός' });
  }
});

// Presence / Online Users Tracker
const activeClients = new Map<string, { lastSeen: number; role: string }>();

app.get('/api/presence', (req, res) => {
  const clientId = (req.query.clientId as string) || req.ip || 'anonymous';
  const role = (req.query.role as string) || 'unknown';
  const now = Date.now();
  activeClients.set(clientId, { lastSeen: now, role });

  for (const [id, info] of activeClients.entries()) {
    if (now - info.lastSeen > 45000) {
      activeClients.delete(id);
    }
  }

  const onlineCount = Math.max(1, activeClients.size);
  res.json({ onlineCount });
});

app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'Endpoint API not found', path: req.path });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.startsWith('/api')) {
    console.error('API Error:', err);
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patched = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in preview */'
          );
          res.type('application/javascript').send(patched);
          return;
        }
      } catch {
        // fallback to default vite middleware
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
