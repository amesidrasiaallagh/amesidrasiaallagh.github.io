import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useShift } from '../../context/ShiftContext';
import { PatrolPerformance, ProsagogiEntry, AutoforoArrestEntry, RecoveredVehicleEntry, ArresteePerson } from '../../types';
import { 
  POLICE_DEPARTMENTS, 
  OFFICIAL_AUTOFORO_CATEGORIES, 
  OfficialAutoforoCategory, 
  detectAutoforoPerformanceCategory,
  getAutoforoEntryCategoryCounts,
  mergeOffenseReasonSegment,
  AutoforoPerformanceCategoryKey
} from '../../data/defaultData';
import { normalizeStationCode, isStationEqual, getCurrentTime24, formatTo24Hour } from '../../utils/textUtils';
import { TimeInput24 } from '../Common/TimeInput24';
import { DepartmentSelector } from '../Common/DepartmentSelector';
import {
  AutoforoSpecializedFields,
  formatWeaponReason,
  formatDrugReason,
  formatRobberyReason,
  formatTheftReason,
} from '../Common/AutoforoSpecializedFields';
import {
  Radio,
  ShieldAlert,
  ClipboardList,
  Car,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Minus,
  Clock,
  MapPin,
  Send,
  Lock,
  ChevronRight,
  Info,
  Phone,
  PhoneCall,
  Pencil,
  Trash2,
  Sparkles,
} from 'lucide-react';

const COMMON_NATIONALITIES = [
  'ΕΛΛΗΝΙΚΗ',
  'ΑΛΒΑΝΙΚΗ',
  'ΠΑΚΙΣΤΑΝΙΚΗ',
  'ΑΛΓΕΡΙΝΗ',
  'ΣΥΡΙΑΚΗ',
  'ΑΦΓΑΝΙΚΗ',
  'ΓΕΩΡΓΙΑΝΗ',
  'ΡΟΥΜΑΝΙΚΗ',
  'ΒΟΥΛΓΑΡΙΚΗ',
  'ΜΑΡΟΚΙΝΗ',
];

export const PatrolPortal: React.FC = () => {
  const {
    shift,
    shiftsList,
    selectShift,
    activeStationCode,
    setActiveStationCode,
    clientId,
    stationClaims,
    claimStation,
    releaseStationClaim,
    submitPatrolShift,
    updatePerformance,
    addOrUpdateProsagogi,
    addMultipleProsagoges,
    deleteProsagogi,
    addOrUpdateAutoforo,
    deleteAutoforo,
    addOrUpdateVehicle,
    deleteVehicle,
  } = useShift();

  const [activeModal, setActiveModal] = useState<
    'NONE' | 'NEW_PROSAGOGI' | 'NEW_AUTOFORO' | 'NEW_VEHICLE' | 'SUBMIT_PERFORMANCE'
  >('NONE');
  const [editingProsagogiId, setEditingProsagogiId] = useState<string | null>(null);
  const [editingAutoforoId, setEditingAutoforoId] = useState<string | null>(null);
  const [appendOffenseIdx, setAppendOffenseIdx] = useState<number | null>(null);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);

  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Helper to find claim for station regardless of Greek/Latin A/B encoding
  const getStationClaim = (code: string) => {
    if (!stationClaims) return undefined;
    if (stationClaims[code]) return stationClaims[code];
    const key = Object.keys(stationClaims).find(k => isStationEqual(k, code));
    return key ? stationClaims[key] : undefined;
  };

  // Combine only registered stations for the current shift (deduplicated and normalized)
  const allStations = useMemo(() => {
    return Array.from(
      new Set([
        ...(shift.stations?.aKentros || []).map(normalizeStationCode),
        ...(shift.stations?.bKentros || []).map(normalizeStationCode),
        ...(shift.stations?.eKentros || []).map(normalizeStationCode),
        ...(shift.stations?.akinhta?.map(a => normalizeStationCode(a.code)) || []),
      ])
    ).filter(code => code && code.trim() !== '');
  }, [
    shift.stations?.aKentros,
    shift.stations?.bKentros,
    shift.stations?.eKentros,
    shift.stations?.akinhta,
  ]);

  // Normalized active station code
  const normActiveStationCode = normalizeStationCode(activeStationCode);
  const perfKey = Object.keys(shift.performances || {}).find(k => isStationEqual(k, normActiveStationCode)) || normActiveStationCode;

  // Current station's performance and logs
  const currentPerf = shift.performances[perfKey] || {
    stationCode: normActiveStationCode,
    center: 'A',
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

  const myProsagoges = shift.prosagoges.filter(p => isStationEqual(p.stationCode, normActiveStationCode));
  const myAutofora = shift.autofora.filter(a => isStationEqual(a.stationCode, normActiveStationCode) || normalizeStationCode(a.stationCode).startsWith(normActiveStationCode));
  const myVehicles = shift.recoveredVehicles.filter(v => isStationEqual(v.stationCode, normActiveStationCode));

  // Helper to identify if an entry belongs to a previous shift (γαλάζιο / προηγούμενη βάρδια)
  const isPreviousShiftEntry = (item: { isPreviousShift?: boolean; shiftDate?: string; time?: string }) => {
    return Boolean(item.isPreviousShift || item.shiftDate || (item.time && item.time.includes('/')));
  };

  // Performance calculations strictly EXCLUDE previous shift entries
  const currentShiftProsagoges = myProsagoges.filter(p => !(p as any).isPreviousShift);
  const currentShiftAutofora = myAutofora.filter(a => !isPreviousShiftEntry(a));
  const currentShiftVehicles = myVehicles.filter(v => !isPreviousShiftEntry(v));

  const loggedImedapoiProsagoges = currentShiftProsagoges
    .filter(p => p.category === 'ΗΜΕΔΑΠΟΣ')
    .reduce((sum, p) => sum + p.count, 0);
  const loggedAllodapoiProsagoges = currentShiftProsagoges
    .filter(p => p.category === 'ΑΛΛΟΔΑΠΟΣ')
    .reduce((sum, p) => sum + p.count, 0);
  const totalLoggedProsagoges = loggedImedapoiProsagoges + loggedAllodapoiProsagoges;

  // Categorize autofora into the 6 official performance categories using strict severity ranking
  const {
    loggedSyllipseisListia,
    loggedSyllipseisArpagiTsantas,
    loggedSyllipseisOpla,
    loggedSyllipseisNarkotika,
    loggedSyllipseisKlopesDiarrixeis,
    loggedSyllipseisLoipaAdikimata,
  } = useMemo(() => {
    let listia = 0;
    let arpagi = 0;
    let opla = 0;
    let klopes = 0;
    let nark = 0;
    let loipa = 0;
    currentShiftAutofora.forEach(a => {
      const counts = getAutoforoEntryCategoryCounts(a);
      listia += counts.syllipseisListia;
      arpagi += counts.syllipseisArpagiTsantas;
      opla += counts.syllipseisOpla;
      klopes += counts.syllipseisKlopesDiarrixeis;
      nark += counts.syllipseisNarkotika;
      loipa += counts.syllipseisLoipaAdikimata;
    });
    return {
      loggedSyllipseisListia: listia,
      loggedSyllipseisArpagiTsantas: arpagi,
      loggedSyllipseisOpla: opla,
      loggedSyllipseisNarkotika: nark,
      loggedSyllipseisKlopesDiarrixeis: klopes,
      loggedSyllipseisLoipaAdikimata: loipa,
    };
  }, [currentShiftAutofora]);

  const totalLoggedAutoforaArrests = 
    loggedSyllipseisListia +
    loggedSyllipseisArpagiTsantas +
    loggedSyllipseisOpla +
    loggedSyllipseisNarkotika +
    loggedSyllipseisKlopesDiarrixeis +
    loggedSyllipseisLoipaAdikimata;

  // Auto-calculated Vehicle Recoveries for Performance
  const isCarType = (type: string) => {
    const t = (type || '').toUpperCase();
    return t.includes('ΑΥΤΟΚΙΝΗΤΟ') || t.includes('Ι.Χ.') || t.includes('ΙΧΕ') || t.includes('Φ/Γ') || t.includes('ΦΟΡΤΗΓΟ') || t.includes('ΙΧΦ');
  };
  const loggedAftokinitaCount = currentShiftVehicles.filter(v => isCarType(v.vehicleType) || v.vehicleType === 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.').length;
  const loggedDikyKlaCount = currentShiftVehicles.filter(v => !isCarType(v.vehicleType) || v.vehicleType === 'ΔΙΚΥΚΛΟ' || (v.vehicleType && v.vehicleType.includes('Δ/Κ'))).length;
  const totalLoggedVehicles = loggedAftokinitaCount + loggedDikyKlaCount;

  // Performance Form State (with auto-sync with logged prosagoges, autofora, and vehicles)
  const [perfForm, setPerfForm] = useState<PatrolPerformance>(() => ({
    ...currentPerf,
    elegxoiAtomonImedapoi: Math.max(Number(currentPerf.elegxoiAtomonImedapoi) || 0, loggedImedapoiProsagoges),
    elegxoiAtomonAllodapoi: Math.max(Number(currentPerf.elegxoiAtomonAllodapoi) || 0, loggedAllodapoiProsagoges),
    prosagogesImedapoi: loggedImedapoiProsagoges,
    prosagogesAllodapoi: loggedAllodapoiProsagoges,
    syllipseisListia: loggedSyllipseisListia,
    syllipseisArpagiTsantas: loggedSyllipseisArpagiTsantas,
    syllipseisOpla: loggedSyllipseisOpla,
    syllipseisNarkotika: loggedSyllipseisNarkotika,
    syllipseisKlopesDiarrixeis: loggedSyllipseisKlopesDiarrixeis,
    syllipseisLoipaAdikimata: loggedSyllipseisLoipaAdikimata,
    anevreseisAftokinita: loggedAftokinitaCount,
    anevreseisDikyKla: loggedDikyKlaCount,
  }));

  // Re-sync perfForm whenever shift.id, activeStationCode, or logged events change
  useEffect(() => {
    setPerfForm({
      ...currentPerf,
      stationCode: normActiveStationCode,
      elegxoiAtomonImedapoi: Math.max(Number(currentPerf.elegxoiAtomonImedapoi) || 0, loggedImedapoiProsagoges),
      elegxoiAtomonAllodapoi: Math.max(Number(currentPerf.elegxoiAtomonAllodapoi) || 0, loggedAllodapoiProsagoges),
      prosagogesImedapoi: loggedImedapoiProsagoges,
      prosagogesAllodapoi: loggedAllodapoiProsagoges,
      syllipseisListia: loggedSyllipseisListia,
      syllipseisArpagiTsantas: loggedSyllipseisArpagiTsantas,
      syllipseisOpla: loggedSyllipseisOpla,
      syllipseisNarkotika: loggedSyllipseisNarkotika,
      syllipseisKlopesDiarrixeis: loggedSyllipseisKlopesDiarrixeis,
      syllipseisLoipaAdikimata: loggedSyllipseisLoipaAdikimata,
      anevreseisAftokinita: loggedAftokinitaCount,
      anevreseisDikyKla: loggedDikyKlaCount,
    });
  }, [
    shift.id,
    normActiveStationCode,
    loggedImedapoiProsagoges,
    loggedAllodapoiProsagoges,
    loggedSyllipseisListia,
    loggedSyllipseisArpagiTsantas,
    loggedSyllipseisOpla,
    loggedSyllipseisNarkotika,
    loggedSyllipseisKlopesDiarrixeis,
    loggedSyllipseisLoipaAdikimata,
    loggedAftokinitaCount,
    loggedDikyKlaCount,
    JSON.stringify(shift.performances[perfKey] || {}),
  ]);

  // Empty form generator helpers so inputs are always completely blank on new entry
  const createEmptyProsagogiForm = () => ({
    time: getCurrentTime24(),
    department: '',
    count: 1,
    persons: [
      {
        nationality: '',
        category: 'ΗΜΕΔΑΠΟΣ' as 'ΗΜΕΔΑΠΟΣ' | 'ΑΛΛΟΔΑΠΟΣ',
        remarks: '',
      },
    ],
    category: 'ΗΜΕΔΑΠΟΣ' as 'ΗΜΕΔΑΠΟΣ' | 'ΑΛΛΟΔΑΠΟΣ',
    nationality: '',
    remarks: '',
    isAutoforo: false,
  });

  const createEmptyAutoforoForm = () => ({
    time: getCurrentTime24(),
    location: '',
    competentDepartment: '',
    offenseCategory: '',
    offenseTitle: '',
    arrestCount: 1,
    weaponType: '',
    knifeLength: '',
    drugType: '',
    drugQuantity: '',
    arrestees: [
      {
        fullName: '',
        lastName: '',
        firstName: '',
        fatherName: '',
        birthYear: '',
        birthPlace: '',
        nationality: '',
        detailsReason: '',
        weaponType: '',
        knifeLength: '',
        drugType: '',
        drugQuantity: '',
      },
    ],
  });

  const createEmptyVehicleForm = () => ({
    time: getCurrentTime24(),
    street: '',
    competentDepartment: '',
    locationAndDept: '',
    plateAndDetails: '',
    vehicleType: 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.' as any,
    recoveryMethod: 'ΠΕΡΙΠΟΛΙΑ - ΕΛΕΓΧΟΣ' as any,
  });

  // Prosagogi Form State
  const [prosagogiForm, setProsagogiForm] = useState(createEmptyProsagogiForm);

  // Autoforo Form State
  const [autoforoForm, setAutoforoForm] = useState(createEmptyAutoforoForm);

  // Vehicle Form State
  const [vehicleForm, setVehicleForm] = useState(createEmptyVehicleForm);

  const handleStationChange = async (code: string) => {
    setClaimError(null);
    const norm = normalizeStationCode(code);
    const existing = getStationClaim(norm);
    if (existing && existing.clientId !== clientId) {
      setClaimError(`Ο σταθμός ${norm} είναι κατειλημμένος από άλλο πλήρωμα και δεν μπορεί να επιλεγεί.`);
      return;
    }
    setActiveStationCode(norm);
    const res = await claimStation(norm);
    if (!res.success && res.error) {
      setClaimError(res.error);
    }
    const pKey = Object.keys(shift.performances || {}).find(k => isStationEqual(k, norm)) || norm;
    const perf = shift.performances[pKey] || currentPerf;
    const pImed = shift.prosagoges.filter(p => isStationEqual(p.stationCode, norm) && !(p as any).isPreviousShift && p.category === 'ΗΜΕΔΑΠΟΣ').reduce((s, p) => s + p.count, 0);
    const pAllod = shift.prosagoges.filter(p => isStationEqual(p.stationCode, norm) && !(p as any).isPreviousShift && p.category === 'ΑΛΛΟΔΑΠΟΣ').reduce((s, p) => s + p.count, 0);
    
    // Auto counts for station (strictly excluding previous shift entries)
    const stAutofora = shift.autofora.filter(a => (isStationEqual(a.stationCode, norm) || normalizeStationCode(a.stationCode).startsWith(norm)) && !isPreviousShiftEntry(a));
    const stVehicles = shift.recoveredVehicles.filter(v => isStationEqual(v.stationCode, norm) && !isPreviousShiftEntry(v));
    
    let sListia = 0, sArpagi = 0, sOpla = 0, sNark = 0, sKlopes = 0, sLoipa = 0;
    stAutofora.forEach(a => {
      const counts = getAutoforoEntryCategoryCounts(a);
      sListia += counts.syllipseisListia;
      sArpagi += counts.syllipseisArpagiTsantas;
      sOpla += counts.syllipseisOpla;
      sNark += counts.syllipseisNarkotika;
      sKlopes += counts.syllipseisKlopesDiarrixeis;
      sLoipa += counts.syllipseisLoipaAdikimata;
    });
    const vCars = stVehicles.filter(v => isCarType(v.vehicleType)).length;
    const vMotos = stVehicles.filter(v => !isCarType(v.vehicleType)).length;

    setPerfForm({
      ...perf,
      elegxoiAtomonImedapoi: Math.max(Number(perf.elegxoiAtomonImedapoi) || 0, pImed),
      elegxoiAtomonAllodapoi: Math.max(Number(perf.elegxoiAtomonAllodapoi) || 0, pAllod),
      prosagogesImedapoi: pImed,
      prosagogesAllodapoi: pAllod,
      syllipseisListia: perf.syllipseisListia !== undefined ? perf.syllipseisListia : sListia,
      syllipseisArpagiTsantas: perf.syllipseisArpagiTsantas !== undefined ? perf.syllipseisArpagiTsantas : sArpagi,
      syllipseisOpla: perf.syllipseisOpla !== undefined ? perf.syllipseisOpla : sOpla,
      syllipseisNarkotika: perf.syllipseisNarkotika !== undefined ? perf.syllipseisNarkotika : sNark,
      syllipseisKlopesDiarrixeis: perf.syllipseisKlopesDiarrixeis !== undefined ? perf.syllipseisKlopesDiarrixeis : sKlopes,
      syllipseisLoipaAdikimata: perf.syllipseisLoipaAdikimata !== undefined ? perf.syllipseisLoipaAdikimata : sLoipa,
      anevreseisAftokinita: perf.anevreseisAftokinita !== undefined ? perf.anevreseisAftokinita : vCars,
      anevreseisDikyKla: perf.anevreseisDikyKla !== undefined ? perf.anevreseisDikyKla : vMotos,
    });
  };

  const isProsagogiTimeValid = Boolean(prosagogiForm.time && prosagogiForm.time.trim().length > 0);
  const isProsagogiDeptValid = Boolean(prosagogiForm.department && prosagogiForm.department.trim().length > 0);
  const isProsagogiCountValid = Boolean(prosagogiForm.count && Number(prosagogiForm.count) >= 1);
  const isProsagogiNatValid =
    prosagogiForm.count === 1
      ? Boolean(prosagogiForm.persons?.[0]?.nationality?.trim() || prosagogiForm.nationality?.trim())
      : Boolean(
          prosagogiForm.persons &&
          prosagogiForm.persons.length === prosagogiForm.count &&
          prosagogiForm.persons.every(p => p.nationality && p.nationality.trim().length > 0)
        );
  const isProsagogiFormValid = isProsagogiTimeValid && isProsagogiDeptValid && isProsagogiCountValid && isProsagogiNatValid;

  const handleProsagogiCountChange = (newCount: number) => {
    const validCount = Math.max(1, Math.min(10, newCount || 1));
    const currentPersons = [...(prosagogiForm.persons || [])];
    while (currentPersons.length < validCount) {
      currentPersons.push({
        nationality: '',
        category: 'ΗΜΕΔΑΠΟΣ',
        remarks: '',
      });
    }
    if (currentPersons.length > validCount) {
      currentPersons.splice(validCount);
    }
    setProsagogiForm(prev => ({
      ...prev,
      count: validCount,
      persons: currentPersons,
      nationality: currentPersons[0]?.nationality || prev.nationality || '',
    }));
  };

  const handleProsagogiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isProsagogiFormValid) {
      return;
    }

    const cleanTime = formatTo24Hour(prosagogiForm.time);
    const existing = editingProsagogiId ? shift.prosagoges.find(p => p.id === editingProsagogiId) : null;
    const baseStation = existing ? existing.stationCode : activeStationCode;
    const baseCenter = existing ? existing.center : 'A';
    const dept = prosagogiForm.department.trim();
    const isAuto = prosagogiForm.isAutoforo;
    const nowIso = existing?.createdAt || new Date().toISOString();

    const isAllodNat = (nat: string) => nat && !nat.includes('ΕΛΛ') && nat !== 'ΗΜΕΔΑΠΟΣ' && nat !== 'ΕΛΛΗΝΑΣ' && nat !== 'ΕΛΛΗΝΙΔΑ';

    const persons = (prosagogiForm.persons && prosagogiForm.persons.length > 0)
      ? prosagogiForm.persons
      : [{ nationality: prosagogiForm.nationality || '', category: (prosagogiForm.category || 'ΗΜΕΔΑΠΟΣ') as any, remarks: prosagogiForm.remarks || '' }];

    if (persons.length === 1) {
      const p = persons[0];
      const nat = (p.nationality || prosagogiForm.nationality || '').trim().toUpperCase() || 'ΕΛΛΗΝΙΚΗ';
      const isAllod = isAllodNat(nat);
      const entryToSave: ProsagogiEntry = {
        id: editingProsagogiId || `p-${Date.now()}`,
        time: cleanTime,
        stationCode: baseStation,
        center: baseCenter,
        department: dept,
        count: 1,
        category: isAllod ? 'ΑΛΛΟΔΑΠΟΣ' : 'ΗΜΕΔΑΠΟΣ',
        nationality: nat,
        remarks: p.remarks || prosagogiForm.remarks || '',
        isAutoforo: isAuto,
        createdAt: nowIso,
      };
      await addOrUpdateProsagogi(entryToSave);
    } else {
      // Multiple persons -> Group by nationality maintaining entry order
      const groupedOrder: string[] = [];
      const groupedByNat: { [natKey: string]: { count: number; nationality: string; remarksList: string[] } } = {};

      persons.forEach(p => {
        const nat = (p.nationality || prosagogiForm.nationality || '').trim().toUpperCase() || 'ΕΛΛΗΝΙΚΗ';
        if (!groupedByNat[nat]) {
          groupedByNat[nat] = { count: 0, nationality: nat, remarksList: [] };
          groupedOrder.push(nat);
        }
        groupedByNat[nat].count += 1;
        if (p.remarks?.trim()) {
          groupedByNat[nat].remarksList.push(p.remarks.trim());
        }
      });

      const entriesToSave: ProsagogiEntry[] = groupedOrder.map((natKey, idx) => {
        const grp = groupedByNat[natKey];
        const nat = grp.nationality;
        const isAllod = isAllodNat(nat);
        const combinedRemarks = grp.remarksList.length > 0
          ? Array.from(new Set(grp.remarksList)).join(', ')
          : (prosagogiForm.remarks || '');

        return {
          id: (idx === 0 && editingProsagogiId) ? editingProsagogiId : `p-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          time: cleanTime,
          stationCode: baseStation,
          center: baseCenter,
          department: dept,
          count: grp.count,
          category: isAllod ? 'ΑΛΛΟΔΑΠΟΣ' : 'ΗΜΕΔΑΠΟΣ',
          nationality: nat,
          remarks: combinedRemarks,
          isAutoforo: isAuto,
          createdAt: nowIso,
        };
      });

      await addMultipleProsagoges(entriesToSave, editingProsagogiId || undefined);
    }

    setEditingProsagogiId(null);
    setProsagogiForm(createEmptyProsagogiForm());

    // If marked as autoforo, seamlessly redirect to autoforo modal (both on new creation and on editing)
    if (prosagogiForm.isAutoforo) {
      const count = Math.max(1, prosagogiForm.count || persons.length || 1);
      const initialArrestees = Array.from({ length: count }, (_, idx) => ({
        fullName: '',
        lastName: '',
        firstName: '',
        fatherName: '',
        birthYear: '',
        birthPlace: '',
        nationality: persons[idx]?.nationality || prosagogiForm.nationality || '',
        detailsReason: prosagogiForm.remarks || '',
        weaponType: '',
        knifeLength: '',
        drugType: '',
        drugQuantity: '',
      }));

      setEditingAutoforoId(null);
      setAutoforoForm({
        ...createEmptyAutoforoForm(),
        time: cleanTime,
        arrestCount: count,
        competentDepartment: dept,
        offenseTitle: prosagogiForm.remarks || 'ΑΥΤΟΦΩΡΟ',
        arrestees: initialArrestees,
      });
      setActiveModal('NEW_AUTOFORO');
    } else {
      setActiveModal('NONE');
    }
  };

  const isAutoforoArresteeValid = (person: {
    lastName?: string;
    firstName?: string;
    fullName?: string;
    fatherName?: string;
    birthYear?: string;
    birthPlace?: string;
    nationality?: string;
    detailsReason?: string;
  }) => {
    const hasLastName = Boolean(person.lastName?.trim() || person.fullName?.trim());
    const hasFirstName = Boolean(person.firstName?.trim() || (person.fullName?.trim() && person.fullName.trim().split(' ').length > 1));
    const hasFatherName = Boolean(person.fatherName && person.fatherName.trim().length > 0);
    const hasBirthYear = Boolean(person.birthYear && person.birthYear.trim().length > 0);
    const hasBirthPlace = Boolean(person.birthPlace && person.birthPlace.trim().length > 0);
    const hasNationality = Boolean(person.nationality && person.nationality.trim().length > 0);
    const hasReason = Boolean(person.detailsReason && person.detailsReason.trim().length > 0);

    return hasLastName && hasFirstName && hasFatherName && hasBirthYear && hasBirthPlace && hasNationality && hasReason;
  };

  const isAutoforoFormValid =
    Boolean(autoforoForm.location && autoforoForm.location.trim().length > 0) &&
    Boolean(autoforoForm.competentDepartment && autoforoForm.competentDepartment.trim().length > 0) &&
    Array.isArray(autoforoForm.arrestees) &&
    autoforoForm.arrestees.length > 0 &&
    autoforoForm.arrestees.every(isAutoforoArresteeValid);

  const handleAutoforoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAutoforoFormValid) return;

    // Generate summary offense and police text
    const greekLetters = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η', 'Θ', 'Ι', 'Κ', 'Λ', 'Μ', 'Ν', 'Ξ', 'Ο', 'Π'];
    const offensesList = autoforoForm.arrestees
      .map((a, i) => {
        if (!a.detailsReason?.trim()) return '';
        const letter = greekLetters[i] || `${i + 1}`;
        return autoforoForm.arrestCount > 1 ? `${letter}) ${a.detailsReason.trim()}` : a.detailsReason.trim();
      })
      .filter(Boolean);
    const combinedOffense = offensesList.join(', ') || 'ΣΥΛΛΗΨΗ';

    let dispatchText = '';
    const p = autoforoForm.arrestees[0];
    if (autoforoForm.arrestCount === 1 && p) {
      const pName = (p.fullName || `${p.lastName || ''} ${p.firstName || ''}`).trim().toUpperCase();
      const father = p.fatherName ? ` του ${p.fatherName.toUpperCase()}` : '';
      const gen = p.birthYear ? `, γεν. ${p.birthYear}` : '';
      const place = p.birthPlace ? ` στην ${p.birthPlace.toUpperCase()}` : '';
      const nat = p.nationality && p.nationality !== 'ΕΛΛΗΝΙΚΗ' ? ` (${p.nationality.toUpperCase()})` : '';
      const reason = p.detailsReason ? ` για ${p.detailsReason}` : '';
      dispatchText = `Ο σταθμός ${activeStationCode} συνέλαβε τον ${pName} ${father}${gen}${place}${nat}${reason}.`;
    } else {
      dispatchText = `Ο σταθμός ${activeStationCode} συνέλαβε τους:\n`;
      autoforoForm.arrestees.forEach((person, idx) => {
        const pName = (person.fullName || `${person.lastName || ''} ${person.firstName || ''}`).trim().toUpperCase();
        const father = person.fatherName ? ` του ${person.fatherName.toUpperCase()}` : '';
        const gen = person.birthYear ? `, γεν. ${person.birthYear}` : '';
        const place = person.birthPlace ? ` στην ${person.birthPlace.toUpperCase()}` : '';
        const nat = person.nationality && person.nationality !== 'ΕΛΛΗΝΙΚΗ' ? ` (${person.nationality.toUpperCase()})` : '';
        const reason = person.detailsReason ? ` για ${person.detailsReason}` : '';
        dispatchText += `${idx + 1}) ${pName}, ${father}${gen}${place}${nat}${reason}.\n`;
      });
    }

    const cleanTime = formatTo24Hour(autoforoForm.time);
    const existing = editingAutoforoId ? shift.autofora.find(a => a.id === editingAutoforoId) : null;

    const allReasonsText = autoforoForm.arrestees
      .map(a => a.detailsReason || '')
      .filter(Boolean)
      .join(', ') || combinedOffense;

    const entryToSave: AutoforoArrestEntry = {
      id: editingAutoforoId || `auto-${Date.now()}`,
      orderNumber: existing?.orderNumber || (shift.autofora.length + 1),
      time: cleanTime,
      stationCode: existing ? existing.stationCode.replace(/\/Α$/i, '').trim() : activeStationCode,
      location: autoforoForm.location,
      competentDepartment: autoforoForm.competentDepartment,
      offenseCategory: autoforoForm.offenseCategory || detectAutoforoPerformanceCategory(allReasonsText).id,
      offenseTitle: combinedOffense,
      arrestCount: autoforoForm.arrestCount,
      arrestees: autoforoForm.arrestees,
      weaponType: autoforoForm.weaponType || autoforoForm.arrestees[0]?.weaponType || '',
      knifeLength: autoforoForm.knifeLength || autoforoForm.arrestees[0]?.knifeLength || '',
      drugType: autoforoForm.drugType || autoforoForm.arrestees[0]?.drugType || '',
      drugQuantity: autoforoForm.drugQuantity || autoforoForm.arrestees[0]?.drugQuantity || '',
      dispatchText,
      status: existing?.status || 'CONFIRMED',
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    await addOrUpdateAutoforo(entryToSave);
    setEditingAutoforoId(null);
    setAppendOffenseIdx(null);
    setAutoforoForm(createEmptyAutoforoForm());
    setActiveModal('NONE');
  };

  const isVehicleFormValid =
    Boolean(vehicleForm.street && vehicleForm.street.trim().length > 0) &&
    Boolean(vehicleForm.competentDepartment && vehicleForm.competentDepartment.trim().length > 0) &&
    Boolean(vehicleForm.plateAndDetails && vehicleForm.plateAndDetails.trim().length > 0);

  const handleVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVehicleFormValid) return;
    const cleanTime = formatTo24Hour(vehicleForm.time);
    const existing = editingVehicleId ? shift.recoveredVehicles.find(v => v.id === editingVehicleId) : null;

    const street = (vehicleForm.street || '').trim().toUpperCase();
    const dept = (vehicleForm.competentDepartment || '').trim().toUpperCase();
    const combinedLocation = `${street} - ${dept}`;

    const entryToSave: RecoveredVehicleEntry = {
      id: editingVehicleId || `v-${Date.now()}`,
      time: cleanTime,
      stationCode: existing ? existing.stationCode : activeStationCode,
      locationAndDept: combinedLocation,
      plateAndDetails: (vehicleForm.plateAndDetails || '').trim().toUpperCase(),
      vehicleType: vehicleForm.vehicleType,
      recoveryMethod: vehicleForm.recoveryMethod,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    await addOrUpdateVehicle(entryToSave);
    setEditingVehicleId(null);
    setVehicleForm(createEmptyVehicleForm());
    setActiveModal('NONE');
  };

  const handleFinalPerformanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Auto sync Prosagoges, 6 Autofora categories, and Vehicle Recoveries
    const finalPerf: PatrolPerformance = {
      ...perfForm,
      elegxoiAtomonImedapoi: Math.max(Number(perfForm.elegxoiAtomonImedapoi) || 0, loggedImedapoiProsagoges),
      elegxoiAtomonAllodapoi: Math.max(Number(perfForm.elegxoiAtomonAllodapoi) || 0, loggedAllodapoiProsagoges),
      prosagogesImedapoi: loggedImedapoiProsagoges,
      prosagogesAllodapoi: loggedAllodapoiProsagoges,
      syllipseisListia: loggedSyllipseisListia,
      syllipseisArpagiTsantas: loggedSyllipseisArpagiTsantas,
      syllipseisOpla: loggedSyllipseisOpla,
      syllipseisNarkotika: loggedSyllipseisNarkotika,
      syllipseisKlopesDiarrixeis: loggedSyllipseisKlopesDiarrixeis,
      syllipseisLoipaAdikimata: loggedSyllipseisLoipaAdikimata,
      anevreseisAftokinita: loggedAftokinitaCount,
      anevreseisDikyKla: loggedDikyKlaCount,
    };
    await submitPatrolShift(activeStationCode, finalPerf);
    setSubmitSuccess(true);
    setActiveModal('NONE');
    setTimeout(() => setSubmitSuccess(false), 4000);
  };

  const getCounterMin = (field: keyof PatrolPerformance): number => {
    if (field === 'elegxoiAtomonImedapoi') return loggedImedapoiProsagoges;
    if (field === 'elegxoiAtomonAllodapoi') return loggedAllodapoiProsagoges;
    return 0;
  };

  const updateCounter = (field: keyof PatrolPerformance, delta: number) => {
    const minVal = getCounterMin(field);
    setPerfForm(prev => {
      const current = Number(prev[field] || 0);
      const next = Math.max(minVal, current + delta);
      return { ...prev, [field]: next };
    });
  };

  const renderCounterControl = (field: keyof PatrolPerformance) => {
    const minVal = getCounterMin(field);
    const value = Number(perfForm[field] ?? 0);
    const isAtMin = value <= minVal;
    return (
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          disabled={isAtMin}
          onClick={() => updateCounter(field, -1)}
          className={`w-10 h-10 rounded-xl border border-white/15 font-bold flex items-center justify-center text-white transition shrink-0 ${
            isAtMin
              ? 'bg-white/5 opacity-35 cursor-not-allowed'
              : 'bg-white/10 hover:bg-white/20 active:bg-white/30 active:scale-95 cursor-pointer'
          }`}
          title={isAtMin ? `Ελάχιστο όριο: ${minVal} (από προσαγωγές)` : 'Μείωση κατά 1'}
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="number"
          min={minVal}
          inputMode="numeric"
          value={value > 0 ? value : (value === 0 ? '0' : '')}
          placeholder={String(minVal)}
          onFocus={e => e.target.select()}
          onChange={e => {
            const parsed = parseInt(e.target.value, 10);
            setPerfForm(prev => ({
              ...prev,
              [field]: isNaN(parsed) ? 0 : Math.max(0, parsed),
            }));
          }}
          onBlur={() => {
            setPerfForm(prev => ({
              ...prev,
              [field]: Math.max(minVal, Number(prev[field] || 0)),
            }));
          }}
          className="w-14 sm:w-16 h-10 text-center font-bold font-mono text-base sm:text-lg text-white bg-slate-950/80 border border-white/20 focus:border-blue-400 focus:bg-blue-950/60 focus:outline-hidden rounded-xl shadow-inner transition-colors px-1"
        />
        <button
          type="button"
          onClick={() => updateCounter(field, 1)}
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/30 border border-white/15 font-bold flex items-center justify-center text-white transition active:scale-95 cursor-pointer shrink-0"
          title="Αύξηση κατά 1"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    );
  };

  // Filter shifts: In Patrol Portal, ONLY shifts for which registration has taken place AND are NOT locked are visible
  const portalAvailableShifts = useMemo(() => {
    return shiftsList.filter(s => {
      const isLocked = !!s.isLocked || s.status === 'LOCKED';
      const isRegistered = s.isRegistered !== false && s.status !== 'UNREGISTERED';
      return isRegistered && !isLocked;
    });
  }, [shiftsList]);

  const hasNoOpenShifts = portalAvailableShifts.length === 0;

  // Auto-switch to an open registered shift if the currently active shift is locked or unregistered
  useEffect(() => {
    if (portalAvailableShifts.length > 0) {
      const isCurrentValid = portalAvailableShifts.some(s => s.id === shift.id);
      if (!isCurrentValid && portalAvailableShifts[0]?.id) {
        selectShift(portalAvailableShifts[0].id);
      }
    }
  }, [shift.id, portalAvailableShifts]);

  // Auto-claim when in portal and keep claim alive
  const claimingRef = useRef(false);
  useEffect(() => {
    if (!shift.isLocked && shift.isRegistered !== false && allStations.length > 0) {
      const isCurrentValid = allStations.some(c => isStationEqual(c, activeStationCode));
      const activeClaim = getStationClaim(activeStationCode);
      const isCurrentClaimedByOther = activeClaim && activeClaim.clientId !== clientId;

      if (!activeStationCode || !isCurrentValid || isCurrentClaimedByOther) {
        // Find if this client already has a claimed station
        const myClaimedStation = allStations.find(c => getStationClaim(c)?.clientId === clientId);
        if (myClaimedStation) {
          setActiveStationCode(myClaimedStation);
        } else {
          const firstFree = allStations.find(c => !getStationClaim(c) || getStationClaim(c)?.clientId === clientId);
          const target = firstFree || allStations[0];
          if (target && !claimingRef.current) {
            claimingRef.current = true;
            setActiveStationCode(target);
            claimStation(target);
            setTimeout(() => { claimingRef.current = false; }, 500);
          }
        }
      } else if (activeStationCode && (!activeClaim || activeClaim.clientId !== clientId)) {
        // Claim the valid active station only if not already claimed by this device
        claimStation(activeStationCode);
      }
    }
  }, [shift.id, shift.isLocked, shift.isRegistered, allStations.length, activeStationCode]);

  const takenStationsCount = allStations.filter(c => getStationClaim(c) && getStationClaim(c)?.clientId !== clientId).length;
  const availableStationsCount = Math.max(0, allStations.length - takenStationsCount);

  return (
    <div className="w-full max-w-2xl mx-auto space-y-3 sm:space-y-4 pb-16 px-1.5 sm:px-0">
      {/* If NO open shifts exist */}
      {hasNoOpenShifts && (
        <div className="bg-gradient-to-b from-red-950/95 to-slate-950/95 border-2 border-red-500/80 text-red-200 p-5 sm:p-6 rounded-3xl shadow-2xl text-center space-y-3.5 animate-fadeIn">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-red-500/20 border border-red-400/50 flex items-center justify-center text-red-300 mx-auto shadow-inner">
            <Lock className="w-7 h-7 sm:w-8 sm:h-8 animate-pulse text-red-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-black text-white tracking-wide uppercase">
              ΚΑΜΙΑ ΑΝΟΙΧΤΗ ΒΑΡΔΙΑ
            </h3>
            <span className="text-[11px] font-mono text-red-400 font-bold uppercase tracking-wider block">
              ΠΥΛΗ ΠΕΡΙΠΟΛΙΚΩΝ ΑΝΕΝΕΡΓΗ
            </span>
          </div>
          <p className="text-xs sm:text-sm text-red-100 max-w-lg mx-auto leading-relaxed font-medium">
            Δεν υπάρχει αυτή τη στιγμή διαθέσιμη ανοιχτή ή δηλωμένη βάρδια για υποβολή στοιχείων από τα περιπολικά.
          </p>
          
          {/* Prominent Telephone Notice Card */}
          <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-red-500/20 border-2 border-red-400/60 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-red-950/50">
            <PhoneCall className="w-4 h-4 text-red-300 animate-bounce" />
            <span>Επικοινωνήστε τηλεφωνικά με τη Γραμματεία.</span>
          </div>
        </div>
      )}

      {/* Main Portal Card */}
      <div className="bg-slate-900/90 backdrop-blur-xl text-white p-4 sm:p-6 rounded-3xl border border-white/10 shadow-2xl space-y-3.5 sm:space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-blue-400 animate-pulse" />
            </div>
            <div>
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-white block leading-tight">
                ΠΥΛΗ ΠΛΗΡΩΜΑΤΟΣ ΠΕΡΙΠΟΛΙΚΟΥ
              </span>
              <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                Υποβολή στοιχείων βάρδιας & καταγραφή συμβάντων
              </p>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-xl text-[11px] font-black border font-mono tracking-tight shrink-0 ${
            shift.isLocked || hasNoOpenShifts ? 'bg-red-500/20 text-red-300 border-red-500/40' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          }`}>
            {shift.isLocked || hasNoOpenShifts ? 'ΚΛΕΙΔΩΜΕΝΗ' : 'ΕΝΕΡΓΗ'}
          </span>
        </div>

        {/* STEP 1: Select Shift Date & Time (ONLY registered and UNLOCKED shifts are shown) */}
        {!hasNoOpenShifts ? (
          <div className="space-y-1.5">
            <label className="block text-xs font-black text-blue-300 uppercase tracking-wide flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-blue-500/30 text-blue-200 text-xs flex items-center justify-center font-mono border border-blue-400/40">1</span>
              ΒΗΜΑ 1: ΕΠΙΛΟΓΗ ΒΑΡΔΙΑΣ
            </label>
            <select
              value={shift.id}
              onChange={e => selectShift(e.target.value)}
              className="w-full text-base sm:text-lg font-mono font-bold min-h-[48px] py-2.5 px-3.5 bg-slate-950/90 border-2 border-blue-500/60 rounded-2xl text-white focus:outline-none focus:border-blue-400 shadow-inner cursor-pointer"
            >
              {portalAvailableShifts.map(s => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-white font-mono">
                  {s.date} — {s.timeRange} ({s.shiftName || s.shiftType})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs sm:text-sm font-medium">
            Αναμονή για άνοιγμα βάρδιας από τη Γραμματεία.
          </div>
        )}

        {/* STEP 2: Select Station (Only enabled if current shift is NOT locked and not all locked) */}
        {!shift.isLocked && !hasNoOpenShifts && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-black text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-amber-500/30 text-amber-200 text-xs flex items-center justify-center font-mono border border-amber-400/40">2</span>
                ΒΗΜΑ 2: ΕΠΙΛΟΓΗ ΣΤΑΘΜΟΥ ΠΕΡΙΠΟΛΙΚΟΥ
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                Διαθέσιμοι: <strong className="text-emerald-400">{availableStationsCount}</strong>/{allStations.length}
              </span>
            </div>
            {allStations.length === 0 ? (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-medium">
                Δεν έχουν δηλωθεί σταθμοί για αυτή τη βάρδια από τη Γραμματεία.
              </div>
            ) : (
              <select
                value={activeStationCode}
                onChange={e => handleStationChange(e.target.value)}
                className="w-full text-lg sm:text-xl font-mono font-black min-h-[52px] py-2.5 px-3.5 bg-slate-950/90 border-2 border-amber-500/80 rounded-2xl text-white focus:outline-none focus:border-amber-400 shadow-inner cursor-pointer"
              >
                {allStations.map(code => {
                  const claim = getStationClaim(code);
                  const isClaimedByOther = claim && claim.clientId !== clientId;
                  const isClaimedByMe = claim && claim.clientId === clientId;
                  const pMatch = Object.keys(shift.performances || {}).find(k => isStationEqual(k, code));
                  const isSubmitted = !!(pMatch && shift.performances[pMatch]?.submitted);

                  return (
                    <option
                      key={code}
                      value={code}
                      disabled={isClaimedByOther}
                      className={
                        isClaimedByOther
                          ? 'bg-slate-900 text-slate-500 line-through'
                          : isClaimedByMe
                          ? 'bg-slate-900 text-emerald-400 font-bold'
                          : 'bg-slate-900 text-white font-mono'
                      }
                    >
                      {code}
                      {isClaimedByOther ? ' 🔒 (Κατειλημμένος)' : isClaimedByMe ? ' ✓ (Συνδεδεμένος)' : ' (Διαθέσιμος)'}
                      {isSubmitted ? ' [ΥΠΟΒΛΗΘΗΚΕ]' : ''}
                    </option>
                  );
                })}
              </select>
            )}

            {claimError && (
              <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/50 text-red-200 text-xs font-bold flex items-center gap-2 animate-shake">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{claimError}</span>
              </div>
            )}

            {getStationClaim(activeStationCode)?.clientId === clientId && (
              <div className="bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 px-3.5 py-2.5 rounded-2xl text-xs flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Είστε συνδεδεμένοι ως <strong className="font-mono text-white text-sm font-bold">{activeStationCode}</strong>
                </span>
                <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-lg border border-emerald-400/30 font-bold tracking-wider uppercase">
                  Συνδεδεμένος
                </span>
              </div>
            )}

            {/* Live Station Summary Cards for Shift (#5) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="bg-slate-950/70 border border-amber-500/30 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between">
                <span className="text-[11px] sm:text-xs font-bold text-amber-300 uppercase tracking-tight flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
                  Προσαγωγές
                </span>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono font-black text-xl text-white">{totalLoggedProsagoges}</span>
                  <span className="text-[10px] text-amber-200/80 font-mono">({loggedImedapoiProsagoges}Η / {loggedAllodapoiProsagoges}Α)</span>
                </div>
              </div>

              <div className="bg-slate-950/70 border border-red-500/30 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between">
                <span className="text-[11px] sm:text-xs font-bold text-red-300 uppercase tracking-tight flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                  Αυτόφωρα
                </span>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono font-black text-xl text-white">{currentShiftAutofora.length}</span>
                  <span className="text-[10px] text-red-200/80 font-mono">({currentShiftAutofora.reduce((s, a) => s + a.arrestCount, 0)} άτομα)</span>
                </div>
              </div>

              <div className="bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between">
                <span className="text-[11px] sm:text-xs font-bold text-emerald-300 uppercase tracking-tight flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-emerald-400" />
                  Ανευρέσεις
                </span>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono font-black text-xl text-white">{currentShiftVehicles.length}</span>
                  <span className="text-[10px] text-emerald-200/80 font-mono">οχήματα</span>
                </div>
              </div>

              <div className={`border rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between ${
                currentPerf.submitted 
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200' 
                  : 'bg-blue-950/40 border-blue-500/30 text-blue-200'
              }`}>
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-tight flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Απόδοση
                </span>
                <div className="mt-1.5">
                  <span className={`text-[10px] sm:text-[11px] font-black uppercase px-2 py-0.5 rounded-lg font-mono inline-block ${
                    currentPerf.submitted ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                  }`}>
                    {currentPerf.submitted ? 'Υποβλήθηκε' : 'Εκκρεμεί'}
                  </span>
                </div>
              </div>
            </div>

            {currentPerf.submitted && (
              <div className="bg-emerald-500/10 border border-emerald-400/20 text-emerald-300 px-3.5 py-2.5 rounded-2xl text-xs flex items-center gap-2.5 backdrop-blur-md mt-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Έχει υποβληθεί απόδοση για τον σταθμό <strong className="font-mono text-emerald-200">{activeStationCode}</strong> στις {currentPerf.submittedAt || ''}. Μπορείτε να συνεχίσετε να καταγράφετε συμβάντα ή να ενημερώσετε την απόδοσή σας οποιαδήποτε στιγμή μέχρι να κλειδώσει η βάρδια.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Action Buttons Grid - Highly optimized for smartphone touch */}
      {!shift.isLocked && !hasNoOpenShifts && (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
        {/* 1. Προσαγωγή */}
        <button
          disabled={shift.isLocked}
          onClick={() => {
            if (shift.isLocked) return;
            setEditingProsagogiId(null);
            setProsagogiForm(createEmptyProsagogiForm());
            setActiveModal('NEW_PROSAGOGI');
          }}
          className={`bg-amber-950/60 hover:bg-amber-900/70 active:scale-[0.98] text-white p-4 rounded-2xl border border-amber-500/40 backdrop-blur-md shadow-lg shadow-amber-950/50 flex items-center justify-between text-left transition duration-200 group min-h-[64px] select-none ${
            shift.isLocked ? 'opacity-40 cursor-not-allowed pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 font-bold text-sm sm:text-base">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-amber-400" />
            </div>
            <span className="text-white font-extrabold tracking-tight">Προσαγωγή Ατόμου</span>
          </div>
          <ChevronRight className="w-5 h-5 text-amber-400/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        {/* 2. Σύλληψη Αυτοφώρου */}
        <button
          disabled={shift.isLocked}
          onClick={() => {
            if (shift.isLocked) return;
            setEditingAutoforoId(null);
            setAutoforoForm(createEmptyAutoforoForm());
            setActiveModal('NEW_AUTOFORO');
          }}
          className={`bg-red-950/60 hover:bg-red-900/70 active:scale-[0.98] text-white p-4 rounded-2xl border border-red-500/40 backdrop-blur-md shadow-lg shadow-red-950/50 flex items-center justify-between text-left transition duration-200 group min-h-[64px] select-none ${
            shift.isLocked ? 'opacity-40 cursor-not-allowed pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 font-bold text-sm sm:text-base">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-400/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-red-400" />
            </div>
            <span className="text-white font-extrabold tracking-tight">Σύλληψη Αυτοφώρου</span>
          </div>
          <ChevronRight className="w-5 h-5 text-red-400/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        {/* 3. Ανεύρεση Οχήματος */}
        <button
          disabled={shift.isLocked}
          onClick={() => {
            if (shift.isLocked) return;
            setEditingVehicleId(null);
            setVehicleForm(createEmptyVehicleForm());
            setActiveModal('NEW_VEHICLE');
          }}
          className={`bg-emerald-950/60 hover:bg-emerald-900/70 active:scale-[0.98] text-white p-4 rounded-2xl border border-emerald-500/40 backdrop-blur-md shadow-lg shadow-emerald-950/50 flex items-center justify-between text-left transition duration-200 group min-h-[64px] select-none ${
            shift.isLocked ? 'opacity-40 cursor-not-allowed pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 font-bold text-sm sm:text-base">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Car className="w-5 h-5 text-emerald-400" />
            </div>
            <span className="text-white font-extrabold tracking-tight">Ανευρεθέν Όχημα</span>
          </div>
          <ChevronRight className="w-5 h-5 text-emerald-400/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        {/* 4. Υποβολή / Ενημέρωση Απόδοσης */}
        <button
          disabled={shift.isLocked}
          onClick={() => {
            if (shift.isLocked) return;
            setPerfForm({
              ...currentPerf,
              elegxoiAtomonImedapoi: Math.max(Number(currentPerf.elegxoiAtomonImedapoi) || 0, loggedImedapoiProsagoges),
              elegxoiAtomonAllodapoi: Math.max(Number(currentPerf.elegxoiAtomonAllodapoi) || 0, loggedAllodapoiProsagoges),
              prosagogesImedapoi: loggedImedapoiProsagoges,
              prosagogesAllodapoi: loggedAllodapoiProsagoges,
              syllipseisListia: loggedSyllipseisListia,
              syllipseisArpagiTsantas: loggedSyllipseisArpagiTsantas,
              syllipseisOpla: loggedSyllipseisOpla,
              syllipseisNarkotika: loggedSyllipseisNarkotika,
              syllipseisKlopesDiarrixeis: loggedSyllipseisKlopesDiarrixeis,
              syllipseisLoipaAdikimata: loggedSyllipseisLoipaAdikimata,
              anevreseisAftokinita: loggedAftokinitaCount,
              anevreseisDikyKla: loggedDikyKlaCount,
            });
            setActiveModal('SUBMIT_PERFORMANCE');
          }}
          className={`bg-blue-950/60 hover:bg-blue-900/70 active:scale-[0.98] text-white p-4 rounded-2xl border border-blue-500/40 backdrop-blur-md shadow-lg shadow-blue-950/50 flex items-center justify-between text-left transition duration-200 group min-h-[64px] select-none ${
            shift.isLocked ? 'opacity-40 cursor-not-allowed pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 font-bold text-sm sm:text-base">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <span className="text-white font-extrabold tracking-tight block">
                {currentPerf.submitted ? 'Ενημέρωση Απόδοσης' : 'Υποβολή Απόδοσης'}
              </span>
              <span className="text-[11px] font-normal text-blue-200/70 block">
                {currentPerf.submitted ? 'Υποβλήθηκε (Επεξεργάσιμη)' : 'Αυτόματος υπολογισμός'}
              </span>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-blue-400/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>
      </div>
      )}

      {/* Activity Log for this Station */}
      {!hasNoOpenShifts && !shift.isLocked && (
      <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 shadow-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center justify-between">
          <span>Ιστορικό Σταθμού {activeStationCode} στη Βάρδια</span>
          <span className="text-slate-400 font-normal">
            ({currentShiftProsagoges.length} προσ. / {currentShiftAutofora.length} αυτόφ.)
          </span>
        </h3>

        {currentShiftProsagoges.length === 0 && currentShiftAutofora.length === 0 && currentShiftVehicles.length === 0 ? (
          <div className="p-6 text-center text-slate-400 bg-white/5 border border-white/5 rounded-xl">
            <p className="text-xs font-semibold text-slate-300">Δεν υπάρχουν καταχωρημένες ενέργειες</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Χρησιμοποιήστε τα κουμπιά παραπάνω για καταγραφή συμβάντων.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {currentShiftAutofora.map(a => (
              <div key={a.id} className="p-3.5 bg-red-950/40 border border-red-500/20 rounded-xl text-xs space-y-2 backdrop-blur-md">
                <div className="flex items-start justify-between gap-2 font-bold text-red-200">
                  <span className="flex items-center gap-1.5 flex-1 min-w-0">
                    <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                    <span className="truncate">Αυτόφωρο ({a.arrestCount} {a.arrestCount === 1 ? 'άτομο' : 'άτομα'} - {a.offenseTitle})</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-slate-400 text-xs mr-1">{formatTo24Hour(a.time)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAutoforoId(a.id);
                        setAppendOffenseIdx(null);
                        setAutoforoForm({
                          time: a.time,
                          location: a.location,
                          competentDepartment: a.competentDepartment,
                          offenseCategory: a.offenseCategory,
                          offenseTitle: a.offenseTitle,
                          arrestCount: a.arrestCount,
                          weaponType: a.weaponType || '',
                          knifeLength: a.knifeLength || '',
                          drugType: a.drugType || '',
                          drugQuantity: a.drugQuantity || '',
                          arrestees: a.arrestees && a.arrestees.length > 0 ? a.arrestees.map(arr => {
                            const parts = (arr.fullName || '').trim().split(/\s+/);
                            return {
                              ...arr,
                              lastName: arr.lastName || parts[0] || '',
                              firstName: arr.firstName || parts.slice(1).join(' ') || '',
                              weaponType: arr.weaponType || a.weaponType || '',
                              knifeLength: arr.knifeLength || a.knifeLength || '',
                              drugType: arr.drugType || a.drugType || '',
                              drugQuantity: arr.drugQuantity || a.drugQuantity || '',
                            };
                          }) : [
                            {
                              fullName: '',
                              lastName: '',
                              firstName: '',
                              fatherName: '',
                              birthYear: '',
                              birthPlace: '',
                              detailsReason: '',
                              weaponType: a.weaponType || '',
                              knifeLength: a.knifeLength || '',
                              drugType: a.drugType || '',
                              drugQuantity: a.drugQuantity || '',
                            },
                          ],
                        });
                        setActiveModal('NEW_AUTOFORO');
                      }}
                      title="Επεξεργασία Αυτοφώρου"
                      className="min-h-[40px] min-w-[40px] p-2 bg-white/10 hover:bg-white/20 active:bg-white/30 text-slate-200 hover:text-white rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAutoforo(a.id);
                      }}
                      title="Διαγραφή Αυτοφώρου"
                      className="min-h-[40px] min-w-[40px] p-2 bg-red-500/20 hover:bg-red-500/40 active:bg-red-500/60 text-red-300 hover:text-red-100 rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="text-slate-300">
                  {a.location} • {a.competentDepartment}
                </div>
              </div>
            ))}

            {currentShiftProsagoges.map(p => (
              <div key={p.id} className="p-3.5 bg-amber-950/40 border border-amber-500/20 rounded-xl text-xs space-y-2 backdrop-blur-md">
                <div className="flex items-start justify-between gap-2 font-bold text-amber-200">
                  <span className="flex items-center gap-1.5 flex-1 min-w-0">
                    <ClipboardList className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">Προσαγωγή ({p.count} {p.count === 1 ? 'άτομο' : 'άτομα'}{p.nationality ? ` - ${p.nationality}` : ''})</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-slate-400 text-xs mr-1">{formatTo24Hour(p.time)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProsagogiId(p.id);
                        const pNat = p.nationality || (p.category === 'ΗΜΕΔΑΠΟΣ' ? 'ΕΛΛΗΝΙΚΗ' : '');
                        setProsagogiForm({
                          time: p.time,
                          department: p.department,
                          count: p.count || 1,
                          category: p.category,
                          nationality: pNat,
                          remarks: p.remarks || '',
                          isAutoforo: p.isAutoforo || false,
                          persons: [
                            {
                              nationality: pNat,
                              category: p.category,
                              remarks: p.remarks || '',
                            },
                          ],
                        });
                        setActiveModal('NEW_PROSAGOGI');
                      }}
                      title="Επεξεργασία Προσαγωγής"
                      className="min-h-[40px] min-w-[40px] p-2 bg-white/10 hover:bg-white/20 active:bg-white/30 text-slate-200 hover:text-white rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProsagogi(p.id);
                      }}
                      title="Διαγραφή Προσαγωγής"
                      className="min-h-[40px] min-w-[40px] p-2 bg-red-500/20 hover:bg-red-500/40 active:bg-red-500/60 text-red-300 hover:text-red-100 rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="text-slate-300">
                  {p.department} {p.remarks ? `• ${p.remarks}` : ''}
                </div>
              </div>
            ))}

            {currentShiftVehicles.map(v => (
              <div key={v.id} className="p-3.5 bg-emerald-950/40 border border-emerald-500/20 rounded-xl text-xs space-y-2 backdrop-blur-md">
                <div className="flex items-start justify-between gap-2 font-bold text-emerald-200">
                  <span className="flex items-center gap-1.5 flex-1 min-w-0">
                    <Car className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">Ανευρεθέν: {v.plateAndDetails}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-slate-400 text-xs mr-1">{formatTo24Hour(v.time)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVehicleId(v.id);
                        const parts = (v.locationAndDept || '').split(/\s*-\s*/);
                        const parsedStreet = parts.length >= 2 ? parts[0].trim() : (v.locationAndDept || '').trim();
                        const parsedDept = parts.length >= 2 ? parts.slice(1).join(' - ').trim() : '';
                        setVehicleForm({
                          time: v.time,
                          street: parsedStreet,
                          competentDepartment: parsedDept,
                          locationAndDept: v.locationAndDept,
                          plateAndDetails: v.plateAndDetails,
                          vehicleType: v.vehicleType || 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.',
                          recoveryMethod: v.recoveryMethod || 'ΠΕΡΙΠΟΛΙΑ - ΕΛΕΓΧΟΣ',
                        });
                        setActiveModal('NEW_VEHICLE');
                      }}
                      title="Επεξεργασία Οχήματος"
                      className="min-h-[40px] min-w-[40px] p-2 bg-white/10 hover:bg-white/20 active:bg-white/30 text-slate-200 hover:text-white rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteVehicle(v.id);
                      }}
                      title="Διαγραφή Οχήματος"
                      className="min-h-[40px] min-w-[40px] p-2 bg-red-500/20 hover:bg-red-500/40 active:bg-red-500/60 text-red-300 hover:text-red-100 rounded-xl transition active:scale-95 cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="text-slate-300">
                  {v.locationAndDept} ({v.recoveryMethod})
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Modal: Νέα / Επεξεργασία Προσαγωγή */}
      {activeModal === 'NEW_PROSAGOGI' && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slideUp">
            {/* Mobile Drag Handle */}
            <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />
            <div className="bg-amber-950/80 text-white px-5 py-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 text-white">
                <ClipboardList className="w-5 h-5 text-amber-400" />
                {editingProsagogiId ? 'Επεξεργασία Προσαγωγής' : 'Καταγραφή Προσαγωγής'} ({activeStationCode})
              </h3>
              <button 
                onClick={() => {
                  setEditingProsagogiId(null);
                  setActiveModal('NONE');
                }} 
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-white/10 font-bold transition text-lg active:scale-95"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleProsagogiSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
                {/* 1. Ώρα */}
                <div>
                  <TimeInput24
                    value={prosagogiForm.time}
                    onChange={t => setProsagogiForm({ ...prosagogiForm, time: t })}
                    themeColor="amber"
                    label="Ώρα Προσαγωγής (24ωρο):"
                    required
                  />
                  {!isProsagogiTimeValid && (
                    <p className="text-[11px] text-red-400 mt-1 font-semibold">Υποχρεωτικό πεδίο</p>
                  )}
                </div>

                {/* 2. Σε ποιο Τμήμα προσήχθη το άτομο */}
                <div>
                  <DepartmentSelector
                    value={prosagogiForm.department}
                    onChange={dept => setProsagogiForm({ ...prosagogiForm, department: dept })}
                    label="Σε ποιο Τμήμα προσήχθη το άτομο:"
                    required={true}
                    themeColor="amber"
                    idPrefix="prosagogi-portal"
                  />
                  {!isProsagogiDeptValid && (
                    <p className="text-[11px] text-red-400 mt-1 font-semibold">Υποχρεωτικό πεδίο: Παρακαλώ επιλέξτε ή πληκτρολογήστε Τμήμα</p>
                  )}
                </div>

                {/* 3. & 4. Αριθμός ατόμων & Εθνικότητα */}
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-slate-300 font-semibold text-xs sm:text-sm">
                        Αριθμός Ατόμων: <span className="text-red-400 font-extrabold">*</span>
                      </label>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5, 6].map(n => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleProsagogiCountChange(n)}
                            className={`w-8 h-8 rounded-lg font-mono font-bold text-xs border transition active:scale-95 flex items-center justify-center cursor-pointer ${
                              prosagogiForm.count === n
                                ? 'bg-amber-400 border-amber-300 text-slate-950 font-black shadow-sm'
                                : 'bg-slate-950/60 border-white/15 text-slate-300 hover:text-white'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="10"
                      required
                      value={prosagogiForm.count || ''}
                      onChange={e => handleProsagogiCountChange(parseInt(e.target.value) || 1)}
                      placeholder="π.χ. 1"
                      className={`w-full min-h-[48px] px-3 py-2.5 bg-slate-950/70 border ${
                        !isProsagogiCountValid ? 'border-red-500/60' : 'border-white/20'
                      } rounded-xl font-bold font-mono text-lg text-white text-center focus:border-amber-400 focus:outline-hidden`}
                    />
                    {!isProsagogiCountValid && (
                      <p className="text-[10px] text-red-400 mt-1 font-semibold">Απαιτείται αριθμός ≥ 1</p>
                    )}
                  </div>

                  {prosagogiForm.count === 1 ? (
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1 text-xs sm:text-sm">
                        Εθνικότητα: <span className="text-red-400 font-extrabold">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="π.χ. ΕΛΛΗΝΙΚΗ, ΑΛΒΑΝΙΚΗ"
                        value={prosagogiForm.persons[0]?.nationality || prosagogiForm.nationality || ''}
                        onChange={e => {
                          const nat = e.target.value.toUpperCase();
                          const isImed = !nat || nat.includes('ΕΛΛ') || nat === 'ΗΜΕΔΑΠΟΣ' || nat === 'ΕΛΛΗΝΑΣ' || nat === 'ΕΛΛΗΝΙΔΑ';
                          const updated = [{ nationality: nat, category: (isImed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ') as any, remarks: prosagogiForm.persons[0]?.remarks || '' }];
                          setProsagogiForm({
                            ...prosagogiForm,
                            persons: updated,
                            nationality: nat,
                            category: isImed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ',
                          });
                        }}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 bg-slate-950/70 border ${
                          !isProsagogiNatValid ? 'border-red-500/60' : 'border-white/20'
                        } rounded-xl font-semibold text-base text-white focus:border-amber-400 focus:outline-hidden`}
                      />
                      {!isProsagogiNatValid && (
                        <p className="text-[10px] text-red-400 mt-1 font-semibold">Υποχρεωτικό πεδίο</p>
                      )}

                      {/* Quick Nationality Selector Chips for Fast 1-Tap Entry */}
                      <div className="mt-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                          Γρήγορη Επιλογή Εθνικότητας:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {COMMON_NATIONALITIES.map(nat => (
                            <button
                              key={nat}
                              type="button"
                              onClick={() => {
                                const isImed = nat === 'ΕΛΛΗΝΙΚΗ';
                                const updated = [{ nationality: nat, category: (isImed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ') as any, remarks: prosagogiForm.persons[0]?.remarks || '' }];
                                setProsagogiForm({
                                  ...prosagogiForm,
                                  persons: updated,
                                  nationality: nat,
                                  category: isImed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ',
                                });
                              }}
                              className={`px-2.5 py-1.5 text-xs rounded-lg border font-semibold transition active:scale-95 cursor-pointer ${
                                (prosagogiForm.persons[0]?.nationality || prosagogiForm.nationality) === nat
                                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold shadow-sm'
                                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                              }`}
                            >
                              {nat}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Multiple persons list with individual nationality selectors */
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                        <span className="text-xs sm:text-sm font-bold text-amber-300">
                          Εθνικότητα ανά Προσαχθέν Άτομο ({prosagogiForm.count} άτομα):
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          Ξεχωριστές γραμμές
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {prosagogiForm.persons.map((person, idx) => {
                          const isImed = person.nationality ? (person.nationality.includes('ΕΛΛ') || person.nationality === 'ΗΜΕΔΑΠΟΣ' || person.nationality === 'ΕΛΛΗΝΑΣ' || person.nationality === 'ΕΛΛΗΝΙΔΑ') : (person.category === 'ΗΜΕΔΑΠΟΣ');
                          return (
                            <div
                              key={idx}
                              className="p-3 bg-slate-950/70 border border-white/15 rounded-xl space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                  <span className="w-5 h-5 rounded-full bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-[10px] font-mono text-amber-200 font-bold">
                                    {idx + 1}
                                  </span>
                                  {idx + 1}ο Άτομο:
                                </span>
                                {person.nationality ? (
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                    isImed ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30' : 'bg-purple-500/20 text-purple-300 border border-purple-400/30'
                                  }`}>
                                    {isImed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ'}
                                  </span>
                                ) : null}
                              </div>

                              <input
                                type="text"
                                required
                                autoCapitalize="characters"
                                autoCorrect="off"
                                spellCheck={false}
                                placeholder="π.χ. ΕΛΛΗΝΙΚΗ, ΑΛΒΑΝΙΚΗ, ΠΑΚΙΣΤΑΝΙΚΗ..."
                                value={person.nationality || ''}
                                onChange={e => {
                                  const nat = e.target.value.toUpperCase();
                                  const imed = !nat || nat.includes('ΕΛΛ') || nat === 'ΗΜΕΔΑΠΟΣ' || nat === 'ΕΛΛΗΝΑΣ' || nat === 'ΕΛΛΗΝΙΔΑ';
                                  const list = [...prosagogiForm.persons];
                                  list[idx] = {
                                    ...list[idx],
                                    nationality: nat,
                                    category: imed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ',
                                  };
                                  setProsagogiForm({ ...prosagogiForm, persons: list });
                                }}
                                className="w-full min-h-[44px] px-3 py-2 bg-slate-900 border border-white/20 rounded-xl font-semibold text-sm text-white focus:border-amber-400 focus:outline-hidden"
                              />

                              {/* Quick chips for this person */}
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {COMMON_NATIONALITIES.map(nat => (
                                  <button
                                    key={nat}
                                    type="button"
                                    onClick={() => {
                                      const imed = nat === 'ΕΛΛΗΝΙΚΗ';
                                      const list = [...prosagogiForm.persons];
                                      list[idx] = {
                                        ...list[idx],
                                        nationality: nat,
                                        category: imed ? 'ΗΜΕΔΑΠΟΣ' : 'ΑΛΛΟΔΑΠΟΣ',
                                      };
                                      setProsagogiForm({ ...prosagogiForm, persons: list });
                                    }}
                                    className={`px-2 py-1 text-[11px] rounded-lg border font-semibold transition active:scale-95 cursor-pointer ${
                                      person.nationality === nat
                                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold shadow-sm'
                                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                                    }`}
                                  >
                                    {nat}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Παρατηρήσεις (Συμπληρώνεται μόνο σε περίπτωση αυτοφώρου, μόνο το αδίκημα) */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 text-xs sm:text-sm">
                    Παρατηρήσεις (Συμπληρώνεται μόνο σε περίπτωση αυτοφώρου, μόνο το αδίκημα):
                  </label>
                  <input
                    type="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="π.χ. 1 ΚΛΟΠΗ (Συμπληρώνεται ΜΟΝΟ αν προέκυψε αυτόφωρο)"
                    value={prosagogiForm.remarks}
                    onChange={e => {
                      const rem = e.target.value.toUpperCase();
                      const isAuto = rem.trim().length > 0 ? true : prosagogiForm.isAutoforo;
                      setProsagogiForm({ ...prosagogiForm, remarks: rem, isAutoforo: isAuto });
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-slate-950/70 border border-white/20 rounded-xl text-base text-amber-200 font-semibold focus:border-amber-400 focus:outline-hidden"
                  />
                  <span className="block text-[11px] text-slate-400 mt-1">
                    * Π.χ. Αν προσήχθησαν 2 άτομα και ο ένας είναι για κλοπή, γράφετε: <strong className="text-amber-300">1 ΚΛΟΠΗ</strong>
                  </span>
                </div>

                {/* 6. Προέκυψε Αυτόφωρο / Σύλληψη */}
                <div className="p-3.5 bg-red-500/10 border border-red-400/20 rounded-2xl flex items-center justify-between backdrop-blur-md">
                  <div>
                    <span className="font-bold text-red-300 block text-xs sm:text-sm">Προέκυψε Αυτόφωρο / Σύλληψη;</span>
                    <span className="text-[11px] text-red-200/70 block mt-0.5">
                      Επιλέξτε αν σχηματίστηκε δικογραφία αυτοφώρου (θα ανοίξει η φόρμα στοιχείων)
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prosagogiForm.isAutoforo}
                    onChange={e => setProsagogiForm({ ...prosagogiForm, isAutoforo: e.target.checked })}
                    className="w-7 h-7 accent-red-600 rounded shrink-0 ml-3 cursor-pointer"
                  />
                </div>

                {!isProsagogiFormValid && (
                  <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-2.5 text-center">
                    <p className="text-[11px] font-bold text-red-300">
                      Συμπληρώστε τα υποχρεωτικά πεδία: Ώρα, Τμήμα, Αριθμό και Εθνικότητα για να ενεργοποιηθεί η αποθήκευση.
                    </p>
                  </div>
                )}
              </div>

              {/* Sticky Action Footer Bar */}
              <div className="sticky bottom-0 p-3.5 sm:p-4 bg-slate-900/98 border-t border-white/15 flex items-center justify-end gap-3 shrink-0 backdrop-blur-md z-10">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProsagogiId(null);
                    setActiveModal('NONE');
                  }}
                  className="min-h-[48px] px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold border border-white/10 transition active:scale-95 cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={!isProsagogiFormValid}
                  className={`min-h-[48px] px-7 py-2.5 rounded-xl font-bold text-base shadow-lg transition active:scale-95 ${
                    isProsagogiFormValid
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black shadow-amber-950/50 border border-amber-300 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed opacity-50'
                  }`}
                >
                  {editingProsagogiId ? 'Ενημέρωση' : 'Αποθήκευση'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Νέο / Επεξεργασία Αυτόφωρο */}
      {activeModal === 'NEW_AUTOFORO' && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slideUp">
            {/* Mobile Drag Handle */}
            <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />
            <div className="bg-red-950/80 text-white px-5 py-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 text-white">
                <ShieldAlert className="w-5 h-5 text-red-400" />
                {editingAutoforoId ? 'Επεξεργασία Αυτοφώρου' : 'Καταγραφή Αυτοφώρου'} ({activeStationCode})
              </h3>
              <button 
                onClick={() => {
                  setEditingAutoforoId(null);
                  setActiveModal('NONE');
                }} 
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-white/10 font-bold transition text-lg active:scale-95"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAutoforoSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TimeInput24
                    value={autoforoForm.time}
                    onChange={t => setAutoforoForm({ ...autoforoForm, time: t })}
                    themeColor="red"
                    label="Ώρα Σύλληψης:"
                  />
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-slate-300 font-semibold text-xs sm:text-sm">
                        Αριθμός Συλληφθέντων:
                      </label>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map(n => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => {
                              const count = n;
                              const list = [...autoforoForm.arrestees];
                              while (list.length < count) {
                                list.push({
                                  fullName: '',
                                  lastName: '',
                                  firstName: '',
                                  fatherName: '',
                                  birthYear: '',
                                  birthPlace: '',
                                  detailsReason: '',
                                });
                              }
                              if (list.length > count) list.splice(count);
                              setAutoforoForm({ ...autoforoForm, arrestCount: count, arrestees: list });
                            }}
                            className={`w-7 h-7 rounded-lg font-mono font-bold text-xs border transition active:scale-95 flex items-center justify-center ${
                              autoforoForm.arrestCount === n
                                ? 'bg-red-500 border-red-300 text-white font-black shadow-sm'
                                : 'bg-slate-950/60 border-white/15 text-slate-300 hover:text-white'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="6"
                      value={autoforoForm.arrestCount}
                      onChange={e => {
                        const count = Math.max(1, parseInt(e.target.value) || 1);
                        const list = [...autoforoForm.arrestees];
                        while (list.length < count) {
                          list.push({
                            fullName: '',
                            lastName: '',
                            firstName: '',
                            fatherName: '',
                            birthYear: '',
                            birthPlace: '',
                            detailsReason: '',
                          });
                        }
                        if (list.length > count) list.splice(count);
                        setAutoforoForm({ ...autoforoForm, arrestCount: count, arrestees: list });
                      }}
                      className="w-full min-h-[48px] px-3 py-2.5 bg-slate-950/70 border border-white/20 rounded-xl font-bold font-mono text-lg text-white text-center focus:border-red-400 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 text-xs sm:text-sm">
                    Οδός (Τοποθεσία): <span className="text-red-400 font-extrabold">*</span>
                  </label>
                  <input
                    type="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="π.χ. ΠΑΝΕΠΙΣΤΗΜΙΟΥ 10, ΑΘΗΝΑ"
                    value={autoforoForm.location}
                    onChange={e => setAutoforoForm({ ...autoforoForm, location: e.target.value.toUpperCase() })}
                    required
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-slate-950/70 border border-white/20 rounded-xl font-bold text-base text-white focus:border-red-400 focus:outline-hidden"
                  />
                </div>

                <DepartmentSelector
                  value={autoforoForm.competentDepartment}
                  onChange={dept => setAutoforoForm({ ...autoforoForm, competentDepartment: dept })}
                  label="Υπηρεσία που επιλήφθηκε (Τ.Δ.Ε.Ε. / Α.Τ. / ΥΠ/ΝΣΗ / Τ.Τ.):"
                  required
                  themeColor="blue"
                  idPrefix="autoforo-portal"
                />

                {/* Arrestees details */}
                <div className="space-y-3 border-t border-white/10 pt-3">
                  <span className="font-bold text-white block uppercase tracking-wide text-xs sm:text-sm">
                    Στοιχεία Συλληφθέντων ({autoforoForm.arrestees.length})
                  </span>
                  {autoforoForm.arrestees.map((person, idx) => (
                    <div key={idx} className="p-3.5 bg-slate-950/60 border border-white/15 rounded-2xl space-y-2.5">
                      <div className="font-bold text-slate-200 border-b border-white/10 pb-1.5 flex items-center justify-between text-xs sm:text-sm">
                        <span>Συλληφθείς #{idx + 1}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                            Επώνυμο: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <input
                            type="text"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            placeholder="π.χ. ΠΑΠΑΔΟΠΟΥΛΟΣ"
                            value={person.lastName !== undefined ? person.lastName : (person.fullName ? person.fullName.split(' ')[0] : '')}
                            onChange={e => {
                              const list = [...autoforoForm.arrestees];
                              const newLastName = e.target.value.toUpperCase();
                              const currentFirstName = list[idx].firstName !== undefined ? list[idx].firstName : (list[idx].fullName ? list[idx].fullName.split(' ').slice(1).join(' ') : '');
                              list[idx].lastName = newLastName;
                              list[idx].fullName = `${newLastName} ${currentFirstName}`.trim();
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            required
                            className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                            Όνομα: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <input
                            type="text"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            placeholder="π.χ. ΓΕΩΡΓΙΟΣ"
                            value={person.firstName !== undefined ? person.firstName : (person.fullName ? person.fullName.split(' ').slice(1).join(' ') : '')}
                            onChange={e => {
                              const list = [...autoforoForm.arrestees];
                              const newFirstName = e.target.value.toUpperCase();
                              const currentLastName = list[idx].lastName !== undefined ? list[idx].lastName : (list[idx].fullName ? list[idx].fullName.split(' ')[0] : '');
                              list[idx].firstName = newFirstName;
                              list[idx].fullName = `${currentLastName} ${newFirstName}`.trim();
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            required
                            className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                          Πατρώνυμο: <span className="text-red-400 font-extrabold">*</span>
                        </label>
                        <input
                          type="text"
                          autoCapitalize="characters"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="π.χ. ΙΩΑΝΝΗΣ"
                          value={person.fatherName}
                          onChange={e => {
                            const list = [...autoforoForm.arrestees];
                            list[idx].fatherName = e.target.value.toUpperCase();
                            setAutoforoForm({ ...autoforoForm, arrestees: list });
                          }}
                          required
                          className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                            Έτος Γέννησης: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="π.χ. 2000"
                            value={person.birthYear}
                            onChange={e => {
                              const list = [...autoforoForm.arrestees];
                              list[idx].birthYear = e.target.value;
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            required
                            className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                            Τόπος Γέννησης: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <input
                            type="text"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            placeholder="π.χ. ΑΘΗΝΑ"
                            value={person.birthPlace}
                            onChange={e => {
                              const list = [...autoforoForm.arrestees];
                              list[idx].birthPlace = e.target.value.toUpperCase();
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            required
                            className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                            Εθνικότητα: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <input
                            type="text"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            placeholder="π.χ. ΕΛΛΗΝΙΚΗ"
                            value={person.nationality || ''}
                            onChange={e => {
                              const list = [...autoforoForm.arrestees];
                              list[idx].nationality = e.target.value.toUpperCase();
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            required
                            className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                          />
                        </div>
                      </div>

                      {/* Quick Nationality Chips for Arrestee */}
                      <div className="flex flex-wrap gap-1 mt-1">
                        {['ΕΛΛΗΝΙΚΗ', 'ΑΛΒΑΝΙΚΗ', 'ΠΑΚΙΣΤΑΝΙΚΗ', 'ΑΛΓΕΡΙΝΗ', 'ΣΥΡΙΑΚΗ', 'ΓΕΩΡΓΙΑΝΗ'].map(nat => (
                          <button
                            key={nat}
                            type="button"
                            onClick={() => {
                              const list = [...autoforoForm.arrestees];
                              list[idx].nationality = nat;
                              setAutoforoForm({ ...autoforoForm, arrestees: list });
                            }}
                            className={`px-2 py-0.5 text-[10px] rounded-md border font-medium transition active:scale-95 cursor-pointer ${
                              person.nationality === nat
                                ? 'bg-red-500 text-white border-red-400 font-bold'
                                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                            }`}
                          >
                            {nat}
                          </button>
                        ))}
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                          <label className="text-[11px] text-slate-300 font-semibold block">
                            Αδίκημα / Αιτία: <span className="text-red-400 font-extrabold">*</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            {(person.detailsReason || '').trim().length > 0 && (
                              <button
                                type="button"
                                onClick={() => setAppendOffenseIdx(appendOffenseIdx === idx ? null : idx)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  appendOffenseIdx === idx
                                    ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                                    : 'bg-white/10 hover:bg-white/20 text-amber-300 border-amber-400/30'
                                }`}
                                title="Επιλέξτε επιπλέον αδίκημα από τα κουμπιά παρακάτω χωρίς να διαγραφεί το πρώτο"
                              >
                                {appendOffenseIdx === idx ? '✓ Προσθήκη 2ου Αδικήματος (Επιλέξτε)' : '+ 2ο Αδίκημα'}
                              </button>
                            )}
                            {(() => {
                              const detected = detectAutoforoPerformanceCategory(person.detailsReason || autoforoForm.offenseCategory || '');
                              return (
                                <span className="text-[10px] font-mono text-red-300 bg-red-500/20 px-2 py-0.5 rounded-md border border-red-400/30 flex items-center gap-1 font-bold">
                                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                                  {detected.label}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                        <input
                          type="text"
                          autoCapitalize="characters"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="π.χ. ΠΕΡΙ ΟΠΛΩΝ (ΜΑΧΑΙΡΙ), ΑΠΛΗ ΣΩΜΑΤΙΚΗ ΒΛΑΒΗ"
                          value={person.detailsReason}
                          onChange={e => {
                            const list = [...autoforoForm.arrestees];
                            const val = e.target.value.toUpperCase();
                            list[idx].detailsReason = val;
                            const detected = detectAutoforoPerformanceCategory(val);
                            setAutoforoForm({ 
                              ...autoforoForm, 
                              arrestees: list,
                              offenseCategory: detected.id,
                              offenseTitle: val || detected.label
                            });
                          }}
                          required
                          className="w-full min-h-[46px] px-3 py-2 bg-slate-950/80 border border-white/20 rounded-xl font-semibold text-sm sm:text-base text-white focus:border-red-400 focus:outline-hidden"
                        />

                        {/* Quick common offense chips */}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {[
                            { label: 'ΚΛΟΠΗ', cat: 'ΚΛΟΠΕΣ_ΔΙΑΡΡΗΞΕΙΣ' },
                            { label: 'ΔΙΑΡΡΗΞΗ', cat: 'ΚΛΟΠΕΣ_ΔΙΑΡΡΗΞΕΙΣ' },
                            { label: 'ΑΠΟΠΕΙΡΑ ΔΙΑΡΡΗΞΗΣ', cat: 'ΚΛΟΠΕΣ_ΔΙΑΡΡΗΞΕΙΣ' },
                            { label: 'ΑΠΟΠΕΙΡΑ ΚΛΟΠΗΣ', cat: 'ΚΛΟΠΕΣ_ΔΙΑΡΡΗΞΕΙΣ' },
                            { label: 'ΝΑΡΚΩΤΙΚΑ (Ν. 4139/13)', cat: 'ΝΑΡΚΩΤΙΚΑ' },
                            { label: 'ΠΕΡΙ ΟΠΛΩΝ (Ν. 2168/93)', cat: 'ΟΠΛΑ' },
                            { label: 'ΛΗΣΤΕΙΑ', cat: 'ΛΗΣΤΕΙΑ' },
                            { label: 'ΑΡΠΑΓΗ ΤΣΑΝΤΑΣ', cat: 'ΑΡΠΑΓΗ_ΤΣΑΝΤΑΣ' },
                            { label: 'ΑΠΛΗ ΣΩΜΑΤΙΚΗ ΒΛΑΒΗ', cat: 'ΛΟΙΠΑ' },
                            { label: 'ΕΝΔΟΟΙΚΟΓΕΝΕΙΑΚΗ ΒΙΑ', cat: 'ΛΟΙΠΑ' },
                            { label: 'ΑΠΕΙΘΕΙΑ', cat: 'ΛΟΙΠΑ' },
                          ].map(chip => {
                            const isAppending = appendOffenseIdx === idx;
                            const isIncluded = (person.detailsReason || '').toUpperCase().includes(chip.label);
                            return (
                              <button
                                key={chip.label}
                                type="button"
                                onClick={() => {
                                  const list = [...autoforoForm.arrestees];
                                  const currentReason = (list[idx].detailsReason || '').trim();
                                  const nextReason =
                                    isAppending && currentReason
                                      ? mergeOffenseReasonSegment(
                                          currentReason,
                                          chip.label,
                                          detectAutoforoPerformanceCategory(chip.label).key,
                                          true
                                        )
                                      : chip.label;
                                  list[idx].detailsReason = nextReason;
                                  if (chip.cat === 'ΟΠΛΑ' && !list[idx].weaponType) {
                                    list[idx].weaponType = 'ΜΑΧΑΙΡΙ';
                                  }
                                  if (chip.cat === 'ΝΑΡΚΩΤΙΚΑ' && !list[idx].drugType) {
                                    list[idx].drugType = 'ΑΚΑΤΕΡΓΑΣΤΗ ΚΑΝΝΑΒΗ';
                                  }
                                  const detected = detectAutoforoPerformanceCategory(nextReason);
                                  setAutoforoForm({
                                    ...autoforoForm,
                                    arrestees: list,
                                    offenseCategory: detected.id,
                                    offenseTitle: nextReason,
                                  });
                                  if (isAppending) setAppendOffenseIdx(null);
                                }}
                                className={`px-2.5 py-1 text-[11px] rounded-lg border font-semibold transition active:scale-95 cursor-pointer ${
                                  isIncluded
                                    ? 'bg-red-500 text-white border-red-300 font-bold shadow-sm'
                                    : isAppending
                                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                                }`}
                              >
                                {isAppending && !isIncluded ? `+ ${chip.label}` : chip.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Dedicated Conditional Window for Weapons, Narcotics, Robbery & Theft */}
                        <AutoforoSpecializedFields
                          offenseCategory={autoforoForm.offenseCategory || detectAutoforoPerformanceCategory(person.detailsReason || '').id}
                          detailsReason={person.detailsReason || ''}
                          weaponType={person.weaponType || autoforoForm.weaponType || ''}
                          knifeLength={person.knifeLength || autoforoForm.knifeLength || ''}
                          drugType={person.drugType || autoforoForm.drugType || ''}
                          drugQuantity={person.drugQuantity || autoforoForm.drugQuantity || ''}
                          robberyType={person.robberyType || autoforoForm.robberyType || 'ΛΗΣΤΕΙΑ'}
                          robberyMethod={person.robberyMethod || autoforoForm.robberyMethod || ''}
                          robberyStolenItem={person.robberyStolenItem || autoforoForm.robberyStolenItem || ''}
                          theftType={person.theftType || autoforoForm.theftType || 'ΚΛΟΠΗ'}
                          theftFrom={person.theftFrom || autoforoForm.theftFrom || ''}
                          theftStolenItem={person.theftStolenItem || autoforoForm.theftStolenItem || ''}
                          onUpdateWeapon={(wType, kLen) => {
                            const list = [...autoforoForm.arrestees];
                            list[idx].weaponType = wType;
                            if (kLen !== undefined) {
                              list[idx].knifeLength = kLen;
                            }
                            const formatted = formatWeaponReason(wType, list[idx].knifeLength);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisOpla', false);
                            list[idx].detailsReason = merged;
                            const detected = detectAutoforoPerformanceCategory(merged);
                            setAutoforoForm({
                              ...autoforoForm,
                              arrestees: list,
                              offenseCategory: detected.id,
                              offenseTitle: merged,
                              weaponType: wType,
                              knifeLength: list[idx].knifeLength,
                            });
                          }}
                          onUpdateDrug={(dType, dQty) => {
                            const list = [...autoforoForm.arrestees];
                            list[idx].drugType = dType;
                            if (dQty !== undefined) {
                              list[idx].drugQuantity = dQty;
                            }
                            const formatted = formatDrugReason(dType, list[idx].drugQuantity);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisNarkotika', false);
                            list[idx].detailsReason = merged;
                            const detected = detectAutoforoPerformanceCategory(merged);
                            setAutoforoForm({
                              ...autoforoForm,
                              arrestees: list,
                              offenseCategory: detected.id,
                              offenseTitle: merged,
                              drugType: dType,
                              drugQuantity: list[idx].drugQuantity,
                            });
                          }}
                          onUpdateRobbery={(rType, rMethod, rStolen) => {
                            const list = [...autoforoForm.arrestees];
                            list[idx].robberyType = rType;
                            list[idx].robberyMethod = rMethod;
                            list[idx].robberyStolenItem = rStolen;
                            const formatted = formatRobberyReason(rType, rMethod, rStolen);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisListia', false);
                            list[idx].detailsReason = merged;
                            const detected = detectAutoforoPerformanceCategory(merged);
                            setAutoforoForm({
                              ...autoforoForm,
                              arrestees: list,
                              offenseCategory: detected.id,
                              offenseTitle: merged,
                              robberyType: rType,
                              robberyMethod: rMethod,
                              robberyStolenItem: rStolen,
                            });
                          }}
                          onUpdateTheft={(tType, tFrom, tStolen) => {
                            const list = [...autoforoForm.arrestees];
                            list[idx].theftType = tType;
                            list[idx].theftFrom = tFrom;
                            list[idx].theftStolenItem = tStolen;
                            const formatted = formatTheftReason(tType, tFrom, tStolen);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisKlopesDiarrixeis', false);
                            list[idx].detailsReason = merged;
                            const detected = detectAutoforoPerformanceCategory(merged);
                            setAutoforoForm({
                              ...autoforoForm,
                              arrestees: list,
                              offenseCategory: detected.id,
                              offenseTitle: merged,
                              theftType: tType,
                              theftFrom: tFrom,
                              theftStolenItem: tStolen,
                            });
                          }}
                        />

                        {/* 6 Official Categories selector */}
                        <div className="mt-3 pt-2.5 border-t border-white/10">
                          <label className="text-[11px] text-amber-300 font-bold block mb-1.5 uppercase tracking-wider flex items-center justify-between">
                            <span>Κατηγορία για την Απόδοση (6 Κατηγορίες):</span>
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {OFFICIAL_AUTOFORO_CATEGORIES.map(cat => {
                              const activeCat = autoforoForm.offenseCategory || detectAutoforoPerformanceCategory(person.detailsReason || '').id;
                              const isSelected = activeCat === cat.id;
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => {
                                    setAutoforoForm({
                                      ...autoforoForm,
                                      offenseCategory: cat.id,
                                    });
                                  }}
                                  className={`p-2 rounded-xl text-left border transition active:scale-95 flex flex-col justify-between ${
                                    isSelected
                                      ? 'bg-red-600/90 border-red-300 text-white font-black shadow-md shadow-red-950/50'
                                      : 'bg-slate-950/70 border-white/10 text-slate-300 hover:text-white hover:bg-white/5'
                                  }`}
                                >
                                  <span className="text-xs font-bold leading-tight">{cat.label}</span>
                                  <span className="text-[10px] text-slate-300/80 mt-0.5 line-clamp-1">{cat.description}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sticky Action Footer Bar */}
              <div className="sticky bottom-0 p-3.5 sm:p-4 bg-slate-900/98 border-t border-white/15 flex items-center justify-end gap-3 shrink-0 backdrop-blur-md z-10">
                <button
                  type="button"
                  onClick={() => {
                    setEditingAutoforoId(null);
                    setActiveModal('NONE');
                  }}
                  className="min-h-[48px] px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold border border-white/10 transition active:scale-95 cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={!isAutoforoFormValid}
                  className={`min-h-[48px] px-7 py-2.5 rounded-xl font-bold text-base shadow-lg transition active:scale-95 cursor-pointer ${
                    isAutoforoFormValid
                      ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-950/50 border border-red-400/30 backdrop-blur-md'
                      : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed opacity-50'
                  }`}
                >
                  {editingAutoforoId ? 'Ενημέρωση' : 'Καταχώρηση'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Νέο / Επεξεργασία Όχημα */}
      {activeModal === 'NEW_VEHICLE' && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slideUp">
            {/* Mobile Drag Handle */}
            <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />
            <div className="bg-emerald-950/80 text-white px-5 py-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 text-white">
                <Car className="w-5 h-5 text-emerald-400" />
                {editingVehicleId ? 'Επεξεργασία Ανευρεθέντος Οχήματος' : 'Καταγραφή Ανευρεθέντος Οχήματος'} ({activeStationCode})
              </h3>
              <button 
                onClick={() => {
                  setEditingVehicleId(null);
                  setActiveModal('NONE');
                }} 
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-white/10 font-bold transition text-lg active:scale-95"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleVehicleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
                <div>
                  <TimeInput24
                    value={vehicleForm.time}
                    onChange={t => setVehicleForm({ ...vehicleForm, time: t })}
                    themeColor="emerald"
                    label="Ώρα:"
                  />
                </div>

                <div>
                  <label className="block text-slate-200 font-bold mb-1.5 text-xs sm:text-sm">
                    Οδός: <span className="text-red-400 font-extrabold">*</span>
                  </label>
                  <input
                    type="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="π.χ. ΑΧΑΡΝΩΝ 100"
                    value={vehicleForm.street}
                    onChange={e => setVehicleForm({ ...vehicleForm, street: e.target.value.toUpperCase() })}
                    required
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-slate-950/70 border border-white/20 rounded-xl font-bold text-sm sm:text-base text-white focus:border-emerald-400 focus:outline-hidden"
                  />
                  {!vehicleForm.street?.trim() && (
                    <p className="text-[11px] text-red-400 mt-1 font-semibold">Υποχρεωτικό πεδίο</p>
                  )}
                </div>

                <div>
                  <DepartmentSelector
                    value={vehicleForm.competentDepartment}
                    onChange={dept => setVehicleForm({ ...vehicleForm, competentDepartment: dept })}
                    label="Αρμόδιο Τμήμα:"
                    required={true}
                    themeColor="emerald"
                    idPrefix="vehicle-portal"
                  />
                  {!vehicleForm.competentDepartment?.trim() && (
                    <p className="text-[11px] text-red-400 mt-1 font-semibold">Υποχρεωτικό πεδίο: Παρακαλώ επιλέξτε ή πληκτρολογήστε Τμήμα</p>
                  )}
                </div>

                <div>
                  <label className="block text-slate-200 font-bold mb-1.5 text-xs sm:text-sm">Στοιχεία Κυκλοφορίας:</label>
                  <input
                    type="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="π.χ. ΥΖΟ 1234"
                    value={vehicleForm.plateAndDetails}
                    onChange={e => setVehicleForm({ ...vehicleForm, plateAndDetails: e.target.value.toUpperCase() })}
                    required
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-slate-950/70 border border-white/20 rounded-xl font-bold text-base text-white focus:border-emerald-400 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-slate-200 font-bold mb-1.5 text-xs sm:text-sm">Τύπος Οχήματος:</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.', label: 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.' },
                      { id: 'ΔΙΚΥΚΛΟ', label: 'ΔΙΚΥΚΛΟ' },
                    ].map(t => {
                      const isSelected = vehicleForm.vehicleType === t.id || 
                        (t.id === 'ΑΥΤΟΚΙΝΗΤΟ - Ι.Χ.Φ.' && (vehicleForm.vehicleType === 'ΑΥΤΟΚΙΝΗΤΟ-Ι.Χ., Φ.' || vehicleForm.vehicleType === 'Ι.Χ.Ε.' || vehicleForm.vehicleType === 'ΦΟΡΤΗΓΟ' || vehicleForm.vehicleType === 'Φ/Γ' || vehicleForm.vehicleType === 'ΑΥΤΟΚΙΝΗΤΟ-Ι.Χ.Φ.')) ||
                        (t.id === 'ΔΙΚΥΚΛΟ' && vehicleForm.vehicleType === 'Δ/Κ');
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setVehicleForm({ ...vehicleForm, vehicleType: t.id as any })}
                          className={`min-h-[50px] px-3 py-2 rounded-xl font-bold text-xs sm:text-sm border transition flex items-center justify-center text-center cursor-pointer active:scale-95 ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-300 text-white shadow-md shadow-emerald-950/50 font-black'
                              : 'bg-slate-950/70 border-white/20 text-slate-300 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-200 font-bold mb-1.5 text-xs sm:text-sm">Τρόπος Ανεύρεσης:</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'ΠΕΡΙΠΟΛΙΑ - ΕΛΕΓΧΟΣ', label: 'ΠΕΡΙΠΟΛΙΑ - ΕΛΕΓΧΟΣ' },
                      { id: 'ΣΗΜΑ Κ.Α.Δ.', label: 'ΣΗΜΑ Κ.Α.Δ.' },
                      { id: 'ΚΑΤΑΔΙΩΞΗ', label: 'ΚΑΤΑΔΙΩΞΗ' },
                    ].map(m => {
                      const isSelected = vehicleForm.recoveryMethod === m.id ||
                        (m.id === 'ΠΕΡΙΠΟΛΙΑ - ΕΛΕΓΧΟΣ' && (vehicleForm.recoveryMethod === 'ΑΥΤΟΤΕΛΩΣ' || vehicleForm.recoveryMethod === 'ΑΝΕΥΡΕΘΕΝ' || vehicleForm.recoveryMethod === 'ΚΛΑΠΕΝ' || !vehicleForm.recoveryMethod)) ||
                        (m.id === 'ΣΗΜΑ Κ.Α.Δ.' && vehicleForm.recoveryMethod === 'ΚΑΤΟΠΙΝ ΣΗΜΑΤΟΣ') ||
                        (m.id === 'ΚΑΤΑΔΙΩΞΗ' && (vehicleForm.recoveryMethod === 'ΜΕ ΣΥΛΛΗΨΗ' || vehicleForm.recoveryMethod === 'ΚΑΤΑΣΧΕΘΕΝ'));
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setVehicleForm({ ...vehicleForm, recoveryMethod: m.id as any })}
                          className={`min-h-[50px] px-2.5 py-2 rounded-xl font-bold text-xs sm:text-sm border transition flex items-center justify-center text-center cursor-pointer active:scale-95 ${
                            isSelected
                              ? 'bg-blue-600 border-blue-300 text-white shadow-md shadow-blue-950/50 font-black'
                              : 'bg-slate-950/70 border-white/20 text-slate-300 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sticky Action Footer Bar */}
              <div className="sticky bottom-0 p-3.5 sm:p-4 bg-slate-900/98 border-t border-white/15 flex items-center justify-end gap-3 shrink-0 backdrop-blur-md z-10">
                <button
                  type="button"
                  onClick={() => {
                    setEditingVehicleId(null);
                    setActiveModal('NONE');
                  }}
                  className="min-h-[48px] px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold border border-white/10 transition active:scale-95 cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={!isVehicleFormValid}
                  className={`min-h-[48px] px-7 py-2.5 rounded-xl font-bold text-base shadow-lg transition active:scale-95 cursor-pointer ${
                    isVehicleFormValid
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/50 border border-emerald-400/30 backdrop-blur-md'
                      : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed opacity-50'
                  }`}
                >
                  {editingVehicleId ? 'Ενημέρωση' : 'Καταχώρηση'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Υποβολή Απόδοσης Βάρδιας (With All 6 Autofora Categories & Vehicles) */}
      {activeModal === 'SUBMIT_PERFORMANCE' && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slideUp">
            {/* Mobile Drag Handle */}
            <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />
            <div className="bg-blue-950/80 text-white px-5 py-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 text-white">
                <FileCheck2 className="w-5 h-5 text-blue-400" />
                {currentPerf.submitted ? 'Ενημέρωση Απόδοσης Βάρδιας' : 'Υποβολή Απόδοσης Βάρδιας'} ({activeStationCode})
              </h3>
              <button 
                onClick={() => setActiveModal('NONE')} 
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-white/10 font-bold transition text-lg active:scale-95"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleFinalPerformanceSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
                {/* Auto-Sync Summary Card */}
                <div className="p-3.5 bg-blue-500/10 border border-blue-400/20 rounded-2xl space-y-2 backdrop-blur-md">
                  <div className="flex items-center gap-2 font-bold text-blue-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Αυτόματος Έλεγχος & Ταύτιση από Καταγραφές</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-slate-950/50 p-2 rounded-xl border border-white/10">
                      <span className="text-[10px] text-slate-400 block">Προσαγωγές</span>
                      <strong className="text-sm font-mono text-amber-300">{totalLoggedProsagoges}</strong>
                    </div>
                    <div className="bg-slate-950/50 p-2 rounded-xl border border-white/10">
                      <span className="text-[10px] text-slate-400 block">Αυτόφωρα</span>
                      <strong className="text-sm font-mono text-red-300">{totalLoggedAutoforaArrests}</strong>
                    </div>
                    <div className="bg-slate-950/50 p-2 rounded-xl border border-white/10">
                      <span className="text-[10px] text-slate-400 block">Ανευρέσεις</span>
                      <strong className="text-sm font-mono text-emerald-300">{totalLoggedVehicles}</strong>
                    </div>
                  </div>
                </div>

                {/* Counters Section */}
                <div className="space-y-4">
                  {/* 1. Σήματα & Έλεγχοι */}
                  <div className="space-y-2.5">
                    <span className="font-bold text-white uppercase tracking-wider block border-b border-white/10 pb-1.5 text-xs sm:text-sm">
                      1. Σήματα Κέντρου & Έλεγχοι
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-2xl border border-white/15 gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Σήματα Κέντρου:</span>
                        {renderCounterControl('smataKentrou')}
                      </div>

                      <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-2xl border border-white/15 gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Έλεγχοι Οχημάτων:</span>
                        {renderCounterControl('elegxoiOximaton')}
                      </div>

                      <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-2xl border border-white/15 gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Έλεγχοι Ημεδαπών:</span>
                        {renderCounterControl('elegxoiAtomonImedapoi')}
                      </div>

                      <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-2xl border border-white/15 gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Έλεγχοι Αλλοδαπών:</span>
                        {renderCounterControl('elegxoiAtomonAllodapoi')}
                      </div>
                    </div>
                  </div>

                  {/* 2. Προσαγωγές (Αυτόματη Ταύτιση) */}
                  <div className="space-y-2.5">
                    <span className="font-bold text-white uppercase tracking-wider block border-b border-white/10 pb-1.5 text-xs sm:text-sm">
                      2. Προσαγωγές (Αυτόματη Ταύτιση)
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-amber-500/10 p-3.5 rounded-2xl border border-amber-400/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-amber-300 block text-xs sm:text-sm">Ημεδαποί</span>
                          <span className="text-[10px] text-amber-200/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-xl text-amber-200">
                          {loggedImedapoiProsagoges}
                        </span>
                      </div>

                      <div className="bg-amber-500/10 p-3.5 rounded-2xl border border-amber-400/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-amber-300 block text-xs sm:text-sm">Αλλοδαποί</span>
                          <span className="text-[10px] text-amber-200/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-xl text-amber-200">
                          {loggedAllodapoiProsagoges}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3. Μηνύσεις Γενικά */}
                  <div className="space-y-2.5">
                    <span className="font-bold text-white uppercase tracking-wider block border-b border-white/10 pb-1.5 text-xs sm:text-sm">
                      3. Μηνύσεις Γενικά (εκτός Κ.Ο.Κ.)
                    </span>
                    <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-2xl border border-white/15 gap-2">
                      <span className="font-semibold text-slate-200 text-xs sm:text-sm">Μηνύσεις Γενικά (εκτός ΚΟΚ):</span>
                      {renderCounterControl('minyseisGenika')}
                    </div>
                  </div>

                  {/* 4. Τροχονομικές Παραβάσεις (Κ.Ο.Κ.) */}
                  <div className="space-y-2.5">
                    <span className="font-bold text-white uppercase tracking-wider block border-b border-white/10 pb-1.5 text-xs sm:text-sm">
                      4. Τροχονομικές Παραβάσεις (Κ.Ο.Κ.)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex items-center justify-between bg-blue-500/10 p-3 rounded-2xl border border-blue-400/20 backdrop-blur-md gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Point System:</span>
                        {renderCounterControl('troxPointSystem')}
                      </div>

                      <div className="flex items-center justify-between bg-blue-500/10 p-3 rounded-2xl border border-blue-400/20 backdrop-blur-md gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Λοιπές Κλήσεις:</span>
                        {renderCounterControl('troxLoipesKliseis')}
                      </div>

                      <div className="flex items-center justify-between bg-blue-500/10 p-3 rounded-2xl border border-blue-400/20 backdrop-blur-md gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Σταθμεύσεις:</span>
                        {renderCounterControl('troxStathmefseis')}
                      </div>

                      <div className="flex items-center justify-between bg-blue-500/10 p-3 rounded-2xl border border-blue-400/20 backdrop-blur-md gap-2">
                        <span className="font-semibold text-slate-200 text-xs sm:text-sm">Μηνύσεις Κ.Ο.Κ.:</span>
                        {renderCounterControl('troxMynyseisKOK')}
                      </div>
                    </div>
                  </div>

                  {/* 5. Συλλήψεις Αυτοφώρων (Αυτόματη Καταμέτρηση) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-bold text-red-300 uppercase tracking-wider text-xs sm:text-sm">
                        5. Συλλήψεις Αυτοφώρων (Αυτόματη Καταμέτρηση)
                      </span>
                      <span className="text-[11px] font-mono text-red-200 font-bold bg-red-500/20 px-2 py-0.5 rounded-lg border border-red-400/30">
                        Σύνολο: {totalLoggedAutoforaArrests}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για ληστεία</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisListia}
                        </span>
                      </div>

                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για αρπαγή τσάντας</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisArpagiTsantas}
                        </span>
                      </div>

                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για κατοχή όπλων κ.λπ.</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisOpla}
                        </span>
                      </div>

                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για κατοχή ναρκωτικών</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisNarkotika}
                        </span>
                      </div>

                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για κλοπές-διαρρήξεις</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisKlopesDiarrixeis}
                        </span>
                      </div>

                      <div className="bg-red-950/30 p-3 rounded-2xl border border-red-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Για λοιπά αυτόφωρα</span>
                          <span className="text-[10px] text-red-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-red-200">
                          {loggedSyllipseisLoipaAdikimata}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 6. Ανευρέσεις Οχημάτων (Αυτόματη Καταμέτρηση) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider text-xs sm:text-sm">
                        6. Ανευρέσεις Οχημάτων (Αυτόματη Καταμέτρηση)
                      </span>
                      <span className="text-[11px] font-mono text-emerald-200 font-bold bg-emerald-500/20 px-2 py-0.5 rounded-lg border border-emerald-400/30">
                        Σύνολο: {totalLoggedVehicles}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-emerald-950/30 p-3 rounded-2xl border border-emerald-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Αυτοκίνητο - Ι.Χ.Φ.</span>
                          <span className="text-[10px] text-emerald-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-emerald-200">
                          {loggedAftokinitaCount}
                        </span>
                      </div>

                      <div className="bg-emerald-950/30 p-3 rounded-2xl border border-emerald-500/20 flex items-center justify-between backdrop-blur-md">
                        <div>
                          <span className="font-bold text-slate-200 text-xs sm:text-sm block">Δίκυκλο</span>
                          <span className="text-[10px] text-emerald-300/70">Από καταγραφές</span>
                        </div>
                        <span className="font-mono font-black text-lg text-emerald-200">
                          {loggedDikyKlaCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Action Footer Bar */}
              <div className="sticky bottom-0 p-3.5 sm:p-4 bg-slate-900/98 border-t border-white/15 flex items-center justify-end gap-3 shrink-0 backdrop-blur-md z-10">
                <button
                  type="button"
                  onClick={() => setActiveModal('NONE')}
                  className="min-h-[48px] px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold border border-white/10 transition active:scale-95 cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  className="min-h-[48px] flex items-center gap-2 px-6 sm:px-8 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-base shadow-lg shadow-blue-950/50 border border-blue-400/30 backdrop-blur-md transition active:scale-95 cursor-pointer"
                >
                  <Send className="w-5 h-5" />
                  <span>{currentPerf.submitted ? 'Ενημέρωση Απόδοσης' : 'Υποβολή Απόδοσης'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
