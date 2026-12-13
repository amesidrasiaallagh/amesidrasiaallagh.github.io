import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ShiftData,
  PatrolPerformance,
  ProsagogiEntry,
  AutoforoArrestEntry,
  RecoveredVehicleEntry,
  SupplementaryData,
  ShiftForce,
  ShiftOfficers,
  FlashAlert,
  FlashAlertPriority,
  FlashAlertCategory,
  FlashAlertScope,
} from '../types';
import {
  createInitialShift,
  getLastSavedYparxousa,
  setLastSavedYparxousa,
  OFFICIAL_AUTOFORO_CATEGORIES,
  detectAutoforoPerformanceCategory,
  getAutoforoEntryCategoryCounts,
  AutoforoPerformanceCategoryKey,
} from '../data/defaultData';
import { getShiftChronologicalKey, generateScheduleDuties, getDutyById, getCurrentScheduleDuty } from '../data/scheduleHelper';
import { normalizeStationCode, isStationEqual, getCurrentTime24 } from '../utils/textUtils';
import { soundManager } from '../utils/soundUtils';
import { db } from '../firebase';
import {
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  Unsubscribe,
} from 'firebase/firestore';

export const syncPerformancesWithLoggedEvents = (shiftData: ShiftData): ShiftData => {
  if (!shiftData) return shiftData;

  const prosagoges = Array.isArray(shiftData.prosagoges) ? shiftData.prosagoges : [];
  const autofora = Array.isArray(shiftData.autofora) ? shiftData.autofora : [];
  const vehicles = Array.isArray(shiftData.recoveredVehicles) ? shiftData.recoveredVehicles : [];

  // Filter for current shift only (!isPreviousShift and not a timestamp containing '/')
  const currentProsagoges = prosagoges.filter(p => !Boolean((p as any).isPreviousShift || (p.time && p.time.includes('/'))));
  const currentAutofora = autofora.filter(a => !Boolean(a.isPreviousShift || (a.time && a.time.includes('/'))));
  const currentVehicles = vehicles.filter(v => !Boolean((v as any).isPreviousShift || (v.time && v.time.includes('/'))));

  // Collect all station codes that exist in stations, performances, or in logged events
  const allStationCodes = new Set<string>();

  if (shiftData.stations) {
    (shiftData.stations.aKentros || []).forEach(c => c && allStationCodes.add(normalizeStationCode(c)));
    (shiftData.stations.bKentros || []).forEach(c => c && allStationCodes.add(normalizeStationCode(c)));
    (shiftData.stations.eKentros || []).forEach(c => c && allStationCodes.add(normalizeStationCode(c)));
    (shiftData.stations.akinhta || []).forEach(a => a?.code && allStationCodes.add(normalizeStationCode(a.code)));
  }

  if (shiftData.performances && typeof shiftData.performances === 'object') {
    Object.keys(shiftData.performances).forEach(k => {
      if (k && k.trim()) allStationCodes.add(normalizeStationCode(k));
    });
  }

  currentProsagoges.forEach(p => p?.stationCode && allStationCodes.add(normalizeStationCode(p.stationCode)));
  currentAutofora.forEach(a => a?.stationCode && allStationCodes.add(normalizeStationCode(a.stationCode)));
  currentVehicles.forEach(v => v?.stationCode && allStationCodes.add(normalizeStationCode(v.stationCode)));

  const isCarType = (type: string) => {
    const t = (type || '').toUpperCase();
    return t.includes('ΑΥΤΟΚΙΝΗΤΟ') || t.includes('Ι.Χ.') || t.includes('ΙΧΕ') || t.includes('Φ/Γ') || t.includes('ΦΟΡΤΗΓΟ') || t.includes('ΙΧΦ');
  };

  const updatedPerformances: Record<string, PatrolPerformance> = { ...(shiftData.performances || {}) };

  for (const stCode of allStationCodes) {
    if (!stCode) continue;

    const existingKey = Object.keys(updatedPerformances).find(k => isStationEqual(k, stCode)) || stCode;
    const existingPerf = updatedPerformances[existingKey] || {
      stationCode: stCode,
      submitted: false,
      smataKentrou: 0,
      elegxoiOximaton: 0,
      elegxoiAtomonImedapoi: 0,
      elegxoiAtomonAllodapoi: 0,
      prosagogesImedapoi: 0,
      prosagogesAllodapoi: 0,
      minyseisGenika: 0,
      troxPointSystem: 0,
      troxLoipesKliseis: 0,
      troxStathmefseis: 0,
      troxMynyseisKOK: 0,
      syllipseisListia: 0,
      syllipseisArpagiTsantas: 0,
      syllipseisOpla: 0,
      syllipseisNarkotika: 0,
      syllipseisKlopesDiarrixeis: 0,
      syllipseisLoipaAdikimata: 0,
      anevreseisAftokinita: 0,
      anevreseisDikyKla: 0,
    };

    const stPros = currentProsagoges.filter(p => isStationEqual(p.stationCode, stCode));
    const stAuto = currentAutofora.filter(a => isStationEqual(a.stationCode, stCode) || normalizeStationCode(a.stationCode).startsWith(stCode));
    const stVeh = currentVehicles.filter(v => isStationEqual(v.stationCode, stCode));

    const pImed = stPros.filter(p => p.category === 'ΗΜΕΔΑΠΟΣ').reduce((s, p) => s + (Number(p.count) || 1), 0);
    const pAllod = stPros.filter(p => p.category === 'ΑΛΛΟΔΑΠΟΣ').reduce((s, p) => s + (Number(p.count) || 1), 0);

    let sListia = 0;
    let sArpagi = 0;
    let sOpla = 0;
    let sNark = 0;
    let sKlopes = 0;
    let sLoipa = 0;

    stAuto.forEach(a => {
      const counts = getAutoforoEntryCategoryCounts(a);
      sListia += counts.syllipseisListia;
      sArpagi += counts.syllipseisArpagiTsantas;
      sOpla += counts.syllipseisOpla;
      sNark += counts.syllipseisNarkotika;
      sKlopes += counts.syllipseisKlopesDiarrixeis;
      sLoipa += counts.syllipseisLoipaAdikimata;
    });

    const vCars = stVeh.filter(v => isCarType(v.vehicleType) || v.vehicleType === 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.').length;
    const vMotos = stVeh.filter(v => !isCarType(v.vehicleType) || v.vehicleType === 'ΔΙΚΥΚΛΟ' || (v.vehicleType && v.vehicleType.includes('Δ/Κ'))).length;

    const prevProsImed = Number(existingPerf.prosagogesImedapoi) || 0;
    const prevProsAllod = Number(existingPerf.prosagogesAllodapoi) || 0;
    const deltaImed = pImed - prevProsImed;
    const deltaAllod = pAllod - prevProsAllod;
    const baseElegxoiImed = Number(existingPerf.elegxoiAtomonImedapoi) || 0;
    const baseElegxoiAllod = Number(existingPerf.elegxoiAtomonAllodapoi) || 0;

    const nextElegxoiImed = Math.max(pImed, baseElegxoiImed + deltaImed);
    const nextElegxoiAllod = Math.max(pAllod, baseElegxoiAllod + deltaAllod);

    updatedPerformances[existingKey] = {
      ...existingPerf,
      stationCode: existingPerf.stationCode || stCode,
      submitted: Boolean(existingPerf.submitted),
      elegxoiAtomonImedapoi: nextElegxoiImed,
      elegxoiAtomonAllodapoi: nextElegxoiAllod,
      prosagogesImedapoi: pImed,
      prosagogesAllodapoi: pAllod,
      syllipseisListia: sListia,
      syllipseisArpagiTsantas: sArpagi,
      syllipseisOpla: sOpla,
      syllipseisNarkotika: sNark,
      syllipseisKlopesDiarrixeis: sKlopes,
      syllipseisLoipaAdikimata: sLoipa,
      anevreseisAftokinita: vCars,
      anevreseisDikyKla: vMotos,
    };
  }

  return {
    ...shiftData,
    performances: updatedPerformances,
  };
};

const sanitizeShiftOfficers = (shiftData: ShiftData): ShiftData => {
  if (!shiftData) return shiftData;
  const off = shiftData.officers || {
    grammateasName: 'ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ',
    grammateasRank: 'ΑΡΧΙΦΥΛΑΚΑΣ',
    proistamenosName: 'ΧΑΡΑΜΙΔΗΣ ΣΩΤΗΡΙΟΣ',
    proistamenosRank: 'Υ/Β',
    city: 'ΑΘΗΝΑ',
  };

  let gName = off.grammateasName;
  let gRank = off.grammateasRank;
  let pName = off.proistamenosName;
  let pRank = off.proistamenosRank;

  if (!gName || gName === 'ΠΑΠΑΔΟΠΟΥΛΟΣ ΓΕΩΡΓΙΟΣ') {
    gName = 'ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ';
  }
  if (!gRank || gRank === 'ΑΝΘΥΠΑΣΤΥΝΟΜΟΣ') {
    gRank = 'ΑΡΧΙΦΥΛΑΚΑΣ';
  }
  if (!pName || pName === 'ΚΩΝΣΤΑΝΤΙΝΟΥ ΔΗΜΗΤΡΙΟΣ') {
    pName = 'ΧΑΡΑΜΙΔΗΣ ΣΩΤΗΡΙΟΣ';
  }
  if (!pRank || pRank === 'ΑΣΤΥΝΟΜΙΚΟΣ ΥΠΟΔΙΕΥΘΥΝΤΗΣ' || pRank === "ΑΣΤΥΝΟΜΟΣ Β'") {
    pRank = 'Υ/Β';
  }

  // Filter out any empty keys from performances
  const cleanPerformances: Record<string, PatrolPerformance> = {};
  if (shiftData.performances && typeof shiftData.performances === 'object') {
    for (const [k, v] of Object.entries(shiftData.performances)) {
      const trimmedK = (k || '').trim();
      if (trimmedK !== '' && v) {
        cleanPerformances[trimmedK] = {
          ...v,
          stationCode: v.stationCode || trimmedK,
        };
      }
    }
  }

  // Filter out any mock/demo entries if they exist
  const cleanProsagoges = (Array.isArray(shiftData.prosagoges) ? shiftData.prosagoges : []).filter(
    (p: any) => p && p.id !== 'p-1' && p.id !== 'p-2'
  );
  const cleanAutofora = (Array.isArray(shiftData.autofora) ? shiftData.autofora : []).filter(
    (a: any) => a && a.id !== 'auto-1' && a.id !== 'auto-2'
  );
  const cleanRecoveredVehicles = (Array.isArray(shiftData.recoveredVehicles) ? shiftData.recoveredVehicles : []).filter(
    (v: any) => v && v.id !== 'v-1'
  );

  const isLocked = Boolean(shiftData.isLocked || shiftData.status === 'LOCKED');
  const hasRegisteredStations = Boolean(
    shiftData.stations &&
    ((shiftData.stations.aKentros && shiftData.stations.aKentros.length > 0) ||
     (shiftData.stations.bKentros && shiftData.stations.bKentros.length > 0) ||
     (shiftData.stations.eKentros && shiftData.stations.eKentros.length > 0) ||
     (shiftData.stations.akinhta && shiftData.stations.akinhta.filter((a: any) => a && a.code && a.code.trim()).length > 0))
  );

  // If a shift was not explicitly registered with stations, mark as UNREGISTERED
  const isRegistered = isLocked || (shiftData.isRegistered === true && shiftData.status !== 'UNREGISTERED' && hasRegisteredStations);
  const status = isLocked ? 'LOCKED' : (isRegistered ? 'ACTIVE' : 'UNREGISTERED');

  const cleanStations = isRegistered
    ? (shiftData.stations || { aKentros: [], bKentros: [], eKentros: [], akinhta: [] })
    : { aKentros: [], bKentros: [], eKentros: [], akinhta: [] };

  const finalPerformances = isRegistered ? cleanPerformances : {};

  const structuredShift: ShiftData = {
    ...shiftData,
    shiftName: shiftData.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ",
    status,
    isLocked,
    isRegistered,
    officers: {
      ...off,
      grammateasName: gName,
      grammateasRank: gRank,
      proistamenosName: pName,
      proistamenosRank: pRank,
      city: off.city || 'ΑΘΗΝΑ',
    },
    stations: cleanStations,
    performances: finalPerformances,
    prosagoges: cleanProsagoges,
    autofora: cleanAutofora,
    recoveredVehicles: cleanRecoveredVehicles,
  };

  // Automatically synchronize logged events into performances
  return syncPerformancesWithLoggedEvents(structuredShift);
};

// Remove undefined fields and empty keys so Firestore doesn't throw errors
function cleanForFirestore(obj: any): any {
  if (obj === undefined) return null;
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined)
      .map(cleanForFirestore);
  }
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    const trimmedKey = (key || '').trim();
    // Firestore explicitly forbids empty field names (e.g. `""`)
    if (trimmedKey !== '' && value !== undefined) {
      result[trimmedKey] = cleanForFirestore(value);
    }
  }
  return result;
}

const cleanAndSortShiftsList = (list: any[]): ShiftListItem[] => {
  if (!Array.isArray(list)) return [];
  return list
    .filter(item => {
      const key = getShiftChronologicalKey(item);
      return key >= '2026-09-01_0000';
    })
    .sort((a, b) => {
      const keyA = getShiftChronologicalKey(a);
      const keyB = getShiftChronologicalKey(b);
      return keyA.localeCompare(keyB);
    });
};

const buildFullShiftsList = (customShifts?: any[]): ShiftListItem[] => {
  const allDuties = generateScheduleDuties(2026, 2027);
  const map = new Map<string, ShiftListItem>();

  // 1. Add all preconfigured schedule duties for the 6+ months
  allDuties.forEach((d) => {
    const isPast = d.startDateIso < '2026-09-05';
    map.set(d.id, {
      id: d.id,
      date: d.date,
      timeRange: d.timeRange,
      shiftType: d.shiftType,
      shiftName: d.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ",
      status: isPast ? 'LOCKED' : 'UNREGISTERED',
      isLocked: isPast,
      isRegistered: isPast,
      stats: {
        totalProsagoges: 0,
        totalAutofora: 0,
        totalVehicles: 0,
        totalStations: 0,
      },
    });
  });

  // 2. Overlay any shifts from Firestore or server
  if (Array.isArray(customShifts)) {
    customShifts.forEach((s) => {
      if (!s || !s.id) return;
      const existing = map.get(s.id);
      const isLocked = Boolean(s.isLocked ?? existing?.isLocked ?? false);
      const hasStations = Boolean(
        s.stations &&
        ((s.stations.aKentros && s.stations.aKentros.length > 0) ||
         (s.stations.bKentros && s.stations.bKentros.length > 0) ||
         (s.stations.eKentros && s.stations.eKentros.length > 0) ||
         (s.stations.akinhta && s.stations.akinhta.filter((a: any) => a && a.code && a.code.trim()).length > 0))
      );
      const isRegistered = isLocked || (s.isRegistered === true && s.status !== 'UNREGISTERED' && hasStations);
      const status = isLocked ? 'LOCKED' : (isRegistered ? 'ACTIVE' : 'UNREGISTERED');

      map.set(s.id, {
        id: s.id,
        date: s.date || existing?.date || '',
        timeRange: s.timeRange || existing?.timeRange || '',
        shiftType: s.shiftType || existing?.shiftType || 'MORNING',
        shiftName: s.shiftName || existing?.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ",
        status,
        isLocked,
        isRegistered,
        stats: s.stats || existing?.stats || {
          totalProsagoges: Array.isArray(s.prosagoges) ? s.prosagoges.length : 0,
          totalAutofora: Array.isArray(s.autofora) ? s.autofora.length : 0,
          totalVehicles: Array.isArray(s.recoveredVehicles) ? s.recoveredVehicles.length : 0,
          totalStations: isRegistered ? Object.keys(s.performances || {}).length : 0,
        },
      });
    });
  }

  return cleanAndSortShiftsList(Array.from(map.values()));
};

interface ShiftListItem {
  id: string;
  date: string;
  timeRange: string;
  shiftType: string;
  shiftName?: string;
  status: string;
  isLocked?: boolean;
  isRegistered?: boolean;
  stats?: {
    totalProsagoges: number;
    totalAutofora: number;
    totalVehicles: number;
    totalStations: number;
  };
}

interface ShiftContextType {
  shift: ShiftData;
  shiftsList: ShiftListItem[];
  isLoading: boolean;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  activeRole: 'SECRETARIAT' | 'PATROL';
  setActiveRole: (role: 'SECRETARIAT' | 'PATROL') => void;
  isPortalLink: boolean;
  activeStationCode: string;
  setActiveStationCode: (code: string) => void;
  clientId: string;
  stationClaims: Record<string, { clientId: string; claimedAt: string; timestamp: number }>;
  claimStation: (stationCode: string) => Promise<{ success: boolean; error?: string }>;
  releaseStationClaim: (stationCode?: string, force?: boolean) => Promise<boolean>;
  releaseAllStationClaims: () => Promise<boolean>;
  isSecretariatAuth: boolean;
  verifySecretariatPin: (pin: string) => Promise<boolean>;
  logoutSecretariat: () => void;
  // Actions
  refreshShift: () => Promise<void>;
  updatePerformance: (stationCode: string, performance: Partial<PatrolPerformance>) => Promise<boolean>;
  submitPatrolShift: (stationCode: string, performance: Partial<PatrolPerformance>) => Promise<boolean>;
  addOrUpdateProsagogi: (prosagogi: ProsagogiEntry) => Promise<boolean>;
  addMultipleProsagoges: (prosagogesList: ProsagogiEntry[], replaceId?: string) => Promise<boolean>;
  deleteProsagogi: (id: string) => Promise<boolean>;
  addOrUpdateAutoforo: (autoforo: AutoforoArrestEntry) => Promise<boolean>;
  deleteAutoforo: (id: string) => Promise<boolean>;
  addOrUpdateVehicle: (vehicle: RecoveredVehicleEntry) => Promise<boolean>;
  deleteVehicle: (id: string) => Promise<boolean>;
  updateShiftMeta: (fields: Partial<ShiftData>) => Promise<boolean>;
  updateForce: (force: ShiftForce) => Promise<boolean>;
  updateOfficers: (officers: ShiftOfficers) => Promise<boolean>;
  updateSupplementary: (supplementary: SupplementaryData) => Promise<boolean>;
  liveShiftId: string;
  viewingShiftId: string;
  isViewingHistorical: boolean;
  returnToLiveShift: () => Promise<boolean>;
  setAsGlobalLiveShift: (shiftId?: string) => Promise<boolean>;
  createNewShift: (date: string, timeRange: string, shiftType: ShiftData['shiftType']) => Promise<boolean>;
  selectShift: (shiftId: string, makeLive?: boolean) => Promise<boolean>;
  deleteShift: (shiftId: string) => Promise<boolean>;
  lockShift: () => Promise<boolean>;
  unlockShift: (pin: string) => Promise<{ success: boolean; error?: string }>;
  updateStationRoster?: (stations: {
    aKentros: string[];
    bKentros: string[];
    eKentros: string[];
    akinhta: { code: string; label: string; crewCount?: number }[];
  }) => Promise<boolean>;
  // Flash Alerts / Real-time Urgent Messages
  flashAlerts: FlashAlert[];
  unresolvedFlashAlerts: FlashAlert[];
  activeFlashAlertsForPatrol: FlashAlert[];
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  playAlertChime: (priority?: FlashAlertPriority) => void;
  sendFlashAlert: (alert: Omit<FlashAlert, 'id' | 'createdAt' | 'time' | 'acknowledgedBy' | 'isActive'>) => Promise<boolean>;
  resolveFlashAlert: (alertId: string, resolvedBy?: string) => Promise<boolean>;
  deleteFlashAlert: (alertId: string) => Promise<boolean>;
  acknowledgeFlashAlert: (alertId: string, stationCode?: string) => Promise<boolean>;
  getLatestForceBefore: (targetShiftKey?: string) => ShiftForce;
}

const ShiftContext = createContext<ShiftContextType | null>(null);

const LOCAL_STORAGE_SHIFT_KEY = 'astynomia_active_shift_v2';
const LOCAL_STORAGE_LIST_KEY = 'astynomia_shifts_list_v2';

async function safeApiFetch<T = any>(
  url: string,
  options?: RequestInit
): Promise<{ success: boolean; data?: T; status: number }> {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      return { success: res.ok, data, status: res.status };
    }
    return { success: false, status: res.status };
  } catch {
    return { success: false, status: 0 };
  }
}

export const checkIsPortalUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = window.location.search.toLowerCase();
  return (
    path.includes('/portal') ||
    path.includes('/patrol') ||
    path.includes('/peripolika') ||
    hash.includes('portal') ||
    hash.includes('patrol') ||
    search.includes('portal') ||
    search.includes('role=portal') ||
    search.includes('role=patrol') ||
    search.includes('view=portal')
  );
};

export const ShiftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [shift, setShift] = useState<ShiftData>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_SHIFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id) return sanitizeShiftOfficers(parsed);
      }
    } catch {}
    return sanitizeShiftOfficers(createInitialShift());
  });

  const [shiftsList, setShiftsList] = useState<ShiftListItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_LIST_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return buildFullShiftsList(parsed);
        }
      }
    } catch {}
    return buildFullShiftsList();
  });

  const [globalLiveShiftId, setGlobalLiveShiftId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('astynomia_live_shift_id');
      if (saved) return saved;
    } catch {}
    return shift.id || getCurrentScheduleDuty().id;
  });

  const [viewingShiftId, setViewingShiftId] = useState<string>(() => {
    try {
      const savedLive = localStorage.getItem('astynomia_live_shift_id');
      if (savedLive) return savedLive;
    } catch {}
    return shift.id || getCurrentScheduleDuty().id;
  });

  const isViewingHistoricalRef = useRef<boolean>(false);
  const globalLiveShiftIdRef = useRef<string>(globalLiveShiftId);

  useEffect(() => {
    globalLiveShiftIdRef.current = globalLiveShiftId;
  }, [globalLiveShiftId]);

  const isViewingHistorical = viewingShiftId !== globalLiveShiftId;
  const activeShiftId = viewingShiftId;

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isPortalLink, setIsPortalLink] = useState<boolean>(() => checkIsPortalUrl());
  const [activeRole, setActiveRoleState] = useState<'SECRETARIAT' | 'PATROL'>(() =>
    checkIsPortalUrl() ? 'PATROL' : 'SECRETARIAT'
  );

  const activeShiftUnsubRef = useRef<Unsubscribe | null>(null);
  const stationClaimsUnsubRef = useRef<Unsubscribe | null>(null);

  const setActiveRole = useCallback((role: 'SECRETARIAT' | 'PATROL') => {
    setActiveRoleState(role);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      if (role === 'PATROL') {
        if (!window.location.pathname.includes('/portal')) {
          window.history.pushState(null, '', '/portal');
        }
      } else {
        if (window.location.pathname.includes('/portal') || window.location.search.includes('portal')) {
          window.history.pushState(null, '', '/');
        }
      }
    }
  }, []);

  // Listen to browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const isPortal = checkIsPortalUrl();
      setIsPortalLink(isPortal);
      setActiveRoleState(isPortal ? 'PATROL' : 'SECRETARIAT');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [activeStationCode, setActiveStationCodeState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('astynomia_last_station_code');
      if (saved) return saved;
    } catch {}
    return 'Α 1-1';
  });

  const setActiveStationCode = useCallback((code: string) => {
    setActiveStationCodeState(code);
    try {
      localStorage.setItem('astynomia_last_station_code', code);
    } catch {}
  }, []);

  // Client ID per device
  const [clientId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem('astynomia_client_id');
      if (existing) return existing;
      const newId = 'patrol_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
      localStorage.setItem('astynomia_client_id', newId);
      return newId;
    } catch {
      return 'patrol_' + Math.random().toString(36).substring(2, 9);
    }
  });

  const [stationClaims, setStationClaims] = useState<Record<string, { clientId: string; claimedAt: string; timestamp: number }>>({});
  const stationClaimsRef = useRef<Record<string, { clientId: string; claimedAt: string; timestamp: number }>>({});
  const hasLoadedClaimsRef = useRef<boolean>(false);
  const [isSecretariatAuth, setIsSecretariatAuth] = useState<boolean>(false);
  const [isRealtimePaused, setIsRealtimePaused] = useState<boolean>(false);
  const allLoadedShiftsRef = useRef<Map<string, ShiftData>>(new Map());

  useEffect(() => {
    stationClaimsRef.current = stationClaims;
  }, [stationClaims]);

  const isPortal = isPortalLink || activeRole === 'PATROL';
  const isAuthReady = isPortal || isSecretariatAuth;

  const wakeRealtime = useCallback(() => {
    setIsRealtimePaused(false);
  }, []);

  // Flash Alerts state
  const [flashAlerts, setFlashAlerts] = useState<FlashAlert[]>(() => {
    try {
      const saved = localStorage.getItem('astynomia_flash_alerts_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('astynomia_sound_enabled');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });

  const setSoundEnabled = useCallback((val: boolean) => {
    setSoundEnabledState(val);
    try {
      localStorage.setItem('astynomia_sound_enabled', String(val));
    } catch {}
  }, []);

  const knownAlertIdsRef = useRef<Set<string>>(new Set());
  const initialAlertsLoadRef = useRef<boolean>(true);

  // Silent auto-sleep: pauses Firestore real-time listeners when idle or hidden
  // without changing any UI, and seamlessly wakes up on any interaction or focus.
  useEffect(() => {
    if (!isAuthReady || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let hiddenTimer: ReturnType<typeof setTimeout> | null = null;

    const IDLE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes for Patrol Portal
    const HIDDEN_PORTAL_MS = 15 * 1000; // 15 seconds when phone/tab hidden in Portal
    const HIDDEN_SECRETARIAT_MS = 2 * 60 * 1000; // 2 minutes when Secretariat tab is hidden

    const clearTimers = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (hiddenTimer) {
        clearTimeout(hiddenTimer);
        hiddenTimer = null;
      }
    };

    const scheduleIdleSleep = () => {
      if (!isPortal) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setIsRealtimePaused(true);
      }, IDLE_TIMEOUT_MS);
    };

    const handleActivity = () => {
      setIsRealtimePaused(prev => (prev ? false : prev));
      scheduleIdleSleep();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
        if (hiddenTimer) clearTimeout(hiddenTimer);
        hiddenTimer = setTimeout(() => {
          setIsRealtimePaused(true);
        }, isPortal ? HIDDEN_PORTAL_MS : HIDDEN_SECRETARIAT_MS);
      } else {
        if (hiddenTimer) {
          clearTimeout(hiddenTimer);
          hiddenTimer = null;
        }
        setIsRealtimePaused(false);
        scheduleIdleSleep();
      }
    };

    const handleFocus = () => {
      if (hiddenTimer) {
        clearTimeout(hiddenTimer);
        hiddenTimer = null;
      }
      setIsRealtimePaused(false);
      scheduleIdleSleep();
    };

    scheduleIdleSleep();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    if (isPortal) {
      window.addEventListener('pointerdown', handleActivity, { passive: true });
      window.addEventListener('keydown', handleActivity, { passive: true });
      window.addEventListener('touchstart', handleActivity, { passive: true });
      window.addEventListener('scroll', handleActivity, { passive: true });
    }

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      if (isPortal) {
        window.removeEventListener('pointerdown', handleActivity);
        window.removeEventListener('keydown', handleActivity);
        window.removeEventListener('touchstart', handleActivity);
        window.removeEventListener('scroll', handleActivity);
      }
    };
  }, [isAuthReady, isPortal]);

  const syncShiftIntoList = useCallback((s: ShiftData) => {
    if (!s || !s.id) return;
    allLoadedShiftsRef.current.set(s.id, s);
    const fullList = buildFullShiftsList(Array.from(allLoadedShiftsRef.current.values()));
    setShiftsList(fullList);
    try {
      localStorage.setItem(LOCAL_STORAGE_LIST_KEY, JSON.stringify(fullList));
    } catch {}
  }, []);

  // ----------------------------------------------------
  // FIREBASE FIRESTORE REAL-TIME SUBSCRIPTIONS
  // ----------------------------------------------------
  useEffect(() => {
    if (!isAuthReady || isRealtimePaused) return;

    let unsubMeta: Unsubscribe | null = null;
    let unsubForce: Unsubscribe | null = null;
    let unsubAlerts: Unsubscribe | null = null;

    try {
      // 1. Listen to activeShiftId in meta (Global Live Shift)
      const metaRef = doc(db, 'meta', 'activeShift');
      unsubMeta = onSnapshot(metaRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data?.activeShiftId) {
            const incomingLiveId = data.activeShiftId;
            setGlobalLiveShiftId(incomingLiveId);
            try {
              localStorage.setItem('astynomia_live_shift_id', incomingLiveId);
            } catch {}

            // If in Patrol Portal, always track the live shift
            if (checkIsPortalUrl()) {
              setViewingShiftId(incomingLiveId);
              isViewingHistoricalRef.current = false;
            } else {
              // For Secretariat: Only change viewingShiftId if user was NOT viewing a historical shift
              if (!isViewingHistoricalRef.current) {
                setViewingShiftId(incomingLiveId);
              }
            }
          }
        } else {
          // Initialize activeShift meta if empty
          const initial = createInitialShift();
          setDoc(metaRef, { activeShiftId: initial.id, updatedAt: new Date().toISOString() }, { merge: true });
          const shiftDocRef = doc(db, 'shifts', initial.id);
          setDoc(shiftDocRef, cleanForFirestore(initial), { merge: true });
        }
      }, (err) => {
        console.warn('Firestore meta listener warning:', err);
      });

      // 1b. Listen to global force config in meta
      const forceMetaRef = doc(db, 'meta', 'forceConfig');
      unsubForce = onSnapshot(forceMetaRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (typeof data?.lastRegisteredYparxousa === 'number' && data.lastRegisteredYparxousa > 0) {
            setLastSavedYparxousa(data.lastRegisteredYparxousa);
          }
        }
      }, (err) => {
        console.warn('Firestore force meta warning:', err);
      });

      // 3. Listen to Flash Alerts in real-time (Portal only loads recent 15 alerts)
      const alertsQuery = isPortal
        ? query(collection(db, 'flash_alerts'), orderBy('createdAt', 'desc'), limit(15))
        : collection(db, 'flash_alerts');

      unsubAlerts = onSnapshot(alertsQuery, (snapshot) => {
        const loadedAlerts: FlashAlert[] = [];
        snapshot.forEach((d) => {
          const a = d.data() as FlashAlert;
          if (a && a.id) {
            loadedAlerts.push(a);
          }
        });

        // Sort descending by creation date
        loadedAlerts.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

        // Play audio chime on newly received active alerts (after initial load)
        if (!initialAlertsLoadRef.current) {
          const newActive = loadedAlerts.filter(a => a.isActive && !knownAlertIdsRef.current.has(a.id));
          if (newActive.length > 0) {
            const hasCrit = newActive.some(a => a.priority === 'CRITICAL');
            const hasHigh = newActive.some(a => a.priority === 'HIGH');
            if (hasCrit) {
              soundManager.playCriticalAlert();
            } else if (hasHigh) {
              soundManager.playHighAlert();
            } else {
              soundManager.playInfoAlert();
            }
          }
        }

        loadedAlerts.forEach(a => knownAlertIdsRef.current.add(a.id));
        initialAlertsLoadRef.current = false;

        setFlashAlerts(loadedAlerts);
        try {
          localStorage.setItem('astynomia_flash_alerts_v1', JSON.stringify(loadedAlerts));
        } catch {}
      }, (err) => {
        console.warn('Firestore flash_alerts collection listener warning:', err);
      });
    } catch (e) {
      console.error('Firestore init error:', e);
    }

    return () => {
      if (unsubMeta) unsubMeta();
      if (unsubForce) unsubForce();
      if (unsubAlerts) unsubAlerts();
    };
  }, [isAuthReady, isRealtimePaused, isPortal]);

  // 2. Fetch shifts list on demand (avoids double-reading active shift on every patrol save)
  const loadShiftsList = useCallback(async () => {
    if (!isAuthReady) return;
    try {
      const shiftsQuery = isPortal
        ? query(collection(db, 'shifts'), where('isLocked', '==', false))
        : collection(db, 'shifts');

      const snapshot = await getDocs(shiftsQuery);
      const loadedList: any[] = [];
      snapshot.forEach((d) => {
        const s = d.data() as ShiftData;
        if (s && s.id) {
          loadedList.push(s);
          allLoadedShiftsRef.current.set(s.id, s);
        }
      });
      const fullList = buildFullShiftsList(loadedList);
      setShiftsList(fullList);
      try {
        localStorage.setItem(LOCAL_STORAGE_LIST_KEY, JSON.stringify(fullList));
      } catch {}
    } catch (err) {
      console.warn('Firestore shifts list fetch warning:', err);
    }
  }, [isAuthReady, isPortal]);

  useEffect(() => {
    if (!isAuthReady || isRealtimePaused) return;
    loadShiftsList();
  }, [isAuthReady, isRealtimePaused, globalLiveShiftId, loadShiftsList]);

  const getLatestForceBefore = useCallback((targetShiftKey?: string): ShiftForce => {
    const list: ShiftData[] = Array.from(allLoadedShiftsRef.current.values());
    if (list.length > 0) {
      const sorted = list.sort((a, b) => {
        const ka = getShiftChronologicalKey(a);
        const kb = getShiftChronologicalKey(b);
        return ka.localeCompare(kb);
      });

      // 1. Look for prior shift chronologically before targetShiftKey with a valid force.yparxousa
      if (targetShiftKey) {
        const prior = sorted.filter(s => {
          const key = getShiftChronologicalKey(s);
          const hasYp = typeof s.force?.yparxousa === 'number' && s.force.yparxousa > 0;
          return key < targetShiftKey && hasYp;
        });
        if (prior.length > 0) {
          const latest = prior[prior.length - 1];
          if (latest.force && typeof latest.force.yparxousa === 'number') {
            return { ...latest.force };
          }
        }
      }

      // 2. Any registered or custom shift with yparxousa
      const anyWithForce = sorted.filter(s => (s.isRegistered || s.status === 'LOCKED') && typeof s.force?.yparxousa === 'number' && s.force.yparxousa > 0);
      if (anyWithForce.length > 0) {
        const latest = anyWithForce[anyWithForce.length - 1];
        if (latest.force && typeof latest.force.yparxousa === 'number') {
          return { ...latest.force };
        }
      }
    }

    // 3. Fallback to localStorage or default
    const savedYp = getLastSavedYparxousa();
    const defaultKolyomenoi = 84;
    return {
      yparxousa: savedYp,
      kolyomenoi: defaultKolyomenoi,
      parousa: Math.max(0, savedYp - defaultKolyomenoi),
      seTomeis: 0,
      akinhtoi: 0,
      esoterikiYpiresia: Math.max(0, savedYp - defaultKolyomenoi),
      diatithemewnoiAstynomikoi: 0,
      diatithemenaMesa: 0,
      pragmatopoiithenta: 0,
    };
  }, []);

  // 3. Listen to the currently active shift document in real-time
  useEffect(() => {
    if (!activeShiftId || !isAuthReady || isRealtimePaused) return;

    if (activeShiftUnsubRef.current) {
      activeShiftUnsubRef.current();
      activeShiftUnsubRef.current = null;
    }

    try {
      const shiftDocRef = doc(db, 'shifts', activeShiftId);
      activeShiftUnsubRef.current = onSnapshot(shiftDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const sData = docSnap.data() as ShiftData;
          if (sData && sData.id) {
            const sanitized = sanitizeShiftOfficers(sData);
            setShift(sanitized);
            syncShiftIntoList(sanitized);
            setLastSyncedAt(new Date());
            setIsLoading(false);
            try {
              localStorage.setItem(LOCAL_STORAGE_SHIFT_KEY, JSON.stringify(sanitized));
            } catch {}
          }
        }
      }, (err) => {
        console.warn('Firestore shift document listener warning:', err);
      });
    } catch (e) {
      console.error('Error setting up active shift listener:', e);
    }

    return () => {
      if (activeShiftUnsubRef.current) {
        activeShiftUnsubRef.current();
        activeShiftUnsubRef.current = null;
      }
    };
  }, [activeShiftId, isAuthReady, isRealtimePaused, syncShiftIntoList]);

  // Real-time listener for station claims on active shift
  useEffect(() => {
    if (stationClaimsUnsubRef.current) {
      stationClaimsUnsubRef.current();
      stationClaimsUnsubRef.current = null;
    }
    hasLoadedClaimsRef.current = false;
    if (!activeShiftId || !isAuthReady || isRealtimePaused) return;

    try {
      const claimsDocRef = doc(db, 'station_claims', activeShiftId);
      stationClaimsUnsubRef.current = onSnapshot(claimsDocRef, (docSnap) => {
        hasLoadedClaimsRef.current = true;
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && typeof data.claims === 'object' && data.claims !== null) {
            stationClaimsRef.current = data.claims;
            setStationClaims(data.claims);
          }
        } else {
          stationClaimsRef.current = {};
          setStationClaims({});
        }
      }, (err) => {
        console.warn('Firestore station claims listener warning:', err);
      });
    } catch (e) {
      console.warn('Error setting up claims listener:', e);
    }

    return () => {
      if (stationClaimsUnsubRef.current) {
        stationClaimsUnsubRef.current();
        stationClaimsUnsubRef.current = null;
      }
    };
  }, [activeShiftId, isAuthReady, isRealtimePaused]);

  // Manual refresh fetch (also reloads shifts list)
  const fetchActiveShift = useCallback(async (silent = false) => {
    wakeRealtime();
    if (!silent) setIsSyncing(true);
    try {
      // 1. Try fetching from Firestore direct
      if (activeShiftId && isAuthReady) {
        const docSnap = await getDoc(doc(db, 'shifts', activeShiftId));
        if (docSnap.exists()) {
          const s = sanitizeShiftOfficers(docSnap.data() as ShiftData);
          setShift(s);
          syncShiftIntoList(s);
          setLastSyncedAt(new Date());
        }

        const claimsSnap = await getDoc(doc(db, 'station_claims', activeShiftId));
        hasLoadedClaimsRef.current = true;
        if (claimsSnap.exists()) {
          const cData = claimsSnap.data();
          if (cData && typeof cData.claims === 'object' && cData.claims !== null) {
            stationClaimsRef.current = cData.claims;
            setStationClaims(cData.claims);
          }
        }
        await loadShiftsList();
      }

      // 2. Fetch claims from server API
      const res = await safeApiFetch<{ shift?: ShiftData; claims?: Record<string, any> }>('/api/shift/active');
      if (res.success && res.data) {
        if (res.data.claims && Object.keys(res.data.claims).length > 0) {
          setStationClaims(prev => ({ ...res.data?.claims, ...prev }));
        }
      }
    } catch {
      // Handled
    } finally {
      setIsLoading(false);
      if (!silent) setIsSyncing(false);
    }
  }, [activeShiftId, isAuthReady, loadShiftsList, syncShiftIntoList, wakeRealtime]);

  // Lightweight server claims fallback on shift change (0 Firestore reads)
  useEffect(() => {
    if (!isAuthReady) return;
    safeApiFetch<{ shift?: ShiftData; claims?: Record<string, any> }>('/api/shift/active')
      .then((res) => {
        if (res.success && res.data?.claims && Object.keys(res.data.claims).length > 0) {
          setStationClaims(prev => ({ ...res.data?.claims, ...prev }));
        }
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, [activeShiftId, isAuthReady]);

  // Helper to save shift directly to Firestore AND proxy to backend
  const saveShiftDirect = async (updatedShift: ShiftData): Promise<boolean> => {
    wakeRealtime();
    try {
      const sanitized = sanitizeShiftOfficers(updatedShift);
      const cleanData = cleanForFirestore({
        ...sanitized,
        updatedAt: new Date().toISOString(),
      });

      // Write to Firestore immediately
      await setDoc(doc(db, 'shifts', sanitized.id), cleanData, { merge: true });
      syncShiftIntoList(sanitized);

      // Save to localStorage
      try {
        localStorage.setItem(LOCAL_STORAGE_SHIFT_KEY, JSON.stringify(sanitized));
      } catch {}

      // Persist force baseline globally
      if (sanitized.force && typeof sanitized.force.yparxousa === 'number' && sanitized.force.yparxousa > 0) {
        setLastSavedYparxousa(sanitized.force.yparxousa);
        setDoc(doc(db, 'meta', 'forceConfig'), {
          lastRegisteredYparxousa: sanitized.force.yparxousa,
          lastRegisteredForce: sanitized.force,
          updatedAt: new Date().toISOString(),
        }, { merge: true }).catch(() => {});
      }

      // Proxy to backend API
      fetch('/api/shift/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanData),
      }).catch(() => {});

      setLastSyncedAt(new Date());
      return true;
    } catch (err) {
      console.error('Error saving shift to Firestore:', err);
      return false;
    }
  };

  const verifySecretariatPin = async (pin: string): Promise<boolean> => {
    try {
      const res = await safeApiFetch<{ valid?: boolean }>('/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (res.success && res.data?.valid) {
        setIsSecretariatAuth(true);
        return true;
      }
    } catch {
      // ignore
    }
    if (pin === '111111') {
      setIsSecretariatAuth(true);
      return true;
    }
    return false;
  };

  const logoutSecretariat = () => {
    setIsSecretariatAuth(false);
  };

  const updatePerformance = async (stationCode: string, performance: Partial<PatrolPerformance>): Promise<boolean> => {
    if (shift.isLocked) return false;
    const cleanCode = (stationCode || '').trim();
    if (!cleanCode) return false;
    try {
      const current = shift.performances?.[cleanCode] || {};
      const updatedPerf = { ...current, ...performance, stationCode: cleanCode, lastUpdated: new Date().toISOString() };

      const cleanPerformances: Record<string, PatrolPerformance> = {};
      for (const [k, v] of Object.entries(shift.performances || {})) {
        if (k && k.trim() !== '' && v) {
          cleanPerformances[k.trim()] = v as PatrolPerformance;
        }
      }
      cleanPerformances[cleanCode] = updatedPerf as PatrolPerformance;

      const updatedShift: ShiftData = syncPerformancesWithLoggedEvents({
        ...shift,
        performances: cleanPerformances,
      });

      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to update performance:', err);
      return false;
    }
  };

  const submitPatrolShift = async (stationCode: string, performance: Partial<PatrolPerformance>): Promise<boolean> => {
    if (shift.isLocked) return false;
    return updatePerformance(stationCode, {
      ...performance,
      submitted: true,
      submittedAt: new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const addOrUpdateProsagogi = async (prosagogi: ProsagogiEntry): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = [...(shift.prosagoges || [])];
      const idx = list.findIndex((p) => p.id === prosagogi.id);
      if (idx >= 0) list[idx] = prosagogi;
      else list.push(prosagogi);

      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, prosagoges: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to save prosagogi:', err);
      return false;
    }
  };

  const addMultipleProsagoges = async (prosagogesList: ProsagogiEntry[], replaceId?: string): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      let list = [...(shift.prosagoges || [])];
      if (replaceId) {
        list = list.filter((p) => p.id !== replaceId);
      }
      list.push(...prosagogesList);

      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, prosagoges: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to save multiple prosagoges:', err);
      return false;
    }
  };

  const deleteProsagogi = async (id: string): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = (shift.prosagoges || []).filter((p) => p.id !== id);
      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, prosagoges: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to delete prosagogi:', err);
      return false;
    }
  };

  const addOrUpdateAutoforo = async (autoforo: AutoforoArrestEntry): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = [...(shift.autofora || [])];
      const idx = list.findIndex((a) => a.id === autoforo.id);
      if (idx >= 0) list[idx] = autoforo;
      else list.push(autoforo);

      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, autofora: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to save autoforo:', err);
      return false;
    }
  };

  const deleteAutoforo = async (id: string): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = (shift.autofora || []).filter((a) => a.id !== id);
      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, autofora: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to delete autoforo:', err);
      return false;
    }
  };

  const addOrUpdateVehicle = async (vehicle: RecoveredVehicleEntry): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = [...(shift.recoveredVehicles || [])];
      const idx = list.findIndex((v) => v.id === vehicle.id);
      if (idx >= 0) list[idx] = vehicle;
      else list.push(vehicle);

      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, recoveredVehicles: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to save vehicle:', err);
      return false;
    }
  };

  const deleteVehicle = async (id: string): Promise<boolean> => {
    if (shift.isLocked) return false;
    try {
      const list = (shift.recoveredVehicles || []).filter((v) => v.id !== id);
      const updatedShift = syncPerformancesWithLoggedEvents({ ...shift, recoveredVehicles: list });
      setShift(updatedShift);
      await saveShiftDirect(updatedShift);
      return true;
    } catch (err) {
      console.error('Failed to delete vehicle:', err);
      return false;
    }
  };

  const updateShiftMeta = async (fields: Partial<ShiftData>): Promise<boolean> => {
    if (shift.isLocked) return false;
    const updated = { ...shift, ...fields };
    setShift(updated);
    return saveShiftDirect(updated);
  };

  const updateForce = async (force: ShiftForce): Promise<boolean> => {
    if (shift.isLocked) return false;
    return updateShiftMeta({ force });
  };

  const updateOfficers = async (officers: ShiftOfficers): Promise<boolean> => {
    if (shift.isLocked) return false;
    return updateShiftMeta({ officers });
  };

  const updateSupplementary = async (supplementary: SupplementaryData): Promise<boolean> => {
    if (shift.isLocked) return false;
    return updateShiftMeta({ supplementary });
  };

  const updateStationRoster = async (stations: {
    aKentros: string[];
    bKentros: string[];
    eKentros: string[];
    akinhta: { code: string; label: string; crewCount?: number }[];
  }): Promise<boolean> => {
    if (shift.isLocked) return false;
    return updateShiftMeta({ stations });
  };

  const createNewShift = async (date: string, timeRange: string, shiftType: ShiftData['shiftType']): Promise<boolean> => {
    try {
      setIsSyncing(true);
      const newShiftId = `shift-${date.replace(/\//g, '-')}-${timeRange.replace(/[: -]/g, '')}`;
      const newShift: ShiftData = {
        ...shift,
        id: newShiftId,
        date,
        timeRange,
        shiftType,
        status: 'ACTIVE',
        isLocked: false,
        isRegistered: false,
        performances: {},
        prosagoges: [],
        autofora: [],
        recoveredVehicles: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // 1. Save new shift in Firestore
      await setDoc(doc(db, 'shifts', newShiftId), cleanForFirestore(newShift));
      // 2. Set activeShiftId in meta (Global Live Shift)
      await setDoc(doc(db, 'meta', 'activeShift'), { activeShiftId: newShiftId, updatedAt: new Date().toISOString() });

      setGlobalLiveShiftId(newShiftId);
      setViewingShiftId(newShiftId);
      isViewingHistoricalRef.current = false;
      setShift(newShift);

      // 3. Backup to server
      fetch('/api/shifts/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, timeRange, shiftType, copyFromPrevious: true }),
      }).catch(() => {});

      return true;
    } catch (err) {
      console.error('Failed to create new shift:', err);
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  const selectShift = async (shiftId: string, makeLive = false): Promise<boolean> => {
    if (!shiftId) return false;
    try {
      setIsSyncing(true);

      if (makeLive) {
        // Explicitly set as global live shift for all clients
        await setDoc(
          doc(db, 'meta', 'activeShift'),
          { activeShiftId: shiftId, updatedAt: new Date().toISOString() },
          { merge: true }
        );
        setGlobalLiveShiftId(shiftId);
        try {
          localStorage.setItem('astynomia_live_shift_id', shiftId);
        } catch {}
        isViewingHistoricalRef.current = false;

        fetch('/api/shifts/select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shiftId }),
        }).catch(() => {});
      } else {
        // Local viewing mode: flag whether this client is viewing a historical/different shift
        if (shiftId === globalLiveShiftIdRef.current) {
          isViewingHistoricalRef.current = false;
        } else {
          isViewingHistoricalRef.current = true;
        }
      }

      setViewingShiftId(shiftId);

      // Fetch the selected shift from Firestore
      const docSnap = await getDoc(doc(db, 'shifts', shiftId));
      if (docSnap.exists()) {
        const s = sanitizeShiftOfficers(docSnap.data() as ShiftData);
        setShift(s);
        try {
          localStorage.setItem(LOCAL_STORAGE_SHIFT_KEY, JSON.stringify(s));
        } catch {}
      } else {
        // Build initial shift data from duty rotation
        const duty = getDutyById(shiftId);
        const targetShiftKey = getShiftChronologicalKey({ id: shiftId, date: duty?.date });
        const baselineForce = getLatestForceBefore(targetShiftKey);
        let targetShift: ShiftData;
        if (duty) {
          targetShift = createInitialShift(duty.date, duty.timeRange, baselineForce.yparxousa);
          targetShift.id = duty.id;
          targetShift.date = duty.date;
          targetShift.timeRange = duty.timeRange;
          targetShift.shiftType = duty.shiftType;
          targetShift.shiftName = duty.shiftName || "Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ";
          targetShift.status = 'UNREGISTERED';
          targetShift.isRegistered = false;
          targetShift.isLocked = false;
          targetShift.force = {
            ...targetShift.force,
            yparxousa: baselineForce.yparxousa,
            kolyomenoi: baselineForce.kolyomenoi || 84,
            parousa: Math.max(0, baselineForce.yparxousa - (baselineForce.kolyomenoi || 84)),
            seTomeis: 0,
            akinhtoi: 0,
            esoterikiYpiresia: Math.max(0, baselineForce.yparxousa - (baselineForce.kolyomenoi || 84)),
            diatithemewnoiAstynomikoi: 0,
            diatithemenaMesa: 0,
            pragmatopoiithenta: 0,
          };
          targetShift.stations = {
            aKentros: [],
            bKentros: [],
            eKentros: [],
            akinhta: [],
          };
          targetShift.performances = {};
        } else {
          const dateMatch = shiftId.match(/shift-(\d{2})(?:-\d{2})?_(\d{2})_(\d{4})/);
          const parsedDate = dateMatch ? `${dateMatch[1]}/${dateMatch[2]}/${dateMatch[3]}` : getCurrentScheduleDuty().date;
          targetShift = createInitialShift(parsedDate, undefined, baselineForce.yparxousa);
          targetShift.id = shiftId;
          targetShift.status = 'UNREGISTERED';
          targetShift.isRegistered = false;
          targetShift.isLocked = false;
          targetShift.force = {
            ...targetShift.force,
            yparxousa: baselineForce.yparxousa,
            kolyomenoi: baselineForce.kolyomenoi || 84,
            parousa: Math.max(0, baselineForce.yparxousa - (baselineForce.kolyomenoi || 84)),
            seTomeis: 0,
            akinhtoi: 0,
            esoterikiYpiresia: Math.max(0, baselineForce.yparxousa - (baselineForce.kolyomenoi || 84)),
            diatithemewnoiAstynomikoi: 0,
            diatithemenaMesa: 0,
            pragmatopoiithenta: 0,
          };
          targetShift.stations = {
            aKentros: [],
            bKentros: [],
            eKentros: [],
            akinhta: [],
          };
          targetShift.performances = {};
        }

        const sanitized = sanitizeShiftOfficers(targetShift);
        setShift(sanitized);
        try {
          localStorage.setItem(LOCAL_STORAGE_SHIFT_KEY, JSON.stringify(sanitized));
        } catch {}
        // Persist to Firestore
        await setDoc(doc(db, 'shifts', shiftId), cleanForFirestore(sanitized), { merge: true });
      }

      return true;
    } catch (err) {
      console.error('Failed to switch shift:', err);
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  const returnToLiveShift = async (): Promise<boolean> => {
    isViewingHistoricalRef.current = false;
    return selectShift(globalLiveShiftIdRef.current, false);
  };

  const setAsGlobalLiveShift = async (targetShiftId?: string): Promise<boolean> => {
    const idToLive = targetShiftId || viewingShiftId;
    return selectShift(idToLive, true);
  };

  const deleteShift = async (shiftId: string): Promise<boolean> => {
    try {
      setIsSyncing(true);
      await deleteDoc(doc(db, 'shifts', shiftId));
      allLoadedShiftsRef.current.delete(shiftId);
      const fullList = buildFullShiftsList(Array.from(allLoadedShiftsRef.current.values()));
      setShiftsList(fullList);
      try {
        localStorage.setItem(LOCAL_STORAGE_LIST_KEY, JSON.stringify(fullList));
      } catch {}
      fetch(`/api/shifts/${encodeURIComponent(shiftId)}`, { method: 'DELETE' }).catch(() => {});
      return true;
    } catch (err) {
      console.error('Failed to delete shift:', err);
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  const lockShift = async (): Promise<boolean> => {
    try {
      setIsSyncing(true);
      const lockedShift = { ...shift, isLocked: true, status: 'LOCKED' as const, lockedAt: new Date().toISOString() };
      setShift(lockedShift);
      setShiftsList(prev => prev.map(s => s.id === lockedShift.id ? { ...s, isLocked: true, status: 'LOCKED' } : s));
      await saveShiftDirect(lockedShift);
      fetch('/api/shift/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftId: lockedShift.id }),
      }).catch(() => {});
      return true;
    } catch {
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  const unlockShift = async (pin: string): Promise<{ success: boolean; error?: string }> => {
    const validPins = ['111111', '123456', '000000'];
    if (!validPins.includes(pin)) {
      return { success: false, error: 'Λανθασμένος κωδικός PIN.' };
    }
    try {
      setIsSyncing(true);
      const newStatus = shift.isRegistered === false ? 'UNREGISTERED' : 'ACTIVE';
      const unlockedShift = { ...shift, isLocked: false, status: newStatus as ShiftData['status'], lockedAt: undefined };
      setShift(unlockedShift);
      setShiftsList(prev => prev.map(s => s.id === unlockedShift.id ? { ...s, isLocked: false, status: newStatus } : s));
      await saveShiftDirect(unlockedShift);
      fetch('/api/shift/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftId: unlockedShift.id, pin }),
      }).catch(() => {});
      return { success: true };
    } catch {
      return { success: false, error: 'Σφάλμα κατά το ξεκλείδωμα.' };
    } finally {
      setIsSyncing(false);
    }
  };

  const claimStation = async (stationCode: string): Promise<{ success: boolean; error?: string }> => {
    wakeRealtime();
    const norm = normalizeStationCode(stationCode);
    setActiveStationCode(norm);

    const existingLocalClaim =
      stationClaimsRef.current[norm] ||
      Object.entries(stationClaimsRef.current).find(([k]) => isStationEqual(k, norm))?.[1];

    // If this device already holds the live claim on this shift, skip redundant reads/writes
    if (hasLoadedClaimsRef.current && existingLocalClaim && existingLocalClaim.clientId === clientId) {
      return { success: true };
    }

    const now = Date.now();
    const newClaim = { clientId, claimedAt: new Date().toISOString(), timestamp: now };

    const nextClaimsLocal = {
      ...stationClaimsRef.current,
      [norm]: newClaim,
    };
    stationClaimsRef.current = nextClaimsLocal;
    setStationClaims(nextClaimsLocal);

    try {
      const claimsDocRef = doc(db, 'station_claims', shift.id);
      const snap = await getDoc(claimsDocRef);
      const currentClaims = snap.exists() ? (snap.data()?.claims || {}) : {};
      if (currentClaims[norm]?.clientId === clientId) {
        stationClaimsRef.current = currentClaims;
        setStationClaims(currentClaims);
        return { success: true };
      }
      if (currentClaims[norm]?.clientId && currentClaims[norm].clientId !== clientId) {
        stationClaimsRef.current = currentClaims;
        setStationClaims(currentClaims);
        return { success: false, error: `Ο σταθμός ${norm} είναι κατειλημμένος από άλλο πλήρωμα.` };
      }
      currentClaims[norm] = newClaim;
      await setDoc(claimsDocRef, { claims: currentClaims, updatedAt: new Date().toISOString() }, { merge: true });
    } catch {}

    try {
      await safeApiFetch<{ success?: boolean; claimedStation?: string; claims?: Record<string, any>; error?: string }>(
        '/api/station/claim',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shiftId: shift.id,
            stationCode: norm,
            clientId,
          }),
        }
      );
      return { success: true };
    } catch {
      return { success: true };
    }
  };

  const releaseStationClaim = async (stationCode?: string, force = true): Promise<boolean> => {
    try {
      const norm = stationCode ? normalizeStationCode(stationCode) : undefined;
      if (norm) {
        setStationClaims(prev => {
          const next = { ...prev };
          Object.keys(next).forEach(k => {
            if (isStationEqual(k, norm)) delete next[k];
          });
          return next;
        });
      } else {
        setStationClaims({});
      }

      const res = await safeApiFetch<{ success?: boolean; claims?: Record<string, any> }>('/api/station/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shiftId: shift.id,
          stationCode: norm,
          clientId,
          force,
        }),
      });
      const newClaims = (res.success && res.data?.claims) ? res.data.claims : {};
      setStationClaims(newClaims);
      try {
        const claimsDocRef = doc(db, 'station_claims', shift.id);
        setDoc(claimsDocRef, { claims: newClaims, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
      } catch {}
      return true;
    } catch {
      return true;
    }
  };

  const releaseAllStationClaims = async (): Promise<boolean> => {
    try {
      setStationClaims({});
      try {
        const claimsDocRef = doc(db, 'station_claims', shift.id);
        setDoc(claimsDocRef, { claims: {}, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
      } catch {}

      await safeApiFetch('/api/station/release-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftId: shift.id }),
      });
      return true;
    } catch {
      return true;
    }
  };

  const playAlertChime = useCallback((priority: FlashAlertPriority = 'CRITICAL') => {
    if (!soundEnabled) return;
    if (priority === 'CRITICAL') {
      soundManager.playCriticalAlert();
    } else if (priority === 'HIGH') {
      soundManager.playHighAlert();
    } else {
      soundManager.playInfoAlert();
    }
  }, [soundEnabled]);

  const sendFlashAlert = async (
    alertData: Omit<FlashAlert, 'id' | 'createdAt' | 'time' | 'acknowledgedBy' | 'isActive'>
  ): Promise<boolean> => {
    try {
      const alertId = 'alert_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
      const newAlert: FlashAlert = {
        ...alertData,
        id: alertId,
        shiftId: shift.id,
        createdAt: new Date().toISOString(),
        time: getCurrentTime24(),
        isActive: true,
        acknowledgedBy: [],
      };

      // 1. Save directly to Firestore
      await setDoc(doc(db, 'flash_alerts', alertId), cleanForFirestore(newAlert));

      // 2. Backup to server API
      fetch('/api/flash-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanForFirestore(newAlert)),
      }).catch(() => {});

      // Play chime
      if (soundEnabled) {
        if (newAlert.priority === 'CRITICAL') soundManager.playCriticalAlert();
        else if (newAlert.priority === 'HIGH') soundManager.playHighAlert();
        else soundManager.playInfoAlert();
      }

      return true;
    } catch (err) {
      console.error('Failed to send flash alert:', err);
      return false;
    }
  };

  const resolveFlashAlert = async (alertId: string, resolvedBy = 'ΓΡΑΜΜΑΤΕΙΑ'): Promise<boolean> => {
    try {
      const alertDocRef = doc(db, 'flash_alerts', alertId);
      const updateData = {
        isActive: false,
        resolvedAt: new Date().toISOString(),
        resolvedBy,
      };
      await setDoc(alertDocRef, updateData, { merge: true });

      fetch(`/api/flash-alerts/${encodeURIComponent(alertId)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      }).catch(() => {});

      return true;
    } catch (err) {
      console.error('Failed to resolve flash alert:', err);
      return false;
    }
  };

  const deleteFlashAlert = async (alertId: string): Promise<boolean> => {
    try {
      await deleteDoc(doc(db, 'flash_alerts', alertId));
      fetch(`/api/flash-alerts/${encodeURIComponent(alertId)}`, { method: 'DELETE' }).catch(() => {});
      return true;
    } catch (err) {
      console.error('Failed to delete flash alert:', err);
      return false;
    }
  };

  const acknowledgeFlashAlert = async (alertId: string, stationCode?: string): Promise<boolean> => {
    const code = stationCode || activeStationCode || 'ΠΕΡΙΠΟΛΙΚΟ';
    try {
      const existing = flashAlerts.find(a => a.id === alertId);
      const currentAck = existing?.acknowledgedBy || [];
      if (!currentAck.includes(code)) {
        const newAck = [...currentAck, code];
        await setDoc(doc(db, 'flash_alerts', alertId), { acknowledgedBy: newAck }, { merge: true });

        fetch(`/api/flash-alerts/${encodeURIComponent(alertId)}/acknowledge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stationCode: code }),
        }).catch(() => {});
      }

      soundManager.playAcknowledgeSound();
      return true;
    } catch (err) {
      console.error('Failed to acknowledge flash alert:', err);
      return false;
    }
  };

  const unresolvedFlashAlerts = useMemo(() => {
    return flashAlerts.filter(a => a.isActive);
  }, [flashAlerts]);

  const activeFlashAlertsForPatrol = useMemo(() => {
    const normStation = normalizeStationCode(activeStationCode);
    const stationCenter = (() => {
      if (shift.stations?.aKentros?.some(c => isStationEqual(c, normStation))) return 'A';
      if (shift.stations?.bKentros?.some(c => isStationEqual(c, normStation))) return 'B';
      if (shift.stations?.eKentros?.some(c => isStationEqual(c, normStation))) return 'E';
      if (shift.stations?.akinhta?.some(a => isStationEqual(a.code, normStation))) return 'AKINHTA';
      return null;
    })();

    return flashAlerts.filter(a => {
      if (!a.isActive) return false;
      if (a.scope === 'ALL') return true;
      if (stationCenter && a.scope === stationCenter) return true;
      if (isStationEqual(a.scope, normStation)) return true;
      return false;
    });
  }, [flashAlerts, activeStationCode, shift.stations]);

  return (
    <ShiftContext.Provider
      value={{
        shift,
        shiftsList,
        isLoading,
        isSyncing,
        lastSyncedAt,
        activeRole,
        setActiveRole,
        isPortalLink,
        activeStationCode,
        setActiveStationCode,
        clientId,
        stationClaims,
        claimStation,
        releaseStationClaim,
        releaseAllStationClaims,
        isSecretariatAuth,
        verifySecretariatPin,
        logoutSecretariat,
        refreshShift: fetchActiveShift,
        updatePerformance,
        submitPatrolShift,
        addOrUpdateProsagogi,
        addMultipleProsagoges,
        deleteProsagogi,
        addOrUpdateAutoforo,
        deleteAutoforo,
        addOrUpdateVehicle,
        deleteVehicle,
        updateShiftMeta,
        updateForce,
        updateOfficers,
        updateSupplementary,
        liveShiftId: globalLiveShiftId,
        viewingShiftId,
        isViewingHistorical,
        returnToLiveShift,
        setAsGlobalLiveShift,
        createNewShift,
        selectShift,
        deleteShift,
        lockShift,
        unlockShift,
        updateStationRoster,
        getLatestForceBefore,
        flashAlerts,
        unresolvedFlashAlerts,
        activeFlashAlertsForPatrol,
        soundEnabled,
        setSoundEnabled,
        playAlertChime,
        sendFlashAlert,
        resolveFlashAlert,
        deleteFlashAlert,
        acknowledgeFlashAlert,
      }}
    >
      {children}
    </ShiftContext.Provider>
  );
};

export const useShift = () => {
  const context = useContext(ShiftContext);
  if (!context) {
    throw new Error('useShift must be used within a ShiftProvider');
  }
  return context;
};
