import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useShift } from '../context/ShiftContext';
import { AmeshDrashEmblem } from './AmeshDrashEmblem';
import {
  Radio,
  KeyRound,
  Calendar,
  Clock,
  Check,
  Share2,
  Lock,
  Copy,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Unlock,
  AlertTriangle,
  X,
  Plus,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { PreviousShiftsModal } from './Secretariat/PreviousShiftsModal';
import { PinLockScreen } from './Secretariat/PinLockScreen';
import { FlashAlertManagerModal } from './Secretariat/FlashAlertManagerModal';
import { StationClaimsManagerModal } from './Secretariat/StationClaimsManagerModal';
import { PatrolFlashAlertModal } from './Portal/PatrolFlashAlertModal';
import { getShiftChronologicalKey } from '../data/scheduleHelper';
import { normalizeStationCode, isStationEqual } from '../utils/textUtils';
import { Flame, Bell } from 'lucide-react';

interface HeaderProps {
  onOpenShiftManager: (mode: 'REGISTER' | 'EDIT') => void;
  onOpenCentralMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenShiftManager,
  onOpenCentralMenu,
}) => {
  const {
    shift,
    shiftsList,
    activeRole,
    setActiveRole,
    isPortalLink,
    isSecretariatAuth,
    verifySecretariatPin,
    logoutSecretariat,
    selectShift,
    lockShift,
    unlockShift,
    liveShiftId,
    viewingShiftId,
    isViewingHistorical,
    returnToLiveShift,
    setAsGlobalLiveShift,
  } = useShift();

  const [showPinModal, setShowPinModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showPreviousShiftsModal, setShowPreviousShiftsModal] = useState(false);
  const [showStationClaimsModal, setShowStationClaimsModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState<'PORTAL' | 'SECRETARIAT' | null>(null);

  // Service Lock States
  const [showLockShiftConfirm, setShowLockShiftConfirm] = useState(false);
  const [showUnlockShiftModal, setShowUnlockShiftModal] = useState(false);
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [isLocking, setIsLocking] = useState(false);

  const handleRoleChange = (role: 'SECRETARIAT' | 'PATROL') => {
    if (role === 'SECRETARIAT') {
      if (!isSecretariatAuth) {
        setShowPinModal(true);
        return;
      }
    }
    setActiveRole(role);
  };

  const handleConfirmLockShift = async () => {
    setIsLocking(true);
    await lockShift();
    setIsLocking(false);
    setShowLockShiftConfirm(false);
  };

  const handleUnlockShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUnlocking(true);
    setUnlockError('');
    const res = await unlockShift(unlockPinInput);
    setIsUnlocking(false);
    if (res.success) {
      setShowUnlockShiftModal(false);
      setUnlockPinInput('');
    } else {
      setUnlockError(res.error || 'Λανθασμένος κωδικός PIN');
    }
  };

  const getShiftBadge = () => {
    switch (shift.shiftType) {
      case 'MORNING':
        return { label: 'Πρωινή (05:30-13:00)', bg: 'bg-amber-500/20 text-amber-300 border-amber-400/40' };
      case 'AFTERNOON':
        return { label: 'Απογευματινή (13:00-21:00)', bg: 'bg-sky-500/20 text-sky-200 border-sky-400/50' };
      case 'NIGHT':
      case 'NIGHT_1':
      case 'NIGHT_2':
        return { label: 'Νυχτερινή (21:00-05:30)', bg: 'bg-purple-600/30 text-purple-200 border-purple-400/50' };
      case 'CUSTOM':
      default:
        return { label: shift.timeRange ? `Βάρδια: ${shift.timeRange}` : 'Ειδική Βάρδια', bg: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40' };
    }
  };

  const badge = getShiftBadge();

  const copyLink = (type: 'PORTAL' | 'SECRETARIAT') => {
    const origin = window.location.origin + window.location.pathname.replace(/\/$/, '');
    const url = type === 'PORTAL' ? `${origin}?portal=true` : `${origin}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(type);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  // If in dedicated Patrol Portal mode (opened via portal link or switched to portal)
  if (isPortalLink || activeRole === 'PATROL') {
    return (
      <header className="bg-slate-950/95 backdrop-blur-2xl text-white border-b border-white/10 sticky top-0 z-40 shadow-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Unit emblem and Patrol title - WITHOUT gold outer box */}
          <div className="flex items-center gap-3.5">
            <AmeshDrashEmblem size="md" className="shrink-0 drop-shadow-md" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xs sm:text-sm lg:text-base font-black tracking-wider text-white uppercase drop-shadow-sm font-sans">
                  Α' ΥΠΟΔΙΕΥΘΥΝΣΗ ΠΕΡΙΠΟΛΙΚΩΝ
                </h1>
                <span className="px-2.5 py-0.5 rounded-lg bg-blue-600/30 border border-blue-400/40 text-blue-300 text-[10px] font-black uppercase tracking-wider font-mono">
                  Α' ΑΛΛΑΓΗ
                </span>
              </div>
              <p className="text-[10px] text-slate-300 font-medium tracking-wide mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span className="text-[9.5px] sm:text-[10px] text-slate-300 font-medium">Διεύθυνση Άμεσης Δράσης Αττικής</span>
                <span className="text-slate-500">•</span>
                <span className="text-amber-300 font-bold text-[10px] sm:text-[10.5px]">Πύλη Πληρωμάτων Περιπολικών</span>
                <span className="text-slate-500 hidden sm:inline">•</span>
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                  <Check className="w-2.5 h-2.5 text-emerald-400 font-bold" />
                  <span>Online Σύνδεση</span>
                </span>
              </p>
            </div>
          </div>

          {/* Current Date and Shift Badge (Patrol crews only see shift info, strictly fixed width to prevent jitter) */}
          <div className="flex items-center gap-2.5 bg-slate-900/95 border border-amber-400/35 backdrop-blur-md rounded-2xl px-3.5 py-1.5 text-xs shadow-lg">
            <div className="w-[155px] shrink-0 flex items-center justify-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="font-black text-white font-mono text-sm tracking-wide tabular-nums whitespace-nowrap text-center">
                {shift.date}
              </span>
            </div>
            <span className="text-white/20 font-bold shrink-0">•</span>
            <div className="w-[185px] shrink-0 flex items-center justify-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <span className={`w-full text-center px-2 py-0.5 rounded-xl text-xs font-black border font-mono tracking-tight shadow-xs whitespace-nowrap truncate ${badge.bg}`}>
                {badge.label}
              </span>
            </div>
          </div>
        </div>
      </header>
    );
  }

  // Secretariat Mode Header
  const totalArrests = shift.autofora.reduce((sum, a) => sum + a.arrestCount, 0);
  const totalProsagoges = shift.prosagoges.reduce((sum, p) => sum + p.count, 0);
  const totalRecoveries = shift.recoveredVehicles.length;

  // When Secretariat is locked (waiting for PIN entry), show only clean header with no edit buttons, ribbons or actions
  if (!isSecretariatAuth) {
    return (
      <header className="bg-slate-950/95 backdrop-blur-2xl text-white border-b border-white/10 sticky top-0 z-40 shadow-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          {/* Authentic Unit Badge + Title matching screenshot */}
          <div className="flex items-center gap-3 shrink-0">
            <AmeshDrashEmblem size="md" className="shrink-0 drop-shadow-md" />
            <div className="flex flex-col text-left leading-tight">
              <span className="text-xs sm:text-sm font-black tracking-wider text-white uppercase font-sans">
                ΔΙΕΥΘΥΝΣΗ ΑΜΕΣΗΣ ΔΡΑΣΗΣ ΑΤΤΙΚΗΣ
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-300 font-medium tracking-wide mt-0.5">
                Α' ΥΠ/ΝΣΗ - Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ
              </span>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider font-sans shadow-xs">
                  ΓΡΑΜΜΑΤΕΙΑ
                </span>
                <span className="text-amber-400 flex items-center gap-1 text-[11px] font-bold">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>Κλειδωμένο Σύστημα</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-slate-950/90 backdrop-blur-2xl text-white border-b border-white/10 sticky top-0 z-40 shadow-2xl">
      {/* Viewing Mode Notification Bar (when viewing a historical shift) */}
      {isViewingHistorical && (
        <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 border-b border-indigo-500/50 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm animate-fadeIn shadow-inner">
          <div className="flex items-center gap-2.5 text-indigo-200">
            <div className="w-6 h-6 rounded-lg bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center shrink-0">
              <Eye className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
            </div>
            <span>
              <strong className="text-white font-black uppercase tracking-wide">Λειτουργία Προβολής Ιστορικού:</strong>{' '}
              <span className="text-indigo-300">Προβάλλετε τη βάρδια</span>{' '}
              <strong className="text-amber-300 font-mono font-bold">{shift.date} ({shift.timeRange})</strong>.
              <span className="text-slate-400 text-xs ml-1 hidden md:inline">(Τα συνδεδεμένα περιπολικά παραμένουν στη Live βάρδια)</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={returnToLiveShift}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-950/50 active:scale-95"
              title="Επιστροφή στην τρέχουσα Live βάρδια"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Επιστροφή στη Live Βάρδια</span>
            </button>
            <button
              type="button"
              onClick={() => setAsGlobalLiveShift(shift.id)}
              className="px-3 py-1 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border border-emerald-400/40 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
              title="Ορισμός αυτής της βάρδιας ως τρέχουσα ενεργή για όλα τα περιπολικά"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              <span>Ορισμός ως Live Βάρδια</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Top Header Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row items-center justify-between gap-3">
        {/* Left: Authentic Unit Badge + Stacked Title */}
        <div className="flex items-center gap-3 shrink-0 lg:w-[280px]">
          <AmeshDrashEmblem size="md" className="cursor-pointer hover:scale-105 transition transform drop-shadow-md shrink-0" />
          <div className="flex flex-col text-left leading-tight">
            <span className="text-[11px] sm:text-xs font-black tracking-wider text-white uppercase font-sans">
              ΕΛΛΗΝΙΚΗ ΑΣΤΥΝΟΜΙΑ
            </span>
            <span className="text-[11px] sm:text-xs font-black tracking-wider text-white uppercase font-sans">
              ΔΙΕΥΘΥΝΣΗ ΑΜΕΣΗΣ ΔΡΑΣΗΣ ΑΤΤΙΚΗΣ
            </span>
            <span className="text-[9.5px] sm:text-[10px] text-slate-300 font-medium tracking-wide mt-0.5">
              Α' ΥΠΟΔΙΕΥΘΥΝΣΗ ΠΕΡΙΠΟΛΙΚΩΝ
            </span>
            <span className="inline-block mt-1 w-fit px-2 py-0.5 rounded-md bg-blue-600/35 border border-blue-400/50 text-blue-200 text-[10px] font-black uppercase tracking-wider font-sans shadow-xs">
              Α' ΑΛΛΑΓΗ ΠΕΡΙΠΟΛΙΚΩΝ
            </span>
            <span className="inline-block mt-1 w-fit px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider font-sans shadow-xs">
              ΓΡΑΜΜΑΤΕΙΑ
            </span>
          </div>
        </div>

        {/* Center: Shift Switcher with Navigation Arrows (< and >) */}
        {(() => {
          const activeShiftIndex = shiftsList.findIndex(
            s => s.id === shift.id || (s.date === shift.date && s.timeRange === shift.timeRange) || getShiftChronologicalKey(s) === getShiftChronologicalKey(shift)
          );
          const hasPrev = activeShiftIndex > 0;
          const hasNext = activeShiftIndex >= 0 && activeShiftIndex < shiftsList.length - 1;
          const isLocked = Boolean(shift.isLocked || shift.status === 'LOCKED');
          const hasStations = Boolean(
            shift.stations &&
            ((shift.stations.aKentros && shift.stations.aKentros.length > 0) ||
             (shift.stations.bKentros && shift.stations.bKentros.length > 0) ||
             (shift.stations.eKentros && shift.stations.eKentros.length > 0) ||
             (shift.stations.akinhta && shift.stations.akinhta.filter(a => a && a.code && a.code.trim()).length > 0))
          );
          const isRegistered = isLocked || (shift.isRegistered === true && shift.status !== 'UNREGISTERED' && hasStations);
          const isUnregistered = !isRegistered || shift.status === 'UNREGISTERED';

          return (
            <div className="flex flex-col items-center justify-center shrink-0 pt-1.5 sm:pt-2 my-0.5 select-none mx-auto">
              {/* Top Row: Navigation Arrows + Date & Shift Badge */}
              <div className="flex items-center gap-2">
                {/* Left Arrow (Previous Shift) */}
                <button
                  type="button"
                  onClick={() => {
                    if (hasPrev && activeShiftIndex > 0) {
                      const prevDuty = shiftsList[activeShiftIndex - 1];
                      if (prevDuty) {
                        selectShift(prevDuty.id);
                      }
                    }
                  }}
                  disabled={!hasPrev}
                  className={`w-9 h-9 shrink-0 rounded-2xl border transition backdrop-blur-md flex items-center justify-center ${
                    hasPrev
                      ? 'bg-slate-900/90 border-blue-400/40 text-blue-300 hover:bg-blue-600 hover:text-white cursor-pointer shadow-md active:scale-95'
                      : 'bg-slate-900/30 border-white/5 text-slate-600 cursor-not-allowed opacity-30'
                  }`}
                  title={
                    hasPrev
                      ? `Προηγούμενη Βάρδια: ${shiftsList[activeShiftIndex - 1]?.date} (${shiftsList[activeShiftIndex - 1]?.timeRange})`
                      : 'Πρώτη Υπηρεσία (01/09/2026) - Δεν υπάρχει προηγούμενη βάρδια'
                  }
                >
                  <ChevronLeft className="w-5 h-5 shrink-0" />
                </button>

                {/* Date & Shift Badge Box with STRICT FIXED WIDTH & FIXED SLOTS - Clicking opens Central Menu */}
                <div
                  onClick={onOpenCentralMenu}
                  className="w-[490px] sm:w-[550px] shrink-0 flex items-center justify-between bg-slate-900/95 border-2 border-blue-400/40 hover:border-blue-400 backdrop-blur-xl rounded-2xl px-3 sm:px-4 py-1.5 shadow-xl shadow-blue-950/50 cursor-pointer transition group"
                  title="Κάντε κλικ για άνοιγμα του Κεντρικού Μενού Βαρδιών"
                >
                  {/* Fixed Date Slot: 195px on sm */}
                  <div className="w-[170px] sm:w-[195px] shrink-0 flex items-center justify-center gap-1.5">
                    <Calendar className="w-5 h-5 text-blue-400 shrink-0 group-hover:scale-105 transition" />
                    <span className="font-black text-white font-mono text-base sm:text-lg tracking-wider tabular-nums whitespace-nowrap text-center">
                      {shift.date}
                    </span>
                  </div>

                  {/* Strictly centered invariant dot */}
                  <span className="text-white/30 font-bold text-base sm:text-lg shrink-0 px-1 select-none">•</span>

                  {/* Fixed Shift Badge Slot: 275px on sm (plenty of room for afternoon) */}
                  <div className="w-[235px] sm:w-[275px] shrink-0 flex items-center justify-center gap-1.5">
                    <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                    <span className={`w-full text-center px-2 py-0.5 sm:py-1 rounded-xl text-xs sm:text-sm font-black border font-mono tracking-tight shadow-md whitespace-nowrap truncate ${badge.bg}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>

                {/* Right Arrow (Next Shift) */}
                <button
                  type="button"
                  onClick={() => {
                    if (hasNext) {
                      selectShift(shiftsList[activeShiftIndex + 1].id);
                    }
                  }}
                  disabled={!hasNext}
                  className={`w-9 h-9 shrink-0 rounded-2xl border transition backdrop-blur-md flex items-center justify-center ${
                    hasNext
                      ? 'bg-slate-900/90 border-blue-400/40 text-blue-300 hover:bg-blue-600 hover:text-white cursor-pointer shadow-md active:scale-95'
                      : 'bg-slate-900/30 border-white/5 text-slate-600 cursor-not-allowed opacity-30'
                  }`}
                  title={
                    hasNext
                      ? `Επόμενη Βάρδια: ${shiftsList[activeShiftIndex + 1]?.date} (${shiftsList[activeShiftIndex + 1]?.timeRange})`
                      : 'Δεν υπάρχει επόμενη βάρδια'
                  }
                >
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>

              {/* Bottom Row under the Date: [Κλείδωμα/Ξεκλείδωμα] [Κατάσταση] [Δήλωση/Επεξεργασία] */}
              <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                {/* 1. Κλείδωμα/Ξεκλείδωμα Βάρδιας */}
                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockError('');
                      setUnlockPinInput('');
                      setShowUnlockShiftModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-xl border border-red-400/50 text-xs font-black transition shadow-md shadow-red-950/60 cursor-pointer animate-pulse"
                    title="Η βάρδια είναι κλειδωμένη. Κάντε κλικ για ξεκλείδωμα με PIN."
                  >
                    <Unlock className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Ξεκλείδωμα</span>
                  </button>
                ) : !isRegistered ? (
                  <button
                    type="button"
                    disabled
                    className="flex items-center gap-1.5 px-3 py-1 bg-slate-800/40 text-slate-500 rounded-xl border border-white/5 text-xs font-bold cursor-not-allowed opacity-50"
                    title="Πρώτα πρέπει να δηλωθεί η βάρδια"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Κλείδωμα</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowLockShiftConfirm(true)}
                    className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 hover:text-white rounded-xl border border-amber-400/40 text-xs font-bold transition shadow-xs cursor-pointer hover:scale-102"
                    title="Κλείδωμα βάρδιας (αποτροπή τροποποιήσεων)"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Κλείδωμα</span>
                  </button>
                )}

                {/* 2. Κατάσταση Βάρδιας */}
                {isViewingHistorical ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-xs font-black font-mono shadow-xs" title="Προβολή παλαιότερης/άλλης βάρδιας (Viewing Mode)">
                    <Eye className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    ΠΡΟΒΟΛΗ
                  </span>
                ) : isLocked ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-500/20 text-red-300 border border-red-500/40 text-xs font-black font-mono shadow-xs">
                    <Lock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    ΚΛΕΙΔΩΜΕΝΗ
                  </span>
                ) : isUnregistered ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-800/90 text-slate-300 border border-slate-600/50 text-xs font-black font-mono shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                    ΑΚΑΤΑΧΩΡΙΤΗ
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-black font-mono shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    LIVE
                  </span>
                )}

                {/* 3. Καταχώρηση / Επεξεργασία Σταθμών & Δύναμης */}
                {!isRegistered ? (
                  isLocked ? (
                    <button
                      type="button"
                      disabled
                      className="flex items-center gap-1.5 px-3 py-1 bg-slate-800/40 text-slate-500 rounded-xl border border-white/5 text-xs font-bold cursor-not-allowed opacity-50"
                      title="Η βάρδια είναι κλειδωμένη"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Καταχώρηση Βάρδιας</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenShiftManager('REGISTER')}
                      className="flex items-center gap-1.5 px-3.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-xl border border-blue-400/40 text-xs font-bold transition shadow-md shadow-blue-950/40 cursor-pointer hover:scale-102"
                      title="Καταχώρηση σταθμών και δύναμης για αυτή τη βάρδια"
                    >
                      <Plus className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>Καταχώρηση Βάρδιας</span>
                    </button>
                  )
                ) : (
                  isLocked ? (
                    <button
                      type="button"
                      disabled
                      className="flex items-center gap-1.5 px-3 py-1 bg-slate-800/40 text-slate-500 rounded-xl border border-white/5 text-xs font-bold cursor-not-allowed opacity-50"
                      title="Η βάρδια είναι κλειδωμένη"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Επεξεργασία</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenShiftManager('EDIT')}
                      className="flex items-center gap-1.5 px-3.5 py-1 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 hover:text-white rounded-xl border border-amber-400/40 text-xs font-bold transition shadow-xs cursor-pointer hover:scale-102"
                      title="Επεξεργασία σταθμών και δύναμης"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Επεξεργασία</span>
                    </button>
                  )
                )}

                {/* 4. Κατάσταση Υποβολών Σταθμών (από τα δεδομένα βάρδιας, 0 Firebase reads) */}
                {(() => {
                  const rosterStations = Array.from(
                    new Set([
                      ...(shift.stations?.aKentros || []).map(normalizeStationCode),
                      ...(shift.stations?.bKentros || []).map(normalizeStationCode),
                      ...(shift.stations?.eKentros || []).map(normalizeStationCode),
                      ...(shift.stations?.akinhta || []).map(a => normalizeStationCode(a.code)),
                    ])
                  ).filter(Boolean);
                  const submittedCount = rosterStations.filter(code => {
                    const pKey = Object.keys(shift.performances || {}).find(k => isStationEqual(k, code));
                    return Boolean(pKey && shift.performances[pKey]?.submitted);
                  }).length;
                  return (
                    <button
                      type="button"
                      onClick={() => setShowStationClaimsModal(true)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold transition shadow-xs cursor-pointer hover:scale-102 ${
                        submittedCount > 0
                          ? 'bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border-emerald-400/50 shadow-emerald-950/40'
                          : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-white/10'
                      }`}
                      title="Προβολή κατάστασης υποβολών & δραστηριότητας σταθμών από την Πύλη"
                    >
                      <Radio className={`w-3.5 h-3.5 ${submittedCount > 0 ? 'text-emerald-400' : 'text-slate-400'}`} />
                      <span>Σταθμοί</span>
                      <span className={`px-1.5 py-0.2 rounded-full border text-[10.5px] font-mono font-black ${
                        submittedCount > 0
                          ? 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                          : 'bg-slate-700 border-slate-600 text-slate-300'
                      }`}>
                        {submittedCount}/{rosterStations.length}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>
          );
        })()}

        {/* Right Section: Two-tier compact command actions */}
        <div className="flex flex-col items-stretch gap-1.5 shrink-0">
          {/* Top Tier: Portal Switcher Button */}
          <button
            onClick={() => setActiveRole('PATROL')}
            className="w-full h-8 flex items-center justify-center gap-1.5 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl border border-blue-400/50 text-xs font-black transition shadow-md shadow-blue-950/50 backdrop-blur-md cursor-pointer hover:scale-102"
            title="Μετάβαση στην Πύλη Πληρωμάτων Περιπολικών"
          >
            <Radio className="w-3.5 h-3.5 text-white" />
            <span>Πύλη Περιπολικών</span>
          </button>

          {/* Bottom Tier: Share & Exit Buttons side by side */}
          <div className="flex items-center gap-1.5 w-full">
            <button
              onClick={() => setShowShareModal(true)}
              className="flex-1 h-7.5 flex items-center justify-center gap-1.5 px-2.5 bg-slate-900/90 hover:bg-slate-800 text-blue-300 hover:text-white rounded-xl border border-blue-400/40 text-[11px] font-bold transition shadow-xs backdrop-blur-md cursor-pointer hover:scale-102 whitespace-nowrap"
              title="Κοινή χρήση συνδέσμου Πύλης (/portal)"
            >
              <Share2 className="w-3.5 h-3.5 text-blue-400" />
              <span>Κοινοποίηση</span>
            </button>

            {isSecretariatAuth && (
              <button
                onClick={logoutSecretariat}
                className="flex-1 h-7.5 flex items-center justify-center gap-1.5 px-2.5 bg-slate-800/80 hover:bg-amber-500/20 text-slate-200 hover:text-amber-200 rounded-xl border border-white/20 hover:border-amber-400/40 text-[11px] font-bold transition shadow-xs backdrop-blur-md cursor-pointer group whitespace-nowrap"
                title="Έξοδος από τη Γραμματεία"
              >
                <div className="w-3.5 h-3.5 rounded-md bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:scale-110 transition shrink-0">
                  <KeyRound className="w-2.5 h-2.5" />
                </div>
                <span>Έξοδος</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Force & Operational Summary Ribbon */}
      <div className="bg-slate-950/60 backdrop-blur-md border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-medium">Παρούσα:</span>
              <span className="font-extrabold text-white bg-blue-500/20 border border-blue-400/30 px-2 py-0.5 rounded-lg text-xs backdrop-blur-xs font-mono">
                {shift.force.parousa}
              </span>
              <span className="text-[11px] text-slate-400">
                (Τομείς: <strong className="text-slate-200">{shift.force.seTomeis}</strong> | Ακίνητοι: <strong className="text-slate-200">{shift.force.akinhtoi}</strong> | Εσωτ. Υπηρ.: <strong className="text-slate-200">{shift.force.esoterikiYpiresia}</strong>)
              </span>
            </div>
            <div className="hidden sm:inline-block text-white/20">•</div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Κωλυόμενοι:</span>
              <span className="font-bold text-amber-300 font-mono">{shift.force.kolyomenoi}</span>
              <span className="text-slate-400">| Υπάρχουσα:</span>
              <span className="font-bold text-emerald-300 font-mono">{shift.force.yparxousa}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Αυτόφωρα:</span>
              <span className={`font-bold px-2 py-0.5 rounded-lg text-xs font-mono border backdrop-blur-xs ${
                totalArrests > 0 ? 'bg-red-500/20 border-red-400/40 text-red-300' : 'bg-white/5 border-white/10 text-slate-400'
              }`}>
                {totalArrests}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Προσαγωγές:</span>
              <span className={`font-bold px-2 py-0.5 rounded-lg text-xs font-mono border backdrop-blur-xs ${
                totalProsagoges > 0 ? 'bg-amber-500/20 border-amber-400/40 text-amber-300' : 'bg-white/5 border-white/10 text-slate-400'
              }`}>
                {totalProsagoges}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Ανευρέσεις:</span>
              <span className={`font-bold px-2 py-0.5 rounded-lg text-xs font-mono border backdrop-blur-xs ${
                totalRecoveries > 0 ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300' : 'bg-white/5 border-white/10 text-slate-400'
              }`}>
                {totalRecoveries}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <PreviousShiftsModal
        isOpen={showPreviousShiftsModal}
        onClose={() => setShowPreviousShiftsModal(false)}
        onOpenNewShiftModal={() => onOpenShiftManager('REGISTER')}
      />

      {showPinModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-md">
            <PinLockScreen
              verifyPin={verifySecretariatPin}
              onSuccess={() => {
                setShowPinModal(false);
                setActiveRole('SECRETARIAT');
              }}
              isModal={true}
              onCancel={() => setShowPinModal(false)}
            />
          </div>
        </div>,
        document.body
      )}

      {/* Share / Access Links Modal */}
      {showShareModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-white/20 rounded-3xl p-6 max-w-lg w-full space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Share2 className="w-5 h-5 text-blue-400" />
                <h3 className="font-extrabold text-white text-base">Κοινή Χρήση Συνδέσμων Πρόσβασης</h3>
              </div>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Patrol Portal Link */}
              <div className="p-3.5 bg-slate-950/80 rounded-2xl border border-blue-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-300">1. Πύλη Περιπολικών (Portal - Πληρώματα)</span>
                  <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full border border-blue-400/30">
                    Χωρίς PIN
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">
                  Σύνδεσμος αποκλειστικά για τα πληρώματα των περιπολικών (καταχώρηση σημάτων, ελέγχων, προσαγωγών, αυτοφώρων).
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/portal`}
                    className="flex-1 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-blue-300 font-mono text-[11px] font-bold focus:outline-hidden"
                  />
                  <button
                    onClick={() => copyLink('PORTAL')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1 cursor-pointer shrink-0 ${
                      copiedLink === 'PORTAL'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {copiedLink === 'PORTAL' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Αντιγράφηκε!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Αντιγραφή</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Secretariat Link */}
              <div className="p-3.5 bg-slate-950/80 rounded-2xl border border-red-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-red-300">2. Κέντρο Επιχειρήσεων (Γραμματεία)</span>
                  <span className="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full border border-red-400/30">
                    Απαιτεί PIN: 111111
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">
                  Πλήρες επιχειρησιακό ταμπλό Γραμματείας, διαχείριση δύναμης, εκτυπώσεις και Google Sheets.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    readOnly
                    value={window.location.origin}
                    className="flex-1 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-300 font-mono text-[11px] focus:outline-hidden"
                  />
                  <button
                    onClick={() => copyLink('SECRETARIAT')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1 cursor-pointer shrink-0 ${
                      copiedLink === 'SECRETARIAT'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-600 hover:bg-red-500 text-white'
                    }`}
                  >
                    {copiedLink === 'SECRETARIAT' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Αντιγράφηκε!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Αντιγραφή</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowShareModal(false)}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Κλείσιμο
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Lock Service Confirmation Modal */}
      {showLockShiftConfirm && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-amber-500/40 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">Κλείδωμα Βάρδιας;</h3>
                <p className="text-xs text-amber-300">Οριστικοποίηση στοιχείων υπηρεσίας</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-amber-500/10 p-3 rounded-2xl border border-amber-400/20">
              Με το κλείδωμα, <strong>κανένα περιπολικό</strong> και <strong>καμία άλλη καρτέλα</strong> δεν θα μπορεί πλέον να τροποποιήσει την απόδοση, τις προσαγωγές ή τα αυτόφωρα.
              <br /><br />
              Το ξεκλείδωμα θα απαιτεί <strong>τον κωδικό ασφαλείας (PIN) της Γραμματείας</strong>.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLockShiftConfirm(false)}
                className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Ακύρωση
              </button>
              <button
                type="button"
                onClick={handleConfirmLockShift}
                disabled={isLocking}
                className="flex items-center gap-2 px-5 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 rounded-xl text-xs font-black transition shadow-lg shadow-amber-950/50 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                <span>{isLocking ? 'Κλείδωμα...' : 'Οριστικό Κλείδωμα'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Unlock Service PIN Modal */}
      {showUnlockShiftModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-red-500/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-red-500/20 border border-red-400/40 flex items-center justify-center text-red-300 shrink-0">
                  <Unlock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Ξεκλείδωμα Βάρδιας</h3>
                  <p className="text-[11px] text-slate-400">Εισάγετε τον 6ψήφιο κωδικό PIN</p>
                </div>
              </div>
              <button
                onClick={() => setShowUnlockShiftModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUnlockShiftSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 text-center mb-2 uppercase tracking-wider">
                  ΚΩΔΙΚΟΣ PIN ΓΡΑΜΜΑΤΕΙΑΣ (6 ΨΗΦΙΑ)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={unlockPinInput}
                  onKeyDown={e => {
                    if (['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.key) || e.code === 'NumpadEnter') {
                      return;
                    }
                    // Handle Numpad codes even if NumLock is off
                    if (e.code && /^Numpad[0-9]$/.test(e.code)) {
                      e.preventDefault();
                      const digit = e.code.replace('Numpad', '');
                      if (unlockPinInput.length < 6) {
                        setUnlockPinInput(prev => (prev + digit).slice(0, 6));
                        setUnlockError('');
                      }
                      return;
                    }
                    if (unlockPinInput.length >= 6) {
                      e.preventDefault();
                    }
                  }}
                  onChange={e => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setUnlockPinInput(digitsOnly);
                    setUnlockError('');
                  }}
                  placeholder="••••••"
                  autoFocus
                  className="w-full text-center tracking-[0.5em] text-2xl font-mono font-black py-2.5 bg-slate-950 border-2 border-red-500/40 rounded-2xl text-white focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent"
                />

                {/* 6 Visual indicator dots */}
                <div className="flex justify-center gap-2.5 mt-3">
                  {[0, 1, 2, 3, 4, 5].map(idx => (
                    <div
                      key={idx}
                      className={`w-3 h-3 rounded-full border transition-all duration-200 ${
                        idx < unlockPinInput.length
                          ? 'bg-red-500 border-red-400 shadow-sm shadow-red-500/50 scale-110'
                          : 'bg-white/5 border-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {unlockError && (
                <div className="flex items-center gap-1.5 text-xs text-red-400 bg-red-500/10 p-2.5 rounded-xl border border-red-500/20">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{unlockError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowUnlockShiftModal(false)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={isUnlocking || unlockPinInput.length !== 6}
                  className="flex items-center gap-1.5 px-5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black transition shadow-lg shadow-red-950/50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Unlock className="w-4 h-4" />
                  <span>{isUnlocking ? 'Έλεγχος...' : 'Ξεκλείδωμα'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Station Claims Manager Modal (Secretariat release of portal station claims) */}
      <StationClaimsManagerModal
        isOpen={showStationClaimsModal}
        onClose={() => setShowStationClaimsModal(false)}
      />
    </header>
  );
};
