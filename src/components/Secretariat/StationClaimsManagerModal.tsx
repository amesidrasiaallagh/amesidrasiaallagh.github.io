import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useShift } from '../../context/ShiftContext';
import { normalizeStationCode, isStationEqual } from '../../utils/textUtils';
import {
  Radio,
  X,
  RefreshCw,
  CheckCircle2,
  Clock,
  Search,
} from 'lucide-react';

interface StationClaimsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StationClaimsManagerModal: React.FC<StationClaimsManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { shift, refreshShift } = useShift();

  const [filterTab, setFilterTab] = useState<'ALL' | 'SUBMITTED' | 'PENDING' | 'A' | 'B' | 'E' | 'AKINHTA'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const aStations = (shift.stations?.aKentros || []).map(normalizeStationCode).filter(Boolean);
  const bStations = (shift.stations?.bKentros || []).map(normalizeStationCode).filter(Boolean);
  const eStations = (shift.stations?.eKentros || []).map(normalizeStationCode).filter(Boolean);
  const akinhtaStations = (shift.stations?.akinhta || []).map(a => normalizeStationCode(a.code)).filter(Boolean);
  const perfCodes = Object.keys(shift.performances || {}).map(normalizeStationCode).filter(Boolean);

  const allStations = useMemo(() => {
    return Array.from(
      new Set([
        ...aStations,
        ...bStations,
        ...eStations,
        ...akinhtaStations,
        ...perfCodes,
      ])
    );
  }, [aStations, bStations, eStations, akinhtaStations, perfCodes]);

  const getStationCenter = (code: string): string => {
    if (aStations.some(c => isStationEqual(c, code))) return 'Κέντρο Α';
    if (bStations.some(c => isStationEqual(c, code))) return 'Κέντρο Β';
    if (eStations.some(c => isStationEqual(c, code))) return 'Κέντρο Ε';
    if (akinhtaStations.some(c => isStationEqual(c, code))) return 'Ακίνητος';
    return 'Σταθμός';
  };

  const getStationStatus = (code: string) => {
    const pKey = Object.keys(shift.performances || {}).find(k => isStationEqual(k, code));
    const perf = pKey ? shift.performances[pKey] : undefined;
    const isSubmitted = Boolean(perf?.submitted);

    const prosCount = (shift.prosagoges || [])
      .filter(p => !(p as any).isPreviousShift && isStationEqual(p.stationCode, code))
      .reduce((sum, p) => sum + (p.count || 1), 0);

    const autoCount = (shift.autofora || [])
      .filter(a => !a.isPreviousShift && (isStationEqual(a.stationCode, code) || normalizeStationCode(a.stationCode).startsWith(code)))
      .reduce((sum, a) => sum + (a.arrestCount || 1), 0);

    const vehCount = (shift.recoveredVehicles || [])
      .filter(v => !v.isPreviousShift && isStationEqual(v.stationCode, code))
      .length;

    const hasActivity = isSubmitted || prosCount > 0 || autoCount > 0 || vehCount > 0;

    return {
      isSubmitted,
      submittedAt: perf?.submittedAt,
      prosCount,
      autoCount,
      vehCount,
      hasActivity,
    };
  };

  const submittedStations = useMemo(
    () => allStations.filter(code => getStationStatus(code).isSubmitted),
    [allStations, shift.performances]
  );

  const pendingStations = useMemo(
    () => allStations.filter(code => !getStationStatus(code).isSubmitted),
    [allStations, shift.performances]
  );

  const filteredStations = useMemo(() => {
    return allStations.filter(code => {
      const status = getStationStatus(code);

      if (filterTab === 'SUBMITTED' && !status.isSubmitted) return false;
      if (filterTab === 'PENDING' && status.isSubmitted) return false;
      if (filterTab === 'A' && !aStations.some(c => isStationEqual(c, code))) return false;
      if (filterTab === 'B' && !bStations.some(c => isStationEqual(c, code))) return false;
      if (filterTab === 'E' && !eStations.some(c => isStationEqual(c, code))) return false;
      if (filterTab === 'AKINHTA' && !akinhtaStations.some(c => isStationEqual(c, code))) return false;

      if (searchTerm.trim()) {
        const cleanSearch = searchTerm.trim().toLowerCase();
        const center = getStationCenter(code).toLowerCase();
        return code.toLowerCase().includes(cleanSearch) || center.includes(cleanSearch);
      }

      return true;
    });
  }, [allStations, filterTab, searchTerm, shift.performances, shift.prosagoges, shift.autofora, shift.recoveredVehicles]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshShift();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col bg-slate-900 border-2 border-blue-500/50 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-blue-950/70 to-slate-900 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300 shadow-inner shrink-0">
              <Radio className="w-5 h-5 sm:w-6 sm:h-6 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider">
                  ΚΑΤΑΣΤΑΣΗ ΣΤΑΘΜΩΝ ΒΑΡΔΙΑΣ
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-black border flex items-center gap-1.5 ${
                  submittedStations.length > 0
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${submittedStations.length > 0 ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                  {submittedStations.length}/{allStations.length} Υπέβαλαν
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 font-medium">
                Βάρδια: <strong className="text-amber-300 font-mono">{shift.date} ({shift.timeRange})</strong> • Ελεύθερη πρόσβαση από Πύλη (χωρίς κλείδωμα)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer border border-white/10"
            title="Κλείσιμο"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Strip */}
        <div className="p-4 sm:p-5 pb-3 space-y-3 shrink-0 border-b border-white/5 bg-slate-900/60">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Αναζήτηση σταθμού (π.χ. Α 1-1, Β 2-3)..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-950/80 border border-white/15 focus:border-blue-400 rounded-xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="h-9 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-white/10 cursor-pointer disabled:opacity-50 shrink-0"
              title="Ανανέωση δεδομένων βάρδιας"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Ανανέωση</span>
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-thin">
            <button
              onClick={() => setFilterTab('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                filterTab === 'ALL'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50 border border-blue-400/40'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              Όλοι οι Σταθμοί ({allStations.length})
            </button>

            <button
              onClick={() => setFilterTab('SUBMITTED')}
              className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                filterTab === 'SUBMITTED'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/50 border border-emerald-400/40'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${submittedStations.length > 0 ? 'bg-emerald-300' : 'bg-slate-500'}`} />
              <span>Υπέβαλαν Απόδοση ({submittedStations.length})</span>
            </button>

            <button
              onClick={() => setFilterTab('PENDING')}
              className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                filterTab === 'PENDING'
                  ? 'bg-amber-600 text-white shadow-md border border-amber-400/40'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              Εκκρεμούν ({pendingStations.length})
            </button>

            {aStations.length > 0 && (
              <button
                onClick={() => setFilterTab('A')}
                className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                  filterTab === 'A'
                    ? 'bg-blue-600 text-white shadow-md border border-blue-400/40'
                    : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                Κέντρο Α' ({aStations.length})
              </button>
            )}

            {bStations.length > 0 && (
              <button
                onClick={() => setFilterTab('B')}
                className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                  filterTab === 'B'
                    ? 'bg-blue-600 text-white shadow-md border border-blue-400/40'
                    : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                Κέντρο Β' ({bStations.length})
              </button>
            )}

            {eStations.length > 0 && (
              <button
                onClick={() => setFilterTab('E')}
                className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                  filterTab === 'E'
                    ? 'bg-blue-600 text-white shadow-md border border-blue-400/40'
                    : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                Κέντρο Ε' ({eStations.length})
              </button>
            )}

            {akinhtaStations.length > 0 && (
              <button
                onClick={() => setFilterTab('AKINHTA')}
                className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                  filterTab === 'AKINHTA'
                    ? 'bg-blue-600 text-white shadow-md border border-blue-400/40'
                    : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                Ακίνητοι ({akinhtaStations.length})
              </button>
            )}
          </div>
        </div>

        {/* Main Stations List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {filteredStations.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3 bg-slate-950/40 rounded-3xl border border-white/5">
              <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-white/10 flex items-center justify-center text-slate-400 mx-auto">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-white uppercase">ΔΕΝ ΒΡΕΘΗΚΑΝ ΣΤΑΘΜΟΙ</h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Δοκιμάστε να αλλάξετε τα κριτήρια αναζήτησης ή την καρτέλα φίλτρου.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredStations.map(code => {
                const status = getStationStatus(code);
                const center = getStationCenter(code);

                return (
                  <div
                    key={code}
                    className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      status.isSubmitted
                        ? 'bg-gradient-to-r from-emerald-950/50 via-slate-900/95 to-slate-900 border-emerald-500/70 shadow-lg shadow-emerald-950/40 ring-1 ring-emerald-400/30'
                        : status.hasActivity
                        ? 'bg-gradient-to-r from-blue-950/40 via-slate-900/95 to-slate-900 border-blue-500/50'
                        : 'bg-slate-950/60 border-white/10 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-mono font-black text-sm sm:text-base border shrink-0 ${
                        status.isSubmitted
                          ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/60 shadow-inner'
                          : status.hasActivity
                          ? 'bg-blue-500/20 text-blue-300 border-blue-400/50'
                          : 'bg-slate-800/80 text-slate-400 border-white/10'
                      }`}>
                        {code}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-200">{center}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider font-mono ${
                            status.isSubmitted
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : status.hasActivity
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}>
                            {status.isSubmitted ? 'Υποβλήθηκε' : status.hasActivity ? 'Ενεργός' : 'Εκκρεμεί'}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-300 flex items-center gap-2 flex-wrap font-medium">
                          {status.isSubmitted && status.submittedAt && (
                            <span className="flex items-center gap-1 text-emerald-300">
                              <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span>{status.submittedAt}</span>
                            </span>
                          )}
                          {(status.prosCount > 0 || status.autoCount > 0 || status.vehCount > 0) ? (
                            <span className="text-slate-400 font-mono text-[10.5px]">
                              {status.prosCount > 0 ? `${status.prosCount} προσ. ` : ''}
                              {status.autoCount > 0 ? `${status.autoCount} αυτόφ. ` : ''}
                              {status.vehCount > 0 ? `${status.vehCount} οχ.` : ''}
                            </span>
                          ) : !status.isSubmitted && (
                            <span className="text-slate-500">Καμία καταχώριση ακόμη</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-950/80 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-slate-300 text-xs">
            <span className="text-emerald-400 font-bold">✓ Ελεύθερη Πύλη:</span>
            <span>
              Όλοι οι σταθμοί είναι πάντα ελεύθεροι για επιλογή από τα περιπολικά στην Πύλη, χωρίς κλειδώματα ή έξτρα χρέωση βάσης.
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-black transition cursor-pointer border border-white/10"
          >
            Κλείσιμο
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
