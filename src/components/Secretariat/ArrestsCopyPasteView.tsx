import React, { useState } from 'react';
import { useShift } from '../../context/ShiftContext';
import { AutoforoArrestEntry, ArresteePerson } from '../../types';
import {
  OFFENSE_CATEGORIES,
  OFFICIAL_AUTOFORO_CATEGORIES,
  detectAutoforoPerformanceCategory,
  mergeOffenseReasonSegment,
} from '../../data/defaultData';
import { normalizeStationCode, formatTo24Hour, getCurrentTime24, copyTextToClipboard, copyHtmlAndTextToClipboard } from '../../utils/textUtils';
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
  Copy,
  Check,
  ShieldAlert,
  Edit2,
  Trash2,
  X,
  Plus,
  Minus,
  Save,
  AlertCircle,
} from 'lucide-react';

/**
 * Checks if a name is likely female
 */
export function isLikelyFemaleName(name: string): boolean {
  const upper = name.trim().toUpperCase();
  if (!upper) return false;

  const femaleKeywords = [
    'ΠΑΝΑΓΙΩΤΑ', 'ΕΛΕΝΗ', 'ΜΑΡΙΑ', 'ΦΡΑΤΖΕΣΚΑ', 'IARA', 'ΑΝΝΑ', 'ΚΑΤΕΡΙΝΑ',
    'ΔΗΜΗΤΡΑ', 'ΧΡΙΣΤΙΝΑ', 'ΑΙΚΑΤΕΡΙΝΗ', 'ΣΟΦΙΑ', 'ΕΥΑΓΓΕΛΙΑ', 'ΓΕΩΡΓΙΑ',
    'ΒΑΣΙΛΙΚΗ', 'ΑΛΕΞΑΝΔΡΑ', 'ΝΙΚΟΛΕΤΑ', 'ΙΩΑΝΝΑ', 'ΚΩΝΣΤΑΝΤΙΝΑ', 'ΕΙΡΗΝΗ',
    'ΣΤΥΛΙΑΝΗ', 'ΑΓΓΕΛΙΚΗ', 'ΔΕΣΠΟΙΝΑ', 'ΜΑΡΙΝΑ', 'ΟΛΓΑ', 'ΕΥΔΟΚΙΑ', 'ΑΝΑΣΤΑΣΙΑ',
    'ΘΕΟΔΩΡΑ', 'ΠΟΛΥΞΕΝΗ', 'ΑΡΓΥΡΩ', 'ΜΑΡΚΕΛΛΑ', 'ΧΡΥΣΟΥΛΑ', 'ΣΤΑΥΡΟΥΛΑ',
    'ΦΩΤΕΙΝΗ', 'ΕΥΣΤΑΘΙΑ', 'ΑΘΑΝΑΣΙΑ', 'ΠΑΡΑΣΚΕΥΗ', 'ΑΝΤΩΝΙΑ', 'ΕΥΦΡΟΣΥΝΗ'
  ];

  return femaleKeywords.some(f => upper.includes(f));
}

const INDECLINABLE_OR_GENITIVE_FATHER_NAMES = new Set<string>([
  'ΑΔΑΜ', 'ΑΒΡΑΑΜ', 'ΙΣΑΑΚ', 'ΙΑΚΩΒ', 'ΙΩΣΗΦ', 'ΔΑΒΙΔ', 'ΔΑΥΙΔ',
  'ΜΙΧΑΗΛ', 'ΓΑΒΡΙΗΛ', 'ΡΑΦΑΗΛ', 'ΔΑΝΙΗΛ', 'ΕΜΜΑΝΟΥΗΛ', 'ΜΑΝΟΥΗΛ',
  'ΣΑΜΟΥΗΛ', 'ΝΑΘΑΝΑΗΛ', 'ΙΩΑΚΕΙΜ', 'ΝΩΕ', 'ΑΑΡΩΝ', 'ΑΡΟΝ', 'ΣΥΜΕΩΝ',
  'ΣΟΛΟΜΩΝ', 'ΤΟΜΑΣ', 'ΤΑΡΑΣ', 'ΜΑΤΙΑΣ', 'ΛΟΥΙΣ', 'ΚΡΙΣ', 'ΝΤΕΝΙΣ',
  'ΙΑΣΟΝΟΣ', 'ΠΑΝΤΕΛΕΗΜΟΝΟΣ', 'ΑΓΑΜΕΜΝΟΝΟΣ', 'ΦΙΛΗΜΟΝΟΣ',
  'ΑΧΙΛΛΕΩΣ', 'ΟΔΥΣΣΕΩΣ', 'ΒΑΣΙΛΕΩΣ', 'ΘΗΣΕΩΣ', 'ΠΕΡΣΕΩΣ',
  'ΧΑΡΑΛΑΜΠΟΥΣ', 'ΣΩΚΡΑΤΟΥΣ', 'ΑΡΙΣΤΟΤΕΛΟΥΣ', 'ΠΕΡΙΚΛΕΟΥΣ', 'ΗΡΑΚΛΕΟΥΣ',
  'ΘΕΜΙΣΤΟΚΛΕΟΥΣ', 'ΔΙΟΓΕΝΟΥΣ', 'ΔΗΜΟΣΘΕΝΟΥΣ', 'ΙΠΠΟΚΡΑΤΟΥΣ', 'ΠΟΛΥΚΡΑΤΟΥΣ',
  'ΚΛΕΟΜΕΝΟΥΣ', 'ΕΡΑΤΟΣΘΕΝΟΥΣ', 'ΑΝΔΡΟΚΛΕΟΥΣ', 'ΣΟΦΟΚΛΕΟΥΣ',
]);

const IRREGULAR_FATHER_NAME_GENITIVES: Record<string, string> = {
  'ΣΠΥΡΙΔΩΝ': 'ΣΠΥΡΙΔΩΝΟΣ',
  'ΠΛΑΤΩΝ': 'ΠΛΑΤΩΝΟΣ',
  'ΞΕΝΟΦΩΝ': 'ΞΕΝΟΦΩΝΤΟΣ',
  'ΤΡΥΦΩΝ': 'ΤΡΥΦΩΝΟΣ',
  'ΜΥΡΩΝ': 'ΜΥΡΩΝΟΣ',
  'ΒΥΡΩΝ': 'ΒΥΡΩΝΟΣ',
  'ΖΗΝΩΝ': 'ΖΗΝΩΝΟΣ',
  'ΣΙΜΩΝ': 'ΣΙΜΩΝΟΣ',
  'ΚΙΜΩΝ': 'ΚΙΜΩΝΟΣ',
  'ΦΑΙΔΩΝ': 'ΦΑΙΔΩΝΟΣ',
  'ΦΙΛΩΝ': 'ΦΙΛΩΝΟΣ',
  'ΧΑΡΙΤΩΝ': 'ΧΑΡΙΤΩΝΟΣ',
  'ΣΤΡΑΤΩΝ': 'ΣΤΡΑΤΩΝΟΣ',
  'ΑΠΟΛΛΩΝ': 'ΑΠΟΛΛΩΝΟΣ',
  'ΔΑΜΩΝ': 'ΔΑΜΩΝΟΣ',
  'ΙΑΣΩΝ': 'ΙΑΣΟΝΟΣ',
  'ΠΑΝΤΕΛΕΗΜΩΝ': 'ΠΑΝΤΕΛΕΗΜΟΝΟΣ',
  'ΑΓΑΜΕΜΝΩΝ': 'ΑΓΑΜΕΜΝΟΝΟΣ',
  'ΦΙΛΗΜΩΝ': 'ΦΙΛΗΜΟΝΟΣ',
  'ΛΕΩΝ': 'ΛΕΟΝΤΟΣ',
  'ΑΡΤΕΜΩΝ': 'ΑΡΤΕΜΩΝΟΣ',
  'ΚΡΕΩΝ': 'ΚΡΕΟΝΤΟΣ',
  'ΔΡΑΚΩΝ': 'ΔΡΑΚΟΝΤΟΣ',
  'ΑΙΑΣ': 'ΑΙΑΝΤΑ',
  'ΕΚΤΩΡ': 'ΕΚΤΟΡΟΣ',
  'ΝΕΣΤΩΡ': 'ΝΕΣΤΟΡΟΣ',
  'ΑΧΙΛΛΕΥΣ': 'ΑΧΙΛΛΕΩΣ',
  'ΟΔΥΣΣΕΥΣ': 'ΟΔΥΣΣΕΩΣ',
  'ΒΑΣΙΛΕΥΣ': 'ΒΑΣΙΛΕΩΣ',
  'ΘΗΣΕΥΣ': 'ΘΗΣΕΩΣ',
  'ΠΕΡΣΕΥΣ': 'ΠΕΡΣΕΩΣ',
};

function toGreekNameGenitiveWord(word: string): string {
  const w = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (!/^[Α-Ω]{3,}$/.test(w)) return w;

  if (INDECLINABLE_OR_GENITIVE_FATHER_NAMES.has(w)) return w;
  if (IRREGULAR_FATHER_NAME_GENITIVES[w]) return IRREGULAR_FATHER_NAME_GENITIVES[w];

  if (
    w.endsWith('ΟΥ') ||
    w.endsWith('Η') ||
    w.endsWith('Α') ||
    w.endsWith('ΟΥΣ') ||
    w.endsWith('ΩΝΟΣ') ||
    w.endsWith('ΝΤΟΣ') ||
    w.endsWith('ΟΡΟΣ')
  ) {
    return w;
  }

  if (w.endsWith('ΟΣ') && w.length >= 4) {
    return `${w.slice(0, -2)}ΟΥ`;
  }
  if (w.endsWith('ΗΣ') && w.length >= 3) {
    return w.slice(0, -1);
  }
  if (w.endsWith('ΑΣ') && w.length >= 3) {
    return w.slice(0, -1);
  }

  return w;
}

export function formatFatherNameGenitive(fatherName: string): string {
  const raw = (fatherName || '').trim().toUpperCase();
  if (!raw) return '';
  if (raw.includes('ΑΓΝΩΣΤ')) return 'ΤΟΥ ΑΓΝΩΣΤΟΥ';

  const withoutArticle = raw.startsWith('ΤΟΥ ') ? raw.slice(4).trim() : raw;
  if (!withoutArticle) return '';

  const normalized = withoutArticle.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const converted = normalized
    .split(/([^Α-Ω]+)/)
    .map(part => (/^[Α-Ω]+$/.test(part) ? toGreekNameGenitiveWord(part) : part))
    .join('')
    .trim();

  return `ΤΟΥ ${converted}`;
}

/**
 * Formats an individual arrestee's details (e.g. "ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ ΤΟΥ ΑΔΑΜ ΓΕΝ. 1991, ΑΘΗΝΑ")
 */
export function formatSinglePersonDetails(p: ArresteePerson): string {
  const rawName = (p.fullName || '').trim().toUpperCase() || '[ΟΝΟΜΑΤΕΠΩΝΥΜΟ]';

  // Father name formatting (automatically converts nominative Greek names to genitive)
  const fatherStr = p.fatherName ? formatFatherNameGenitive(p.fatherName) : '';

  // Birth Year and Country / City: "ΓΕΝ. 1991, ΑΘΗΝΑ" or "ΓΕΝ. 2000, ΣΥΡΙΑ"
  let yearAndPlace = '';
  const place = (p.birthPlace || (p.nationality && p.nationality.trim().toUpperCase() !== 'ΕΛΛΗΝΙΚΗ' ? p.nationality : '')).trim().toUpperCase();

  if (p.birthYear && place) {
    yearAndPlace = `ΓΕΝ. ${p.birthYear}, ${place}`;
  } else if (p.birthYear) {
    yearAndPlace = `ΓΕΝ. ${p.birthYear}`;
  } else if (place) {
    yearAndPlace = place;
  }

  const parts = [rawName, fatherStr, yearAndPlace].filter(Boolean);
  return parts.join(' ');
}

/**
 * Helper to normalize reason clause
 */
function formatReasonClause(reason: string): string {
  const trimmed = (reason || '').trim().toUpperCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('ΔΙΟΤΙ ') || trimmed.startsWith('ΓΙΑ ')) {
    return trimmed;
  }
  return `ΓΙΑ ${trimmed}`;
}

/**
 * Generates the official Subdirection narrative text (Column 3)
 */
export function formatSubdirectionText(item: Partial<AutoforoArrestEntry>): string {
  const stationCode = (item.stationCode || 'ΣΤΑΘΜΟΣ').trim().toUpperCase();
  const rawArrestees = item.arrestees && item.arrestees.length > 0 ? item.arrestees : [
    {
      fullName: '',
      fatherName: '',
      birthYear: '',
      birthPlace: '',
      nationality: 'ΕΛΛΗΝΙΚΗ',
      detailsReason: item.offenseTitle || item.offenseCategory || '',
    }
  ];

  // If no arrestees or details provided and pre-formatted dispatchText is already set, fallback to dispatchText
  if ((!item.arrestees || item.arrestees.length === 0) && item.dispatchText && item.dispatchText.trim().startsWith('ΑΠΟ ΤΟ') && !item.dispatchText.includes('[ΟΝΟΜΑΤΕΠΩΝΥΜΟ]')) {
    return item.dispatchText.trim().toUpperCase();
  }

  const arrestees = rawArrestees;
  const count = item.arrestCount || arrestees.length || 1;

  if (count === 1 && arrestees.length <= 1) {
    const p = arrestees[0];
    const isFemale = p.gender === 'FEMALE' || (!p.gender && isLikelyFemaleName(p.fullName || ''));
    const article = isFemale ? 'Η' : 'Ο';
    const personDetails = formatSinglePersonDetails(p);
    const rawReason = (p.detailsReason || item.offenseTitle || item.offenseCategory || '').trim().toUpperCase();
    const reasonClause = formatReasonClause(rawReason);
    const suffix = reasonClause ? ` ${reasonClause}` : '';

    return `ΑΠΟ ΤΟ ${stationCode} ΣΥΝΕΛΗΦΘΗ ${article} ${personDetails}${suffix}.`
      .replace(/\s+/g, ' ')
      .replace(/ ,/g, ',')
      .replace(/ \./g, '.')
      .replace(/,\./g, '.')
      .replace(/;\./g, '.');
  } else {
    const greekLetters = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η', 'Θ', 'Ι'];
    
    // Check if individual reasons are different
    const defaultOffense = (item.offenseTitle || item.offenseCategory || '').trim().toUpperCase();
    const individualReasons = arrestees.map(p => (p.detailsReason || defaultOffense).trim().toUpperCase());
    const uniqueReasons = Array.from(new Set(individualReasons.filter(Boolean)));
    const hasDifferentOffenses = uniqueReasons.length > 1;

    if (hasDifferentOffenses) {
      // Offense placed after each individual:
      // e.g. "Α) Ο [ΣΤΟΙΧΕΙΑ] ΓΙΑ ΚΛΟΠΗ, Β) Ο [ΣΤΟΙΧΕΙΑ] ΓΙΑ ΚΑΤΟΧΗ ΝΑΡΚΩΤΙΚΩΝ ΚΑΙ Γ) Ο [ΣΤΟΙΧΕΙΑ] ΓΙΑ ΚΑΤΟΧΗ ΜΑΧΑΙΡΙΟΥ"
      const personStrings = arrestees.map((p, idx) => {
        const letter = greekLetters[idx] || `${idx + 1}`;
        const isFemale = p.gender === 'FEMALE' || (!p.gender && isLikelyFemaleName(p.fullName || ''));
        const article = isFemale ? 'Η' : 'Ο';
        const personDetails = formatSinglePersonDetails(p);
        const pReason = formatReasonClause(p.detailsReason || defaultOffense);
        const reasonSuffix = pReason ? ` ${pReason}` : '';
        return `${letter}) ${article} ${personDetails}${reasonSuffix}`.trim();
      });

      const joinedArrestees = personStrings.length === 2
        ? `${personStrings[0]} ΚΑΙ ${personStrings[1]}`
        : `${personStrings.slice(0, -1).join(', ')} ΚΑΙ ${personStrings[personStrings.length - 1]}`;

      return `ΑΠΟ ΤΟ ${stationCode} ΣΥΝΕΛΗΦΘΗΣΑΝ ΟΙ: ${joinedArrestees}.`
        .replace(/\s+/g, ' ')
        .replace(/ ,/g, ',')
        .replace(/ \./g, '.')
        .replace(/,\./g, '.')
        .replace(/;\./g, '.');
    } else {
      // Shared offense at the end:
      // e.g. "Α) Ο [ΣΤΟΙΧΕΙΑ] ΚΑΙ Β) Ο [ΣΤΟΙΧΕΙΑ], ΓΙΑ ΚΛΟΠΗ."
      const personStrings = arrestees.map((p, idx) => {
        const letter = greekLetters[idx] || `${idx + 1}`;
        const isFemale = p.gender === 'FEMALE' || (!p.gender && isLikelyFemaleName(p.fullName || ''));
        const article = isFemale ? 'Η' : 'Ο';
        const personDetails = formatSinglePersonDetails(p);
        return `${letter}) ${article} ${personDetails}`.trim();
      });

      const joinedArrestees = personStrings.length === 2
        ? `${personStrings[0]} ΚΑΙ ${personStrings[1]}`
        : `${personStrings.slice(0, -1).join(', ')} ΚΑΙ ${personStrings[personStrings.length - 1]}`;

      const sharedReason = formatReasonClause(uniqueReasons[0] || defaultOffense);
      const reasonClause = sharedReason ? `, ${sharedReason}` : '';

      return `ΑΠΟ ΤΟ ${stationCode} ΣΥΝΕΛΗΦΘΗΣΑΝ ΟΙ: ${joinedArrestees}${reasonClause}.`
        .replace(/\s+/g, ' ')
        .replace(/ ,/g, ',')
        .replace(/ \./g, '.')
        .replace(/,\./g, '.')
        .replace(/;\./g, '.');
    }
  }
}

/**
 * Returns the full summary offense string (including all 2+ offenses) for Column 2 in Υποδιεύθυνση view
 */
export function getSubdirectionSummaryOffense(item: Partial<AutoforoArrestEntry>): string {
  const title = (item.offenseTitle || '').trim();
  const arresteesReasons = (item.arrestees || [])
    .map(a => (a?.detailsReason || '').trim())
    .filter(Boolean);

  if (arresteesReasons.length > 0) {
    const uniqueReasons = Array.from(new Set(arresteesReasons));
    const count = item.arrestCount || item.arrestees?.length || 1;
    if (count > 1 && uniqueReasons.length > 1) {
      const greekLetters = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η', 'Θ', 'Ι', 'Κ'];
      return arresteesReasons
        .map((r, i) => `${greekLetters[i] || i + 1}) ${r}`)
        .join(', ')
        .toUpperCase();
    }
    // Single person (possibly with 2+ offenses inside detailsReason) or shared reason
    if (uniqueReasons[0].length >= title.length || !title) {
      return uniqueReasons.join(', ').toUpperCase();
    }
  }

  if (title) {
    return title.toUpperCase();
  }

  const rawCat = (item.offenseCategory || '').trim().toUpperCase();
  const catMatch = OFFICIAL_AUTOFORO_CATEGORIES.find(c => c.id === rawCat);
  if (catMatch) {
    return catMatch.shortLabel.toUpperCase();
  }

  return rawCat || 'ΑΔΙΚΗΜΑ';
}

export const ArrestsCopyPasteView: React.FC = () => {
  const { shift, addOrUpdateAutoforo, deleteAutoforo } = useShift();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedTable, setCopiedTable] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Modal State
  const [editingItem, setEditingItem] = useState<AutoforoArrestEntry | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [formData, setFormData] = useState<Partial<AutoforoArrestEntry>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [appendOffenseIdx, setAppendOffenseIdx] = useState<number | null>(null);

  // Active Stations List
  const aStations = (shift.stations?.aKentros || []).map(normalizeStationCode).filter(Boolean);
  const bStations = (shift.stations?.bKentros || []).map(normalizeStationCode).filter(Boolean);
  const eStations = (shift.stations?.eKentros || []).map(normalizeStationCode).filter(Boolean);
  const akinhtaStations = (shift.stations?.akinhta || []).map(a => normalizeStationCode(a.code)).filter(Boolean);
  const workingStations = Array.from(new Set([...aStations, ...bStations, ...eStations, ...akinhtaStations])).filter(Boolean);
  const fallbackStations = ['Α 1-1', 'Α 1-2', 'Α 2-1', 'Α 3-1', 'Α 4-1', 'Β 1-1', 'Ε 1-1'];
  const stationOptions = workingStations.length > 0 ? workingStations : fallbackStations;

  const handleCopySingle = async (id: string, text: string) => {
    const success = await copyTextToClipboard(text);
    if (success) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const openCreateModal = () => {
    if (shift.isLocked) return;
    setEditingItem(null);
    setAppendOffenseIdx(null);
    setFormError(null);
    const initialStation = stationOptions[0] || 'Α 1-1';
    const initData: Partial<AutoforoArrestEntry> = {
      id: `auto-${Date.now()}`,
      orderNumber: shift.autofora.length + 1,
      time: getCurrentTime24(),
      stationCode: initialStation,
      location: '',
      competentDepartment: '',
      offenseCategory: 'ΚΛΟΠΗ',
      offenseTitle: 'ΚΛΟΠΗ',
      arrestCount: 1,
      arrestees: [
        {
          fullName: '',
          fatherName: '',
          birthYear: '',
          birthPlace: '',
          nationality: 'ΕΛΛΗΝΙΚΗ',
          detailsReason: 'ΚΛΟΠΗ',
        }
      ],
      dispatchText: '',
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };
    initData.dispatchText = formatSubdirectionText(initData);
    setFormData(initData);
    setShowEditModal(true);
  };

  const openEditModal = (item: AutoforoArrestEntry) => {
    if (shift.isLocked) return;
    setEditingItem(item);
    setAppendOffenseIdx(null);
    setFormError(null);
    const editData: Partial<AutoforoArrestEntry> = {
      ...item,
      time: formatTo24Hour(item.time),
      arrestees: item.arrestees && item.arrestees.length > 0 ? item.arrestees.map(p => ({
        ...p,
        gender: p.gender || (isLikelyFemaleName(p.fullName || '') ? 'FEMALE' : 'MALE')
      })) : [
        {
          fullName: '',
          fatherName: '',
          birthYear: '',
          birthPlace: '',
          nationality: 'ΕΛΛΗΝΙΚΗ',
          gender: 'MALE',
          detailsReason: item.offenseTitle || item.offenseCategory || '',
        }
      ]
    };
    editData.dispatchText = formatSubdirectionText(editData);
    setFormData(editData);
    setShowEditModal(true);
  };

  const handleConfirmDelete = (id: string) => {
    if (shift.isLocked) return;
    deleteAutoforo(id);
    setDeletingId(null);
  };

  const handleArresteeChange = (index: number, field: keyof ArresteePerson, value: any) => {
    const current = [...(formData.arrestees || [])];
    if (!current[index]) return;
    current[index] = { ...current[index], [field]: value };
    const updated: Partial<AutoforoArrestEntry> = { ...formData, arrestees: current };
    if (field === 'detailsReason') {
      const reasons = current.map(p => (p.detailsReason || '').trim()).filter(Boolean);
      const count = updated.arrestCount || current.length || 1;
      const greekLetters = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η', 'Θ', 'Ι', 'Κ'];
      const combined =
        count > 1 && reasons.length > 1
          ? current.map((p, i) => p.detailsReason?.trim() ? `${greekLetters[i] || i + 1}) ${p.detailsReason.trim()}` : '').filter(Boolean).join(', ')
          : reasons.join(', ');
      if (combined) {
        updated.offenseTitle = combined.toUpperCase();
        updated.offenseCategory = detectAutoforoPerformanceCategory(combined).id;
      }
    }
    updated.dispatchText = formatSubdirectionText(updated);
    setFormData(updated);
  };

  const handleCountChange = (newCount: number) => {
    const val = Math.max(1, Math.min(10, isNaN(newCount) ? 1 : newCount));
    let current = [...(formData.arrestees || [])];
    if (current.length < val) {
      while (current.length < val) {
        current.push({
          fullName: '',
          fatherName: '',
          birthYear: '',
          birthPlace: '',
          nationality: 'ΕΛΛΗΝΙΚΗ',
          detailsReason: formData.offenseTitle || formData.offenseCategory || '',
        });
      }
    } else if (current.length > val) {
      current = current.slice(0, val);
    }
    const updated = { ...formData, arrestCount: val, arrestees: current };
    updated.dispatchText = formatSubdirectionText(updated);
    setFormData(updated);
  };

  const handleRemoveArrestee = (index: number) => {
    const current = [...(formData.arrestees || [])];
    if (current.length <= 1) return;
    current.splice(index, 1);
    const updated = { ...formData, arrestCount: current.length, arrestees: current };
    updated.dispatchText = formatSubdirectionText(updated);
    setFormData(updated);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.time || !formData.stationCode || !formData.offenseTitle) {
      setFormError('Παρακαλώ συμπληρώστε όλα τα απαραίτητα πεδία (Ώρα, Σταθμός, Αδίκημα).');
      return;
    }

    const cleanTime = formatTo24Hour(formData.time || '00:00');
    const updatedText = formatSubdirectionText(formData);
    const summaryOffense = getSubdirectionSummaryOffense(formData);

    const updatedEntry: AutoforoArrestEntry = {
      id: editingItem?.id || formData.id || `auto-${Date.now()}`,
      orderNumber: editingItem?.orderNumber || formData.orderNumber || shift.autofora.length + 1,
      time: cleanTime,
      stationCode: normalizeStationCode(formData.stationCode || stationOptions[0]),
      location: (formData.location || '').trim().toUpperCase(),
      competentDepartment: (formData.competentDepartment || '').trim().toUpperCase(),
      offenseCategory: (formData.offenseCategory || detectAutoforoPerformanceCategory(summaryOffense).id).trim().toUpperCase(),
      offenseTitle: (formData.offenseTitle || summaryOffense).trim().toUpperCase(),
      arrestCount: formData.arrestCount || formData.arrestees?.length || 1,
      arrestees: formData.arrestees || [],
      dispatchText: updatedText,
      status: 'CONFIRMED',
      weaponType: formData.weaponType,
      knifeLength: formData.knifeLength,
      drugType: formData.drugType,
      drugQuantity: formData.drugQuantity,
      createdAt: editingItem?.createdAt || formData.createdAt || new Date().toISOString(),
    };

    await addOrUpdateAutoforo(updatedEntry);
    setShowEditModal(false);
    setEditingItem(null);
    setAppendOffenseIdx(null);
    setFormError(null);
  };

  const escapeHtml = (str: string) => {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  /**
   * Generates the 3-Column HTML Table matching the official Subdirection Word document layout
   */
  const subdirectionAutofora = (shift.autofora || []).filter((a) => !a.isPreviousShift);

  const generateWordHtmlTable = (items: AutoforoArrestEntry[] = subdirectionAutofora) => {
    const rowsHtml = items.map((item) => {
      const count = item.arrestCount || item.arrestees?.length || 1;
      const countLabel = count === 1 ? '1 ΣΥΛΛΗΨΗ' : `${count} ΣΥΛΛΗΨΕΙΣ`;
      const location = escapeHtml((item.location || '').trim().toUpperCase());
      const dept = escapeHtml((item.competentDepartment || '').trim().toUpperCase());
      const offense = escapeHtml(getSubdirectionSummaryOffense(item));
      const col3Text = escapeHtml(formatSubdirectionText(item));

      return `
        <tr align="center" valign="middle" style="vertical-align: middle; text-align: center;">
          <!-- 1η ΣΤΗΛΗ: ΜΟΝΟ Η ΩΡΑ -->
          <td align="center" valign="middle" style="border: 1px solid #000000; padding: 6px 4px; text-align: center; vertical-align: middle; width: 14%; font-weight: bold; font-size: 11pt; font-family: 'Times New Roman', Times, serif;">
            ${escapeHtml(item.time)}
          </td>

          <!-- 2η ΣΤΗΛΗ: ΑΡΙΘΜΟΣ ΣΥΛΛΗΨΕΩΝ, ΟΔΟΣ, ΑΡΜΟΔΙΟ ΤΜΗΜΑ, ΑΔΙΚΗΜΑ -->
          <td align="center" valign="middle" style="border: 1px solid #000000; padding: 6px 6px; text-align: center; vertical-align: middle; width: 34%; font-family: 'Times New Roman', Times, serif; font-size: 10.5pt; line-height: 1.25;">
            <b>${countLabel}</b><br/>
            ${location ? `${location}<br/>` : ''}
            ${dept ? `${dept}<br/>` : ''}
            <b>${offense}</b>
          </td>

          <!-- 3η ΣΤΗΛΗ: ΚΕΙΜΕΝΟ ΣΥΛΛΗΨΗΣ -->
          <td align="left" valign="middle" style="border: 1px solid #000000; padding: 6px 8px; text-align: left; vertical-align: middle; width: 52%; font-size: 10.5pt; line-height: 1.35; font-family: 'Times New Roman', Times, serif;">
            ${col3Text}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <table align="center" border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%; margin-left: auto; margin-right: auto; text-align: center; border: 1px solid #000000; font-family: 'Times New Roman', Times, serif; font-size: 11pt; mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;
  };

  const handleCopyTableForWord = async () => {
    if (subdirectionAutofora.length === 0) return;

    const htmlTable = generateWordHtmlTable(subdirectionAutofora);
    
    const plainText = subdirectionAutofora.map((item) => {
      const count = item.arrestCount || item.arrestees?.length || 1;
      const countLabel = count === 1 ? '1 ΣΥΛΛΗΨΗ' : `${count} ΣΥΛΛΗΨΕΙΣ`;
      const location = item.location ? `${item.location} ` : '';
      const dept = item.competentDepartment ? `${item.competentDepartment} ` : '';
      const offense = getSubdirectionSummaryOffense(item);
      const col2 = `${countLabel} - ${location}${dept}${offense}`.trim();
      const col3 = formatSubdirectionText(item);
      return `${item.time}\t${col2}\t${col3}`;
    }).join('\r\n');

    const success = await copyHtmlAndTextToClipboard(htmlTable, plainText);
    if (success) {
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 3000);
    }
  };

  const totalArresteesCount = subdirectionAutofora.reduce((sum, a) => sum + (a.arrestCount || 1), 0);

  return (
    <div className="space-y-4">
      {/* Top Header Strip - Actions: New Arrest + Copy Table */}
      <div className="bg-slate-900/95 backdrop-blur-xl p-4 sm:p-5 rounded-3xl border border-white/10 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-red-500/20 border border-red-400/30 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-red-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-wider flex items-center gap-2 flex-wrap">
                ΣΥΛΛΗΨΕΙΣ ΓΙΑ ΥΠΟΔΙΕΥΘΥΝΣΗ
                <span className="px-2.5 py-0.5 rounded-full bg-red-500/20 border border-red-400/40 text-xs font-mono text-red-300 font-bold">
                  {totalArresteesCount} Άτομα ({subdirectionAutofora.length} Συμβάντα)
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                1η Στήλη: Μόνο Ώρα | 2η Στήλη: Σύνοψη & Τμήμα | 3η Στήλη: Επίσημο Κείμενο
              </p>
            </div>
          </div>

          <div className="flex items-center">
            {/* Header Action: Copy Table for Word */}
            <button
              onClick={handleCopyTableForWord}
              disabled={shift.autofora.length === 0}
              className={`flex items-center gap-2.5 px-6 py-3 rounded-2xl text-xs font-bold transition shadow-xl cursor-pointer border disabled:opacity-50 disabled:pointer-events-none ${
                copiedTable
                  ? 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-950/60 ring-2 ring-emerald-400/50'
                  : 'bg-red-600 hover:bg-red-500 text-white border-red-400/50 shadow-red-950/60 hover:shadow-red-900/80 active:scale-95'
              }`}
              title="Αντιγραφή του πίνακα 3 στηλών για άμεση επικόλληση στο Word (Ctrl+V)"
            >
              {copiedTable ? (
                <>
                  <Check className="w-4 h-4 text-emerald-200 animate-bounce" />
                  <span className="text-emerald-100 font-black text-sm tracking-wide">Αντιγράφηκε ο Πίνακας!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-white" />
                  <span className="tracking-wider text-sm font-black">ΑΝΤΙΓΡΑΦΗ ΠΙΝΑΚΑ</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Column Word Document Style Table */}
      {subdirectionAutofora.length === 0 ? (
        <div className="bg-slate-900/60 rounded-3xl border border-white/10 p-12 text-center space-y-3">
          <ShieldAlert className="w-12 h-12 text-slate-600 mx-auto" />
          <h4 className="text-white font-bold text-sm">Δεν υπάρχουν καταχωρημένες συλλήψεις τρέχουσας βάρδιας</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Για να καταχωρήσετε συλλήψεις, μεταβείτε στην καρτέλα <strong className="text-slate-200">«Ανάλυση Συλλήψεις»</strong>.
          </p>
        </div>
      ) : (
        <div className="bg-[#0f172a] rounded-3xl border-2 border-slate-600 shadow-2xl overflow-hidden">
          {/* Official Document Banner Header */}
          <div className="bg-[#090d16] border-b-2 border-slate-600 py-3 text-center">
            <h3 className="text-base sm:text-lg font-black tracking-widest text-white uppercase font-serif">
              ΣΥΛΛΗΨΕΙΣ
            </h3>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-serif text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#1e293b] text-slate-100 border-b-2 border-slate-500 font-sans uppercase text-[12px] tracking-wider font-extrabold">
                  <th className="p-3.5 border-r border-slate-600 text-center w-28">
                    1. ΩΡΑ
                  </th>
                  <th className="p-3.5 border-r border-slate-600 text-center w-64">
                    2. ΣΥΝΟΨΗ & ΤΜΗΜΑ
                  </th>
                  <th className="p-3.5 border-r border-slate-600 text-left">
                    3. ΚΕΙΜΕΝΟ ΣΥΛΛΗΨΗΣ (ΣΤΑΘΜΟΣ, ΣΤΟΙΧΕΙΑ, ΑΔΙΚΗΜΑ)
                  </th>
                  <th className="p-3 text-center w-36 font-sans font-bold text-slate-200 print:hidden">
                    ΕΝΕΡΓΕΙΕΣ
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y-2 divide-slate-700 bg-[#0b101b]">
                {subdirectionAutofora.map((item) => {
                  const count = item.arrestCount || item.arrestees?.length || 1;
                  const countLabel = count === 1 ? '1 ΣΥΛΛΗΨΗ' : `${count} ΣΥΛΛΗΨΕΙΣ`;
                  const location = (item.location || '').trim().toUpperCase();
                  const dept = (item.competentDepartment || '').trim().toUpperCase();
                  const offense = getSubdirectionSummaryOffense(item);
                  const col3Text = formatSubdirectionText(item);
                  const isItemCopied = copiedId === item.id;
                  const isDeleting = deletingId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-800/80 transition-colors group"
                    >
                      {/* 1Η ΣΤΗΛΗ: ΜΟΝΟ Η ΩΡΑ */}
                      <td className="p-3.5 border-r border-slate-600 text-center align-middle font-mono font-black text-amber-400 bg-[#060911]">
                        <div className="text-sm sm:text-base text-amber-400 tracking-wider font-mono font-black">
                          {item.time}
                        </div>
                      </td>

                      {/* 2Η ΣΤΗΛΗ: ΑΡΙΘΜΟΣ ΣΥΛΛΗΨΕΩΝ, ΟΔΟΣ, ΑΡΜΟΔΙΟ ΤΜΗΜΑ, ΑΔΙΚΗΜΑ */}
                      <td className="p-3.5 border-r border-slate-600 text-center align-middle space-y-1.5 bg-[#0b101b]">
                        <div className="font-black text-amber-300 text-xs sm:text-sm tracking-wide">
                          {countLabel}
                        </div>
                        {location && (
                          <div className="text-white text-xs sm:text-sm font-bold leading-tight">
                            {location}
                          </div>
                        )}
                        {dept && (
                          <div className="text-sky-300 text-xs sm:text-sm font-black leading-tight">
                            {dept}
                          </div>
                        )}
                        <div className="text-rose-300 text-xs font-black tracking-wider uppercase pt-0.5">
                          {offense}
                        </div>
                      </td>

                      {/* 3Η ΣΤΗΛΗ: ΚΕΙΜΕΝΟ ΣΥΛΛΗΨΗΣ */}
                      <td className="p-3.5 border-r border-slate-600 text-left align-middle font-serif text-xs sm:text-sm text-white leading-relaxed tracking-wide select-all bg-[#0b101b]">
                        <div className="bg-[#060911] p-3 rounded-xl border border-slate-700 text-white font-medium group-hover:border-amber-400/50 transition shadow-inner">
                          {col3Text}
                        </div>
                      </td>

                      {/* ΕΝΕΡΓΕΙΕΣ: ΑΝΤΙΓΡΑΦΗ ΚΕΙΜΕΝΟΥ, ΕΠΕΞΕΡΓΑΣΙΑ, ΔΙΑΓΡΑΦΗ */}
                      <td className="p-3 text-center align-middle print:hidden bg-[#0b101b]">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          {/* Copy Single Narrative */}
                          <button
                            onClick={() => handleCopySingle(item.id, col3Text)}
                            className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                              isItemCopied
                                ? 'bg-emerald-600 text-white ring-1 ring-emerald-400'
                                : 'bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white'
                            }`}
                            title="Αντιγραφή Κειμένου"
                          >
                            {isItemCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white" />
                                <span>Αντιγράφηκε!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Κείμενο</span>
                              </>
                            )}
                          </button>

                          {/* Edit & Delete Controls */}
                          {isDeleting ? (
                            <div className="w-full flex items-center gap-1 bg-red-950/80 p-1 rounded-lg border border-red-500/40 animate-fadeIn">
                              <button
                                onClick={() => handleConfirmDelete(item.id)}
                                className="flex-1 py-1 px-1.5 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold transition cursor-pointer"
                                title="Επιβεβαίωση Διαγραφής"
                              >
                                Ναι, Διαγραφή
                              </button>
                              <button
                                onClick={() => setDeletingId(null)}
                                className="py-1 px-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded text-[10px] font-bold transition cursor-pointer"
                                title="Ακύρωση"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 w-full">
                              <button
                                onClick={() => openEditModal(item)}
                                disabled={shift.isLocked}
                                className="flex-1 py-1.5 px-2 bg-blue-500/15 hover:bg-blue-500/30 text-blue-300 hover:text-white rounded-lg border border-blue-500/30 transition cursor-pointer disabled:opacity-30 flex items-center justify-center gap-1 text-[11px] font-bold"
                                title="Επεξεργασία Σύλληψης"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => setDeletingId(item.id)}
                                disabled={shift.isLocked}
                                className="flex-1 py-1.5 px-2 bg-red-500/15 hover:bg-red-500/30 text-red-300 hover:text-white rounded-lg border border-red-500/30 transition cursor-pointer disabled:opacity-30 flex items-center justify-center gap-1 text-[11px] font-bold"
                                title="Διαγραφή Σύλληψης"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Del</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Δημιουργίας / Επεξεργασίας Σύλληψης */}
      {showEditModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-white/20 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-fadeIn max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-400">
                  {editingItem ? <Edit2 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    {editingItem ? 'ΕΠΕΞΕΡΓΑΣΙΑ ΣΥΛΛΗΨΗΣ' : 'ΝΕΑ ΚΑΤΑΧΩΡΗΣΗ ΣΥΛΛΗΨΗΣ'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Συμπληρώστε τα στοιχεία της σύλληψης για την Υποδιεύθυνση
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-950/80 border border-red-500/40 rounded-xl text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              {/* Row 1: Σταθμός, Ώρα, Αριθμός Συλλήψεων */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Σταθμός:</label>
                  <select
                    value={formData.stationCode || stationOptions[0]}
                    onChange={e => {
                      const updated = { ...formData, stationCode: e.target.value };
                      updated.dispatchText = formatSubdirectionText(updated);
                      setFormData(updated);
                    }}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono font-bold focus:border-blue-500 outline-none"
                  >
                    {aStations.length > 0 && (
                      <optgroup label="Α' ΚΕΝΤΡΟ" className="bg-slate-900 text-amber-300 font-bold">
                        {aStations.map(code => (
                          <option key={`a-${code}`} value={code} className="bg-slate-950 text-white font-semibold">
                            {code}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {bStations.length > 0 && (
                      <optgroup label="Β' ΚΕΝΤΡΟ" className="bg-slate-900 text-blue-300 font-bold">
                        {bStations.map(code => (
                          <option key={`b-${code}`} value={code} className="bg-slate-950 text-white font-semibold">
                            {code}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {eStations.length > 0 && (
                      <optgroup label="Ε' ΚΕΝΤΡΟ" className="bg-slate-900 text-purple-300 font-bold">
                        {eStations.map(code => (
                          <option key={`e-${code}`} value={code} className="bg-slate-950 text-white font-semibold">
                            {code}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {akinhtaStations.length > 0 && (
                      <optgroup label="ΑΚΙΝΗΤΑ / ΕΙΔΙΚΑ" className="bg-slate-900 text-emerald-300 font-bold">
                        {akinhtaStations.map(code => (
                          <option key={`ak-${code}`} value={code} className="bg-slate-950 text-white font-semibold">
                            {code}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {workingStations.length === 0 && (
                      fallbackStations.map(code => (
                        <option key={code} value={code} className="bg-slate-950 text-white">
                          {code}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <TimeInput24
                  value={formData.time || ''}
                  onChange={t => setFormData({ ...formData, time: t })}
                  label="Ώρα Σύλληψης:"
                  required
                />

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Άτομα (Συλλήψεις):</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCountChange((formData.arrestCount || 1) - 1)}
                      disabled={(formData.arrestCount || 1) <= 1}
                      className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 rounded-xl transition cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={formData.arrestCount || 1}
                      onChange={e => handleCountChange(parseInt(e.target.value, 10))}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-bold text-center"
                    />
                    <button
                      type="button"
                      onClick={() => handleCountChange((formData.arrestCount || 1) + 1)}
                      disabled={(formData.arrestCount || 1) >= 10}
                      className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 rounded-xl transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Τοποθεσία & Αρμόδιο Τμήμα */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    Οδός / Τοποθεσία:
                  </label>
                  <input
                    type="text"
                    value={formData.location || ''}
                    placeholder="π.χ. ΠΑΤΗΣΙΩΝ 45"
                    onChange={e => setFormData({ ...formData, location: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-semibold focus:border-blue-500 outline-none"
                  />
                </div>
                <div className="sm:col-span-1">
                  <DepartmentSelector
                    value={formData.competentDepartment || ''}
                    onChange={dept => setFormData({ ...formData, competentDepartment: dept })}
                    label="Αρμόδιο Τμήμα (Α.Τ. / Τ.Δ.Ε.Ε.):"
                    required
                    themeColor="indigo"
                    idPrefix="subdir-edit-dept"
                  />
                </div>
              </div>

              {/* Row 3: Κατηγορία & Τίτλος Αδικήματος */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Κατηγορία:</label>
                  <select
                    value={formData.offenseCategory || 'ΚΛΟΠΗ'}
                    onChange={e => {
                      const updated = { ...formData, offenseCategory: e.target.value };
                      if (!updated.offenseTitle) updated.offenseTitle = e.target.value;
                      updated.dispatchText = formatSubdirectionText(updated);
                      setFormData(updated);
                    }}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-semibold focus:border-blue-500 outline-none"
                  >
                    {OFFENSE_CATEGORIES.map(c => (
                      <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    Αδίκημα / Αιτία (π.χ. ΚΛΟΠΗ ΔΙΚΥΚΛΟΥ):
                  </label>
                  <input
                    type="text"
                    value={formData.offenseTitle || ''}
                    onChange={e => {
                      const updated = { ...formData, offenseTitle: e.target.value.toUpperCase() };
                      updated.dispatchText = formatSubdirectionText(updated);
                      setFormData(updated);
                    }}
                    required
                    placeholder="π.χ. ΚΛΟΠΗ ΔΙΚΥΚΛΟΥ"
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-semibold focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Ειδικά πεδία αν είναι Όπλα, Ναρκωτικά, Ληστεία ή Κλοπή */}
              <AutoforoSpecializedFields
                offenseCategory={formData.offenseCategory || ''}
                detailsReason={formData.arrestees?.[0]?.detailsReason || formData.offenseTitle || ''}
                weaponType={formData.arrestees?.[0]?.weaponType || formData.weaponType || ''}
                knifeLength={formData.arrestees?.[0]?.knifeLength || formData.knifeLength || ''}
                drugType={formData.arrestees?.[0]?.drugType || formData.drugType || ''}
                drugQuantity={formData.arrestees?.[0]?.drugQuantity || formData.drugQuantity || ''}
                robberyType={formData.arrestees?.[0]?.robberyType || formData.robberyType || 'ΛΗΣΤΕΙΑ'}
                robberyMethod={formData.arrestees?.[0]?.robberyMethod || formData.robberyMethod || ''}
                robberyStolenItem={formData.arrestees?.[0]?.robberyStolenItem || formData.robberyStolenItem || ''}
                theftType={formData.arrestees?.[0]?.theftType || formData.theftType || 'ΚΛΟΠΗ'}
                theftFrom={formData.arrestees?.[0]?.theftFrom || formData.theftFrom || ''}
                theftStolenItem={formData.arrestees?.[0]?.theftStolenItem || formData.theftStolenItem || ''}
                onUpdateWeapon={(wType, kLen) => {
                  const list = [...(formData.arrestees || [])];
                  if (list[0]) {
                    list[0].weaponType = wType;
                    if (kLen !== undefined) list[0].knifeLength = kLen;
                    const formatted = formatWeaponReason(wType, list[0].knifeLength);
                    list[0].detailsReason = formatted;
                  }
                  const formatted = formatWeaponReason(wType, kLen);
                  const updated = {
                    ...formData,
                    arrestees: list,
                    offenseCategory: 'ΟΠΛΑ',
                    offenseTitle: formatted,
                    weaponType: wType,
                    knifeLength: kLen,
                  };
                  updated.dispatchText = formatSubdirectionText(updated);
                  setFormData(updated);
                }}
                onUpdateDrug={(dType, dQty) => {
                  const list = [...(formData.arrestees || [])];
                  if (list[0]) {
                    list[0].drugType = dType;
                    if (dQty !== undefined) list[0].drugQuantity = dQty;
                    const formatted = formatDrugReason(dType, list[0].drugQuantity);
                    list[0].detailsReason = formatted;
                  }
                  const formatted = formatDrugReason(dType, dQty);
                  const updated = {
                    ...formData,
                    arrestees: list,
                    offenseCategory: 'ΝΑΡΚΩΤΙΚΑ',
                    offenseTitle: formatted,
                    drugType: dType,
                    drugQuantity: dQty,
                  };
                  updated.dispatchText = formatSubdirectionText(updated);
                  setFormData(updated);
                }}
                onUpdateRobbery={(rType, rMethod, rStolen) => {
                  const formatted = formatRobberyReason(rType, rMethod, rStolen);
                  const list = [...(formData.arrestees || [])];
                  if (list[0]) {
                    list[0].robberyType = rType;
                    list[0].robberyMethod = rMethod;
                    list[0].robberyStolenItem = rStolen;
                    list[0].detailsReason = formatted;
                  }
                  const updated = {
                    ...formData,
                    arrestees: list,
                    offenseCategory: 'ΛΗΣΤΕΙΑ',
                    offenseTitle: formatted,
                    robberyType: rType,
                    robberyMethod: rMethod,
                    robberyStolenItem: rStolen,
                  };
                  updated.dispatchText = formatSubdirectionText(updated);
                  setFormData(updated);
                }}
                onUpdateTheft={(tType, tFrom, tStolen) => {
                  const formatted = formatTheftReason(tType, tFrom, tStolen);
                  const list = [...(formData.arrestees || [])];
                  if (list[0]) {
                    list[0].theftType = tType;
                    list[0].theftFrom = tFrom;
                    list[0].theftStolenItem = tStolen;
                    list[0].detailsReason = formatted;
                  }
                  const updated = {
                    ...formData,
                    arrestees: list,
                    offenseCategory: 'ΚΛΟΠΗ',
                    offenseTitle: formatted,
                    theftType: tType,
                    theftFrom: tFrom,
                    theftStolenItem: tStolen,
                  };
                  updated.dispatchText = formatSubdirectionText(updated);
                  setFormData(updated);
                }}
              />

              {/* Στοιχεία Συλληφθέντων */}
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-200 uppercase tracking-wide flex items-center gap-2">
                    <span>Στοιχεία Συλληφθέντων ({formData.arrestees?.length || 1})</span>
                  </label>
                  {(formData.arrestees?.length || 1) < 10 && (
                    <button
                      type="button"
                      onClick={() => handleCountChange((formData.arrestees?.length || 1) + 1)}
                      className="px-2.5 py-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Προσθήκη Ατόμου
                    </button>
                  )}
                </div>

                {formData.arrestees?.map((person, idx) => {
                  const detectedCat = detectAutoforoPerformanceCategory(person.detailsReason || formData.offenseTitle || formData.offenseCategory || '').id;
                  return (
                    <div key={idx} className="p-3.5 bg-slate-950/60 border border-white/10 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between font-bold text-red-300 pb-1.5 border-b border-white/10">
                        <div className="flex items-center gap-2">
                          <span className="text-xs">Συλληφθείς #{idx + 1}</span>
                          {formData.arrestees && formData.arrestees.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveArrestee(idx)}
                              className="p-1 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded transition cursor-pointer"
                              title="Αφαίρεση Ατόμου"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-white/15">
                          {(() => {
                            const isFemale = person.gender === 'FEMALE' || (!person.gender && isLikelyFemaleName(person.fullName || ''));
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleArresteeChange(idx, 'gender', 'MALE')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                    !isFemale
                                      ? 'bg-blue-600 text-white shadow'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  👨 Ο (ΑΝΔΡΑΣ)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleArresteeChange(idx, 'gender', 'FEMALE')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                    isFemale
                                      ? 'bg-pink-600 text-white shadow'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  👩 Η (ΓΥΝΑΙΚΑ)
                                </button>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-slate-400 text-[11px] mb-0.5 font-semibold">Ονοματεπώνυμο:</label>
                          <input
                            type="text"
                            placeholder="π.χ. ΔΑΝΙΗΛΙΔΗΣ ΧΡΗΣΤΟΣ"
                            value={person.fullName || ''}
                            onChange={e => handleArresteeChange(idx, 'fullName', e.target.value.toUpperCase())}
                            className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-white font-bold focus:border-blue-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 text-[11px] mb-0.5 font-semibold">Όνομα Πατρός:</label>
                          <input
                            type="text"
                            placeholder="π.χ. ΑΔΑΜ ή ΑΓΝΩΣΤΟΥ"
                            value={person.fatherName || ''}
                            onChange={e => handleArresteeChange(idx, 'fatherName', e.target.value.toUpperCase())}
                            className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-blue-500 outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-slate-400 text-[11px] mb-0.5 font-semibold">Έτος Γέννησης:</label>
                          <input
                            type="text"
                            maxLength={4}
                            placeholder="π.χ. 1991"
                            value={person.birthYear || ''}
                            onChange={e => handleArresteeChange(idx, 'birthYear', e.target.value)}
                            className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-white text-center font-mono focus:border-blue-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 text-[11px] mb-0.5 font-semibold">Πόλη / Χώρα Γέννησης:</label>
                          <input
                            type="text"
                            placeholder="π.χ. ΑΘΗΝΑ ή ΣΥΡΙΑ"
                            value={person.birthPlace || ''}
                            onChange={e => handleArresteeChange(idx, 'birthPlace', e.target.value.toUpperCase())}
                            className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-blue-500 outline-none"
                          />
                        </div>
                      </div>

                      {/* Ατομικό Αδίκημα / Αιτιολογία για κάθε συλληφθέντα */}
                      <div className="pt-2 border-t border-white/5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-bold text-amber-300">
                              Αδίκημα / Αιτιολογία Ατόμου #{idx + 1}:
                            </label>
                            {(person.detailsReason || '').trim().length > 0 && (
                              <button
                                type="button"
                                onClick={() => setAppendOffenseIdx(appendOffenseIdx === idx ? null : idx)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  appendOffenseIdx === idx
                                    ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                                    : 'bg-white/10 hover:bg-white/20 text-amber-300 border-amber-400/30'
                                }`}
                              >
                                {appendOffenseIdx === idx ? '✓ Προσθήκη 2ου Αδικήματος' : '+ 2ο Αδίκημα'}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {[
                              { label: 'ΚΛΟΠΗ', value: 'ΚΛΟΠΗ' },
                              { label: 'ΔΙΑΡΡΗΞΗ', value: 'ΔΙΑΡΡΗΞΗ' },
                              { label: 'ΑΠΟΠ. ΔΙΑΡΡΗΞΗΣ', value: 'ΑΠΟΠΕΙΡΑ ΔΙΑΡΡΗΞΗΣ' },
                              { label: 'ΟΠΛΑ', value: 'ΠΕΡΙ ΟΠΛΩΝ (Ν. 2168/93) - ΜΑΧΑΙΡΙ' },
                              { label: 'ΝΑΡΚΩΤΙΚΑ', value: 'ΝΑΡΚΩΤΙΚΑ (Ν. 4139/13)' },
                              { label: 'ΛΗΣΤΕΙΑ', value: 'ΛΗΣΤΕΙΑ' },
                              { label: 'ΑΡΠΑΓΗ ΤΣΑΝΤΑΣ', value: 'ΑΡΠΑΓΗ ΤΣΑΝΤΑΣ' },
                              { label: 'ΑΠΛΗ ΣΩΜ. ΒΛΑΒΗ', value: 'ΑΠΛΗ ΣΩΜΑΤΙΚΗ ΒΛΑΒΗ' },
                              { label: 'ΕΝΔ. ΟΙΚ. ΒΙΑ', value: 'ΕΝΔΟΟΙΚΟΓΕΝΕΙΑΚΗ ΒΙΑ' },
                              { label: 'ΕΝΤΑΛΜΑ', value: 'ΕΝΤΑΛΜΑ' },
                            ].map(chip => {
                              const isAppending = appendOffenseIdx === idx;
                              return (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => {
                                    const currentReason = (person.detailsReason || '').trim();
                                    const nextReason =
                                      isAppending && currentReason
                                        ? mergeOffenseReasonSegment(
                                            currentReason,
                                            chip.value,
                                            detectAutoforoPerformanceCategory(chip.value).key,
                                            true
                                          )
                                        : chip.value;
                                    handleArresteeChange(idx, 'detailsReason', nextReason);
                                    if (isAppending) setAppendOffenseIdx(null);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition cursor-pointer ${
                                    isAppending
                                      ? 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/40'
                                      : 'bg-white/5 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300'
                                  }`}
                                >
                                  {isAppending ? `+ ${chip.label}` : chip.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <input
                          type="text"
                          placeholder="π.χ. ΠΕΡΙ ΟΠΛΩΝ (ΜΑΧΑΙΡΙ), ΑΠΛΗ ΣΩΜΑΤΙΚΗ ΒΛΑΒΗ"
                          value={person.detailsReason ?? (idx === 0 ? formData.offenseTitle || formData.offenseCategory || '' : '')}
                          onChange={e => handleArresteeChange(idx, 'detailsReason', e.target.value.toUpperCase())}
                          className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-white font-semibold text-xs focus:border-amber-500 outline-none"
                        />

                        {/* Ειδικά πεδία για το συγκεκριμένο άτομο */}
                        <AutoforoSpecializedFields
                          offenseCategory={detectedCat || formData.offenseCategory || ''}
                          detailsReason={person.detailsReason || ''}
                          weaponType={person.weaponType || ''}
                          knifeLength={person.knifeLength || ''}
                          drugType={person.drugType || ''}
                          drugQuantity={person.drugQuantity || ''}
                          robberyType={person.robberyType || 'ΛΗΣΤΕΙΑ'}
                          robberyMethod={person.robberyMethod || ''}
                          robberyStolenItem={person.robberyStolenItem || ''}
                          theftType={person.theftType || 'ΚΛΟΠΗ'}
                          theftFrom={person.theftFrom || ''}
                          theftStolenItem={person.theftStolenItem || ''}
                          onUpdateWeapon={(wType, kLen) => {
                            const list = [...(formData.arrestees || [])];
                            list[idx] = {
                              ...list[idx],
                              weaponType: wType,
                              ...(kLen !== undefined ? { knifeLength: kLen } : {}),
                            };
                            const formatted = formatWeaponReason(wType, list[idx].knifeLength);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisOpla', false);
                            list[idx].detailsReason = merged;
                            const updated = { ...formData, arrestees: list };
                            if (idx === 0) {
                              updated.offenseCategory = detectAutoforoPerformanceCategory(merged).id;
                              updated.offenseTitle = merged;
                              updated.weaponType = wType;
                              updated.knifeLength = kLen;
                            }
                            updated.dispatchText = formatSubdirectionText(updated);
                            setFormData(updated);
                          }}
                          onUpdateDrug={(dType, dQty) => {
                            const list = [...(formData.arrestees || [])];
                            list[idx] = {
                              ...list[idx],
                              drugType: dType,
                              ...(dQty !== undefined ? { drugQuantity: dQty } : {}),
                            };
                            const formatted = formatDrugReason(dType, list[idx].drugQuantity);
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisNarkotika', false);
                            list[idx].detailsReason = merged;
                            const updated = { ...formData, arrestees: list };
                            if (idx === 0) {
                              updated.offenseCategory = detectAutoforoPerformanceCategory(merged).id;
                              updated.offenseTitle = merged;
                              updated.drugType = dType;
                              updated.drugQuantity = dQty;
                            }
                            updated.dispatchText = formatSubdirectionText(updated);
                            setFormData(updated);
                          }}
                          onUpdateRobbery={(rType, rMethod, rStolen) => {
                            const formatted = formatRobberyReason(rType, rMethod, rStolen);
                            const list = [...(formData.arrestees || [])];
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisListia', false);
                            list[idx] = {
                              ...list[idx],
                              robberyType: rType,
                              robberyMethod: rMethod,
                              robberyStolenItem: rStolen,
                              detailsReason: merged,
                            };
                            const updated = { ...formData, arrestees: list };
                            if (idx === 0) {
                              updated.offenseCategory = detectAutoforoPerformanceCategory(merged).id;
                              updated.offenseTitle = merged;
                              updated.robberyType = rType;
                              updated.robberyMethod = rMethod;
                              updated.robberyStolenItem = rStolen;
                            }
                            updated.dispatchText = formatSubdirectionText(updated);
                            setFormData(updated);
                          }}
                          onUpdateTheft={(tType, tFrom, tStolen) => {
                            const formatted = formatTheftReason(tType, tFrom, tStolen);
                            const list = [...(formData.arrestees || [])];
                            const merged = mergeOffenseReasonSegment(list[idx].detailsReason || '', formatted, 'syllipseisKlopesDiarrixeis', false);
                            list[idx] = {
                              ...list[idx],
                              theftType: tType,
                              theftFrom: tFrom,
                              theftStolenItem: tStolen,
                              detailsReason: merged,
                            };
                            const updated = { ...formData, arrestees: list };
                            if (idx === 0) {
                              updated.offenseCategory = detectAutoforoPerformanceCategory(merged).id;
                              updated.offenseTitle = merged;
                              updated.theftType = tType;
                              updated.theftFrom = tFrom;
                              updated.theftStolenItem = tStolen;
                            }
                            updated.dispatchText = formatSubdirectionText(updated);
                            setFormData(updated);
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Προεπισκόπηση Κειμένου Υποδιεύθυνσης */}
              <div className="space-y-1.5 bg-slate-950 p-3.5 rounded-2xl border border-white/10">
                <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                  Προεπισκόπηση Κειμένου (3η Στήλη Υποδιεύθυνσης):
                </label>
                <div className="text-slate-100 font-serif text-xs sm:text-sm leading-relaxed p-2 bg-slate-900/60 rounded-xl border border-white/5 select-all">
                  {formatSubdirectionText(formData)}
                </div>
              </div>

              {/* Κουμπιά Υποβολής */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-5 py-2.5 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl font-bold transition cursor-pointer"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  className="px-7 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-xl shadow-lg transition cursor-pointer flex items-center gap-2 active:scale-95"
                >
                  <Save className="w-4 h-4" />
                  <span>Αποθήκευση</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
