/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getRecordedWeather, loadWeather, weatherKind } from './lib/weather';
import { 
  Plus, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  Circle, 
  Clock, 
  Search,
  ChevronLeft, 
  ChevronRight,
  Briefcase,
  Home,
  CreditCard,
  Heart,
  MoreHorizontal,
  Trash2,
  CalendarDays,
  Repeat,
  Zap,
  Pencil,
  Mic,
  X,
  LayoutGrid,
  FileText,
  Download,
  Upload,
  Settings,
  AlertTriangle,
  Languages
} from 'lucide-react';
import { 
  format, 
  addDays, 
  startOfToday, 
  isSameDay, 
  parseISO, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  isToday,
  addMonths,
  subMonths,
  eachDayOfInterval,
  startOfDay
} from 'date-fns';
import { ptBR, it } from 'date-fns/locale';
import { motion, AnimatePresence } from 'motion/react';
import { AgendaItem, Category, RecurrenceType, NotesData } from './types';
import { storage } from './lib/storage';
import { parseNotes } from './lib/notes';
import PhotoPicker from './components/PhotoPicker';
import Notes from './components/Notes';
import Ledger from './components/Ledger';
import { entryAmount, readEntries, formatAmount, prefix as ledgerPrefix, namePrefix, punchKey, readPunch, type Entry, type Punch } from './lib/ledger';
import DayWeather from './components/DayWeather';
import { checkItemVisibility, getItemsForDay } from './lib/agendaDay';
import { getSearchReferenceDates } from './lib/agendaSearch';

type Language = 'pt' | 'it';

type BrowserSpeechRecognitionResult = {
  length: number;
  isFinal?: boolean;
  [index: number]: { transcript: string };
};

type BrowserSpeechRecognitionEvent = {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
  resultIndex?: number;
};

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  abort: () => void;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

const LANGUAGE_STORAGE_KEY = 'agenda_mental_language';
const RECENT_TEXTS_STORAGE_KEY = 'agenda_mental_recent_texts';
const LONG_PRESS_MS = 550;

const getSpeechRecognitionConstructor = (): BrowserSpeechRecognitionConstructor | null => {
  if (typeof window === 'undefined') return null;

  const speechWindow = window as Window & {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  };

  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
};

const normalizeRecentTexts = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const texts: string[] = [];

  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.trim().replace(/\s+/g, ' ');
    const key = text.toLocaleLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    texts.push(text);
  }

  return texts;
};

const getStoredRecentTexts = (): string[] => {
  if (typeof window === 'undefined') return [];

  try {
    return normalizeRecentTexts(JSON.parse(localStorage.getItem(RECENT_TEXTS_STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
};

const saveRecentTexts = (texts: string[]) => {
  localStorage.setItem(RECENT_TEXTS_STORAGE_KEY, JSON.stringify(normalizeRecentTexts(texts)));
};

export const getInitialLanguage = (): Language => {
  if (typeof window === 'undefined') return 'pt';
  return localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'it' ? 'it' : 'pt';
};

export const TRANSLATIONS = {
  pt: {
    pdf: {
      download: 'Baixar relatório do dia', title: 'Calibração PDF', test: 'Gerar PDF de teste',
      save: 'Salvar configuração', reset: 'Restaurar padrão', copy: 'Copiar configuração',
      empty: 'Nenhuma anotação neste dia', loading: 'Carregando PDF...', generating: 'Gerando PDF...',
      saved: 'Configuração salva', copied: 'Configuração copiada', resetDone: 'Padrão restaurado',
      error: 'Não foi possível gerar ou carregar o PDF.', storageError: 'Não foi possível salvar a calibração.',
      unsupported: 'A fonte do PDF não suporta estes caracteres:', invalid: 'Revise os valores: a área e os textos devem caber na página e nas linhas.',
      back: 'Voltar à agenda', description: 'Descrição', date: 'Data', width: 'Largura', firstY: 'Y da primeira linha',
      spacing: 'Espaçamento entre linhas', font: 'Fonte', minFont: 'Fonte mínima', baseline: 'Baseline',
      zoom: 'Zoom visual', hint: 'Arraste os textos ou ajuste os campos em pontos PDF. O zoom não altera as coordenadas.',
      json: 'Configuração JSON',
    },
    weather: { title: 'Tempo do dia', sereno: 'Ensolarado', nuvoloso: 'Nublado', pioggia: 'Chuva', error: 'Tempo indisponível para esta data. Tente novamente.', loading: 'Consultando o tempo…', location: 'Permita a localização para consultar o tempo.', retry: 'Usar minha localização / tentar novamente', city: 'Cidade', search: 'Buscar', reference: 'Local de referência: sem localização registrada neste dia', forecast: 'Previsão do dia · mínima / máxima', history: 'Histórico do dia · mínima / máxima', snow: 'Neve indicada pela fonte meteorológica', empty: 'Nenhuma cidade encontrada.' },
    scheduling: { time: 'Horário', confirm: 'Confirmar agendamento', cancel: 'Cancelar' },
    recurrence: { none: 'Não repetir', daily: 'Diário', weekly: 'Semanal', monthly: 'Mensal', workdays: 'Seg-Sex', monSat: 'Seg-Sáb' },
    alerts: { load: 'Nao foi possivel carregar os dados salvos neste dispositivo.', save: 'Falha ao salvar. Faça um backup agora para evitar perdas.', notes: 'Nao foi possivel salvar o bloco de notas neste dispositivo.', invalidBackup: 'Backup invalido. Selecione um arquivo JSON gerado pelo sistema.', invalidImage: 'Nao foi possivel abrir essa foto no navegador. No iPhone, ajuste a camera para Mais Compativel/JPEG ou escolha uma foto JPG/PNG.' },
    placeholders: { task: 'Ex: Preciso ir ao médico às 14h', newCategory: 'Nova...', search: 'Pesquisar em todas as marcações...', notes: 'Escreva suas notas aqui...' },
    titles: { addNow: 'Registrar agora', addNowDisabled: 'O botão Agora só funciona no dia atual', collapseOpen: 'Mostrar formulário', collapseClose: 'Ver apenas compromissos', options: 'Opções', openOptions: 'Abrir opções', clearSearch: 'Limpar pesquisa', today: 'Dia atual', completedOnDay: 'Tarefas concluídas neste dia', speechInput: 'Falar para escrever', speechInputListening: 'Ouvindo...' },
    ui: { all: 'Tudo', now: 'Agora', today: 'Hoje', schedule: 'Agendar', repeat: 'Repetir:', recentTexts: 'Recentes', notesTitle: 'Bloco de Notas', privateNotes: 'Notas', appointments: ' notas', list: 'Lista', visual: 'Buscar', overview: 'Resumo', categoryFilter: 'Todas as categorias', notes: 'Notas', calendar: 'Calendário', seeAll: 'Ver Tudo', backup: 'Backup', restore: 'Restaurar', language: 'Linguagem', portuguese: 'Português', italian: 'Italiano', searchTopic: 'Todas as marcações', showMore: 'Mostrar mais resultados', results: 'resultado(s)', noResults: 'Nenhuma marcação encontrada.', showing: 'Mostrando', of: 'de', freeNotes: 'Espaço livre para anotações rápidas.', chars: 'chars', lastUpdate: 'Ultima atualizacao:', noUpdate: 'Sem atualizacao', day: 'Dia', week: 'Semana', total: 'Total', pending: 'Pendentes', completed: 'Concluídos', noVisualItems: 'Sem itens para visualizar', uncategorized: 'Sem categoria', completedLower: 'concluídos', noCategoryItems: 'Sem marcações nesta categoria.', emptyList: 'Lista vazia', info: 'Informações', privacy: 'Sua agenda é 100% privada e reside apenas neste dispositivo.', operational: 'Sistema Operacional', agenda: 'Agenda', edit: 'Editar', delete: 'Excluir', close: 'FECHAR', doneAt: 'Feito às', timeConnector: 'às' },
    editModal: { title: 'Editar Compromisso', text: 'Texto', time: 'Hora', category: 'Categoria', repeat: 'Repetir', cancel: 'Cancelar', save: 'Salvar' },
    undoModal: { eyebrow: 'Desfazer conclusão', title: 'Perder horário salvo?', beforeDate: 'Esta tarefa foi marcada como feita em', afterDate: 'Ao desfazer, esse horário será apagado.', keep: 'Manter', undo: 'Desfazer' },
    deleteModal: { title: 'Excluir Compromisso', single: 'Tem certeza que deseja excluir este compromisso?', recurring: 'Este é um compromisso recorrente. Como deseja excluí-lo?', cancel: 'Cancelar', delete: 'Excluir', onlyThisDate: 'Apenas desta data', allOccurrences: 'Todas as ocorrências' },
    searchTerms: { done: 'concluido concluída concluido done feito', pending: 'pendente aberta' },
    weekdays: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
    dateRangeSeparator: 'a',
  },
  it: {
    pdf: {
      download: 'Scarica report giornaliero', title: 'Calibrazione PDF', test: 'Genera PDF di prova',
      save: 'Salva configurazione', reset: 'Ripristina predefiniti', copy: 'Copia configurazione',
      empty: 'Nessuna voce in questo giorno', loading: 'Caricamento PDF...', generating: 'Generazione PDF...',
      saved: 'Configurazione salvata', copied: 'Configurazione copiata', resetDone: 'Predefiniti ripristinati',
      error: 'Non è stato possibile generare o caricare il PDF.', storageError: 'Non è stato possibile salvare la calibrazione.',
      unsupported: 'Il font PDF non supporta questi caratteri:', invalid: 'Controlla i valori: area e testi devono rientrare nella pagina e nelle righe.',
      back: 'Torna all’agenda', description: 'Descrizione', date: 'Data', width: 'Larghezza', firstY: 'Y della prima riga',
      spacing: 'Spaziatura tra righe', font: 'Font', minFont: 'Font minimo', baseline: 'Baseline',
      zoom: 'Zoom visivo', hint: 'Trascina i testi o regola i campi in punti PDF. Lo zoom non modifica le coordinate.',
      json: 'Configurazione JSON',
    },
    weather: { title: 'Meteo del giorno', sereno: 'Sereno', nuvoloso: 'Nuvoloso', pioggia: 'Pioggia', error: 'Meteo non disponibile per questa data. Riprova.', loading: 'Caricamento meteo…', location: 'Consenti la posizione per consultare il meteo.', retry: 'Usa la mia posizione / riprova', city: 'Città', search: 'Cerca', reference: 'Località di riferimento: posizione non registrata in questo giorno', forecast: 'Previsione del giorno · minima / massima', history: 'Storico del giorno · minima / massima', snow: 'Neve indicata dalla fonte meteorologica', empty: 'Nessuna città trovata.' },
    scheduling: { time: 'Orario', confirm: 'Conferma programmazione', cancel: 'Annulla' },
    recurrence: { none: 'Non ripetere', daily: 'Giornaliero', weekly: 'Settimanale', monthly: 'Mensile', workdays: 'Lun-Ven', monSat: 'Lun-Sab' },
    alerts: { load: 'Non è stato possibile caricare i dati salvati su questo dispositivo.', save: 'Salvataggio non riuscito. Crea subito un backup per evitare perdite.', notes: 'Non è stato possibile salvare il blocco note su questo dispositivo.', invalidBackup: 'Backup non valido. Seleziona un file JSON generato dal sistema.', invalidImage: 'Non è stato possibile aprire questa foto nel browser. Su iPhone, imposta la fotocamera su Massima compatibilità/JPEG oppure scegli una foto JPG/PNG.' },
    placeholders: { task: 'Es: Devo andare dal medico alle 14:00', newCategory: 'Nuova...', search: 'Cerca in tutte le voci...', notes: 'Scrivi qui le tue note...' },
    titles: { addNow: 'Registra adesso', addNowDisabled: 'Il pulsante Adesso funziona solo nel giorno corrente', collapseOpen: 'Mostra modulo', collapseClose: 'Mostra solo impegni', options: 'Opzioni', openOptions: 'Apri opzioni', clearSearch: 'Cancella ricerca', today: 'Giorno corrente', completedOnDay: 'Attività completate in questo giorno', speechInput: 'Parla per scrivere', speechInputListening: 'In ascolto...' },
    ui: { all: 'Tutto', now: 'Adesso', today: 'Oggi', schedule: 'Programma', repeat: 'Ripeti:', recentTexts: 'Recenti', notesTitle: 'Blocco Note', privateNotes: 'Note private', appointments: 'Impegni', list: 'Lista', visual: 'Cerca', overview: 'Riepilogo', categoryFilter: 'Tutte le categorie', notes: 'Note', calendar: 'Calendario', seeAll: 'Vedi Tutto', backup: 'Backup', restore: 'Ripristina', language: 'Lingua', portuguese: 'Portoghese', italian: 'Italiano', searchTopic: 'Tutte le voci', showMore: 'Mostra altri risultati', results: 'risultato/i', noResults: 'Nessuna voce trovata.', showing: 'Mostrando', of: 'di', freeNotes: 'Spazio libero per annotazioni rapide.', chars: 'caratteri', lastUpdate: 'Ultimo aggiornamento:', noUpdate: 'Nessun aggiornamento', day: 'Giorno', week: 'Settimana', total: 'Totale', pending: 'In sospeso', completed: 'Completati', noVisualItems: 'Nessun elemento da visualizzare', uncategorized: 'Senza categoria', completedLower: 'completati', noCategoryItems: 'Nessuna voce in questa categoria.', emptyList: 'Lista vuota', info: 'Informazioni', privacy: 'La tua agenda è privata al 100% e resta solo su questo dispositivo.', operational: 'Sistema operativo', agenda: 'Agenda', edit: 'Modifica', delete: 'Elimina', close: 'CHIUDI', doneAt: 'Fatto alle', timeConnector: 'alle' },
    editModal: { title: 'Modifica Impegno', text: 'Testo', time: 'Ora', category: 'Categoria', repeat: 'Ripeti', cancel: 'Annulla', save: 'Salva' },
    undoModal: { eyebrow: 'Annulla completamento', title: "Perdere l'orario salvato?", beforeDate: 'Questa attività è stata segnata come fatta il', afterDate: 'Se annulli, questo orario verrà cancellato.', keep: 'Mantieni', undo: 'Annulla' },
    deleteModal: { title: 'Elimina Impegno', single: 'Sei sicuro di voler eliminare questo impegno?', recurring: 'Questo è un impegno ricorrente. Come vuoi eliminarlo?', cancel: 'Annulla', delete: 'Elimina', onlyThisDate: 'Solo questa data', allOccurrences: 'Tutte le occorrenze' },
    searchTerms: { done: 'completato completata concluso fatta fatto done', pending: 'in sospeso aperta' },
    weekdays: ['D', 'L', 'M', 'M', 'G', 'V', 'S'],
    dateRangeSeparator: 'a',
  },
} as const;

const CATEGORY_STYLES: Record<string, string> = {
  'Trabalho': '#007BFF',
  'Casa': '#FD7E14',
  'Pagamentos': '#28A745',
  'Saúde': '#DC3545',
  'Outros': '#6C757D',
};

const RECURRENCE_OPTIONS: { labelKey: keyof typeof TRANSLATIONS.pt.recurrence; value: RecurrenceType }[] = [
  { labelKey: 'none', value: 'none' },
  { labelKey: 'daily', value: 'daily' },
  { labelKey: 'weekly', value: 'weekly' },
  { labelKey: 'monthly', value: 'monthly' },
  { labelKey: 'workdays', value: 'workdays' },
  { labelKey: 'monSat', value: 'mon-sat' },
];

const normalizeSearchText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const getCompletionTimestamp = (item: AgendaItem, dateKey: string): number | null => {
  const timestamp = item.completedAtByDate?.[dateKey];
  return typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : null;
};

const photosOf = (item: AgendaItem) => [
  ...(item.image ? [item.image] : []),
  ...(Array.isArray(item.extraImages) ? item.extraImages.filter(src => typeof src === 'string' && src) : []),
];

const photoFields = (photos: string[]) => ({
  image: photos[0],
  extraImages: photos.length > 1 ? photos.slice(1) : undefined,
});

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [punch, setPunch] = useState<Punch | null>(() => {
    try { return readPunch(localStorage); } catch { return null; }
  });
  const [ledgerOpen, setLedgerOpen] = useState(() => {
    try { return Boolean(punch) || localStorage.getItem('agenda_mental_last_screen') === 'ledger'; }
    catch { return Boolean(punch); }
  });
  useEffect(() => {
    try { localStorage.setItem('agenda_mental_last_screen', ledgerOpen ? 'ledger' : 'notes'); } catch {}
  }, [ledgerOpen]);
  useEffect(() => {
    const resume = () => {
      try {
        const running = readPunch(localStorage);
        setPunch(previous => previous?.id === running?.id ? previous : running);
        if (running) setLedgerOpen(true);
      } catch { /* Keep the current screen if the browser temporarily denies storage. */ }
    };
    const onVisible = () => { if (!document.hidden) resume(); };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === punchKey || event.key.startsWith(ledgerPrefix + 'punch-')) resume();
    };
    resume();
    window.addEventListener('pageshow', resume);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const [ledgerEntries, setLedgerEntries] = useState<Entry[]>([]);
  useEffect(() => {
    if (ledgerOpen) return;
    function refreshLedger() {
      try { setLedgerEntries(readEntries(localStorage)); } catch { setLedgerEntries([]); }
    }
    refreshLedger();
    const update = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(ledgerPrefix) || event.key.startsWith(namePrefix)) refreshLedger();
    };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [ledgerOpen]);
  const ledgerDates = useMemo(() => new Set(ledgerEntries.map(entry => entry.date)), [ledgerEntries]);
  const t = TRANSLATIONS[language];
  const dateLocale = language === 'it' ? it : ptBR;

  const getRecurrenceLabel = (value: RecurrenceType): string => {
    const option = RECURRENCE_OPTIONS.find((item) => item.value === value);
    return option ? t.recurrence[option.labelKey] : '';
  };

  const [items, setItems] = useState<AgendaItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [recentTexts, setRecentTexts] = useState<string[]>(getStoredRecentTexts);
  const [isRecentTextsOpen, setIsRecentTextsOpen] = useState(false);
  const [recentTextToDelete, setRecentTextToDelete] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [filterCategory, setFilterCategory] = useState<Category | 'Tudo'>('Tudo');
  const [selectedRecurrence, setSelectedRecurrence] = useState<RecurrenceType>('none');
  const [selectedDate, setSelectedDate] = useState<Date>(startOfToday());
  const [selectedTime, setSelectedTime] = useState(format(new Date(), 'HH:mm'));
  const [isScheduling, setIsScheduling] = useState(false);
  const [activeTab, setActiveTab ] = useState<'list' | 'visual' | 'calendar' | 'notes'>('list');
  const [visualScope, setVisualScope] = useState<'day' | 'week' | 'all'>('all');
  const isSearch = activeTab === 'visual';
  const scrollArea = useRef<HTMLElement>(null);
  useEffect(() => { scrollArea.current?.scrollTo(0, 0); }, [activeTab]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [notes, setNotes] = useState<NotesData>({ content: '', updatedAt: null, documents: [] });
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResultLimit, setSearchResultLimit] = useState(12);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [isListeningToSpeech, setIsListeningToSpeech] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Edit/Delete Modals Mode
  const [editingItem, setEditingItem] = useState<AgendaItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<AgendaItem | null>(null);
  const [undoingCompletion, setUndoingCompletion] = useState<{
    item: AgendaItem;
    dateKey: string;
    dateLabel: string;
    completedAtLabel: string | null;
  } | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<Category>('');
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceType>('none');
  const [editTime, setEditTime] = useState('');
  
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputAreaRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressRecentTextsOpenRef = useRef(false);
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechInputBaseRef = useRef('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const actions = useRef<HTMLDialogElement>(null);
  const actionItem = useRef<AgendaItem | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language === 'it' ? 'it' : 'pt-BR';
  }, [language]);

  // Load data on mount
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const [savedItems, savedCats, savedNotes] = await Promise.all([
          storage.getItems(),
          Promise.resolve(storage.getCategories()),
          Promise.resolve(storage.getNotes()),
        ]);

        if (!isMounted) return;
        setItems(savedItems);
        setCategories(savedCats);
        setNotes(savedNotes);
        setNotesLoaded(true);
        const storedRecentTexts = getStoredRecentTexts();
        const itemTexts = [...savedItems]
          .sort((a, b) => b.timestamp - a.timestamp)
          .map((item) => item.text);
        const nextRecentTexts = normalizeRecentTexts([...storedRecentTexts, ...itemTexts]);
        setRecentTexts(nextRecentTexts);
        saveRecentTexts(nextRecentTexts);
      } catch {
        if (!isMounted) return;
        alert(t.alerts.load);
      }
    };

    void loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;

    const closeOnOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (settingsRef.current && !settingsRef.current.contains(target) && !settingsMenuRef.current?.contains(target)) {
        setIsSettingsOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('touchstart', closeOnOutsideClick);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('touchstart', closeOnOutsideClick);
    };
  }, [isSettingsOpen]);

  useEffect(() => {
    if (!isRecentTextsOpen) return;

    const closeOnOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (inputAreaRef.current && !inputAreaRef.current.contains(target)) {
        setIsRecentTextsOpen(false);
        setRecentTextToDelete(null);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
    };
  }, [isRecentTextsOpen]);

  useEffect(() => {
    return () => {
      speechRecognitionRef.current?.abort();
    };
  }, []);

  const saveItemsSafely = async (nextItems: AgendaItem[]) => {
    try {
      await storage.saveItems(nextItems);
    } catch {
      alert(t.alerts.save);
    }
  };

  const handleNotesChange = (nextNotes: NotesData): boolean => {
    if (!notesLoaded) return false;
    try {
      storage.saveNotes(nextNotes);
      setNotes(nextNotes);
      return true;
    } catch {
      alert(t.alerts.notes);
      return false;
    }
  };

  const handleAddCategory = () => {
    if (!newCategoryName.trim()) return;
    if (categories.includes(newCategoryName.trim())) {
      setNewCategoryName('');
      setIsAddingCategory(false);
      return;
    }
    const updated = [...categories, newCategoryName.trim()];
    setCategories(updated);
    storage.saveCategories(updated);
    setNewCategoryName('');
    setIsAddingCategory(false);
  };

  const handleExportBackup = () => {
    if (!notesLoaded) { alert(t.alerts.load); return; }
    const payload = {
      version: 3,
      exportedAt: new Date().toISOString(),
      items,
      categories,
      notes,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const objectUrl = URL.createObjectURL(blob);
    const filename = `agenda-mental-backup-${format(new Date(), 'yyyy-MM-dd_HH-mm')}.json`;
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(objectUrl);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: unknown; categories?: unknown; notes?: unknown };

      if (!Array.isArray(parsed.items) || !Array.isArray(parsed.categories)) {
        throw new Error('Arquivo invalido');
      }

      const importedItems = (parsed.items as unknown[])
        .filter((value): value is AgendaItem => {
          if (!value || typeof value !== 'object') return false;
          const item = value as Partial<AgendaItem>;
          return (
            typeof item.id === 'string' &&
            typeof item.text === 'string' &&
            typeof item.timestamp === 'number' &&
            typeof item.category === 'string' &&
            typeof item.recurrence === 'string' &&
            Array.isArray(item.completedDates)
          );
        })
        .map((item) => {
          const completedAtByDate = item.completedAtByDate && typeof item.completedAtByDate === 'object'
            ? Object.fromEntries(
                Object.entries(item.completedAtByDate).filter((entry): entry is [string, number] => (
                  typeof entry[0] === 'string' &&
                  typeof entry[1] === 'number' &&
                  Number.isFinite(entry[1])
                ))
              )
            : undefined;

          return {
            ...item,
            completedDates: item.completedDates || [],
            completedAtByDate,
          };
        });
      const importedCategories = parsed.categories.filter(
        (value): value is string => typeof value === 'string'
      );
      const importedNotes = parseNotes(parsed.notes);
      storage.saveNotes(importedNotes);

      setItems(importedItems);
      setCategories(importedCategories);
      setFilterCategory('Tudo');
      setNotes(importedNotes);
      setNotesLoaded(true);
      storage.saveCategories(importedCategories);
      await saveItemsSafely(importedItems);
    } catch {
      alert(t.alerts.invalidBackup);
    } finally {
      e.target.value = '';
    }
  };

  const compressImage = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 720;
          const MAX_HEIGHT = 720;
          let width = img.width;
          let height = img.height;

          if (!width || !height) {
            throw new Error('Imagem sem dimensoes validas');
          }

          if (width > height && width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          } else if (height >= width && height > MAX_HEIGHT) {
            width = Math.round((width * MAX_HEIGHT) / height);
            height = MAX_HEIGHT;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas indisponivel');
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (!dataUrl.startsWith('data:image/jpeg')) {
            throw new Error('Falha ao converter imagem');
          }
          resolve(dataUrl);
        } catch (error) {
          reject(error);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Formato de imagem nao suportado'));
      };
      img.src = objectUrl;
    });
  };

  const handleImageChange = async (files: File[], draft?: AgendaItem) => {
    setProcessingPhoto(true);
    try {
      const photos: string[] = [];
      for (const file of files) {
        try { photos.push(await compressImage(file)); }
        catch { /* Keep the other photos in the selection. */ }
      }
      if (draft) setEditingItem(current => current === draft ? { ...draft, ...photoFields([...photosOf(draft), ...photos]) } : current);
      else setPendingImages(current => [...current, ...photos]);
      if (photos.length !== files.length) alert(t.alerts.invalidImage);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const deleteCategory = (cat: string) => {
    const updated = categories.filter(c => c !== cat);
    setCategories(updated);
    storage.saveCategories(updated);
    if (filterCategory === cat) setFilterCategory('Tudo');
  };

  const rememberRecentText = (text: string) => {
    const nextRecentTexts = normalizeRecentTexts([text, ...recentTexts]);
    setRecentTexts(nextRecentTexts);
    saveRecentTexts(nextRecentTexts);
  };

  const handleRecentTextSelect = (text: string) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    rememberRecentText(text);
    setInputText(text);
    setRecentTextToDelete(null);
    setIsRecentTextsOpen(false);
    suppressRecentTextsOpenRef.current = true;
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleRecentTextDelete = (text: string) => {
    const nextRecentTexts = recentTexts.filter((item) => item !== text);
    setRecentTexts(nextRecentTexts);
    saveRecentTexts(nextRecentTexts);
    setRecentTextToDelete(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const startRecentTextLongPress = (text: string) => {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setRecentTextToDelete(text);
      if (navigator.vibrate) {
        navigator.vibrate(12);
      }
    }, LONG_PRESS_MS);
  };

  const clearRecentTextLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleSpeechInput = () => {
    inputRef.current?.focus();
    setIsRecentTextsOpen(false);
    setRecentTextToDelete(null);

    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.abort();
      speechRecognitionRef.current = null;
      setIsListeningToSpeech(false);
      return;
    }

    const SpeechRecognition = getSpeechRecognitionConstructor();
    if (!SpeechRecognition) {
      return;
    }

    speechInputBaseRef.current = inputText.trim();

    const recognition = new SpeechRecognition();
    recognition.lang = language === 'it' ? 'it-IT' : 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onstart = () => {
      setIsListeningToSpeech(true);
    };

    recognition.onresult = (event) => {
      let interimTranscript = '';

      for (let index = event.resultIndex || 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      const spokenText = (finalTranscript || interimTranscript).trim();
      if (!spokenText) return;

      const baseText = speechInputBaseRef.current;
      setInputText(baseText ? `${baseText} ${spokenText}` : spokenText);
    };

    recognition.onerror = () => {
      setIsListeningToSpeech(false);
      speechRecognitionRef.current = null;
      inputRef.current?.focus();
    };

    recognition.onend = () => {
      setIsListeningToSpeech(false);
      speechRecognitionRef.current = null;
      inputRef.current?.focus();
    };

    speechRecognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setIsListeningToSpeech(false);
      speechRecognitionRef.current = null;
      inputRef.current?.focus();
    }
  };

  const openScheduling = () => {
    setSelectedTime(format(new Date(), 'HH:mm'));
    setIsRecentTextsOpen(false);
    setIsScheduling(true);
  };

  useEffect(() => {
    setIsScheduling(false);
  }, [selectedDate]);

  const handleAddItem = (isSpecificDay: boolean = false) => {
    if (processingPhoto || !inputText.trim()) return;
    if (!isSpecificDay && !isToday(selectedDate)) return;

    let finalTimestamp = Date.now();
    
    if (isSpecificDay) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(selectedTime)) return;
      const [hours, minutes] = selectedTime.split(':').map(Number);
      const scheduledDateWithTime = new Date(selectedDate);
      scheduledDateWithTime.setHours(hours, minutes, 0, 0);
      finalTimestamp = scheduledDateWithTime.getTime();
    }

    const newItem: AgendaItem = {
      id: crypto.randomUUID(),
      text: inputText,
      timestamp: finalTimestamp,
      category: filterCategory === 'Tudo' ? '' : filterCategory,
      completedDates: [],
      completedAtByDate: {},
      scheduledDate: format(isSpecificDay ? selectedDate : new Date(), 'yyyy-MM-dd'),
      recurrence: selectedRecurrence,
      ...photoFields(pendingImages),
    };

    const newItems = [...items, newItem];
    setItems(newItems);
    rememberRecentText(inputText);
    void saveItemsSafely(newItems);
    setInputText('');
    setIsRecentTextsOpen(false);
    setRecentTextToDelete(null);
    setPendingImages([]);
    setIsScheduling(false);
    // Reinicia o tempo para o momento atual para o próximo item
    setSelectedTime(format(new Date(), 'HH:mm'));
  };

  const toggleDone = (id: string) => {
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    const itemToToggle = items.find((item) => item.id === id);
    const isCurrentlyDone = itemToToggle?.completedDates?.includes(dateKey);

    if (isCurrentlyDone && itemToToggle) {
      const completedAt = getCompletionTimestamp(itemToToggle, dateKey);
      setUndoingCompletion({
        item: itemToToggle,
        dateKey,
        dateLabel: format(selectedDate, 'dd/MM/yy'),
        completedAtLabel: completedAt ? format(completedAt, 'HH:mm') : null,
      });
      return;
    }

    const newItems = items.map(item => {
      if (item.id === id) {
        const newCompletedDates = [...(item.completedDates || []), dateKey];
        const completedAtByDate = { ...(item.completedAtByDate || {}) };
        completedAtByDate[dateKey] = Date.now();

        return { ...item, completedDates: newCompletedDates, completedAtByDate };
      }
      return item;
    });
    setItems(newItems);
    void saveItemsSafely(newItems);
  };

  const confirmUndoCompletion = () => {
    if (!undoingCompletion) return;

    const { item: undoingItem, dateKey } = undoingCompletion;
    const newItems = items.map(item => {
      if (item.id === undoingItem.id) {
        const completedAtByDate = { ...(item.completedAtByDate || {}) };
        delete completedAtByDate[dateKey];

        return {
          ...item,
          completedDates: (item.completedDates || []).filter(d => d !== dateKey),
          completedAtByDate,
        };
      }
      return item;
    });

    setItems(newItems);
    setUndoingCompletion(null);
    void saveItemsSafely(newItems);
  };

  const deleteItem = (id: string, all: boolean = true) => {
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    
    if (all) {
      const newItems = items.filter(item => item.id !== id);
      setItems(newItems);
      void saveItemsSafely(newItems);
    } else {
      const newItems = items.map(item => {
        if (item.id === id) {
          const exceptions = item.exceptionDates || [];
          return { ...item, exceptionDates: [...exceptions, dateKey] };
        }
        return item;
      });
      setItems(newItems);
      void saveItemsSafely(newItems);
    }
    setDeletingItem(null);
  };

  const handleUpdateItem = () => {
    if (processingPhoto || !editingItem || !editText.trim()) return;

    const [hours, minutes] = editTime.split(':').map(Number);
    const updatedTimestamp = new Date(editingItem.timestamp);
    updatedTimestamp.setHours(hours, minutes);

    const newItems = items.map(item => {
      if (item.id === editingItem.id) {
        return {
          ...item,
          ...photoFields(photosOf(editingItem)),
          text: editText,
          category: editCategory,
          recurrence: editRecurrence,
          timestamp: updatedTimestamp.getTime()
        };
      }
      return item;
    });

    setItems(newItems);
    void saveItemsSafely(newItems);
    setEditingItem(null);
  };

  const dailyItems = useMemo(() => getItemsForDay(items, selectedDate), [items, selectedDate]);
  const filteredItems = useMemo(
    () => dailyItems.filter(item => filterCategory === 'Tudo' || item.category === filterCategory),
    [dailyItems, filterCategory]
  );
  const reportTexts = useMemo(() => dailyItems.map(item => item.text).filter(text => text.trim()), [dailyItems]);

  const handleDownloadReport = async () => {
    if (isGeneratingReport || !reportTexts.length) return;
    setIsGeneratingReport(true);
    try {
      const reportDayKey = format(selectedDate, 'yyyy-MM-dd');
      const weather = await loadWeather(reportDayKey).catch(() => getRecordedWeather(reportDayKey));
      if (!weather) { alert(t.weather.error); return; }
      const { downloadDailyReport } = await import('./lib/reportPdf');
      await downloadDailyReport(reportTexts, selectedDate, undefined, t.weather[weatherKind(weather.code)]);
    } catch (error) {
      const failure = error as { code?: string; detail?: string };
      alert(failure.code === 'unsupported' ? `${t.pdf.unsupported} ${failure.detail}`
        : failure.code === 'invalid' ? t.pdf.invalid : t.pdf.error);
    } finally { setIsGeneratingReport(false); }
  };

  const selectedDateKey = useMemo(
    () => format(selectedDate, 'yyyy-MM-dd'),
    [selectedDate]
  );

  const ledgerDay = useMemo(() => {
    const groups = new Map<string, { name: string; unit: Entry['unit']; amount: number; count: number }>();
    for (const entry of ledgerEntries) {
      if (entry.date !== selectedDateKey || filterCategory !== 'Tudo') continue;
      const key = JSON.stringify([entry.book?.toLowerCase(), entry.unit]);
      const group = groups.get(key) ?? { name: entry.name, unit: entry.unit, amount: 0, count: 0 };
      group.amount += entryAmount(entry);
      group.count++;
      groups.set(key, group);
    }
    return [...groups.entries()];
  }, [ledgerEntries, selectedDateKey, filterCategory]);

  const visualWeekRange = useMemo(() => {
    const start = startOfWeek(selectedDate, { weekStartsOn: 1 });
    const end = endOfWeek(selectedDate, { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start, end });
    return {
      start,
      end,
      days,
      startKey: format(start, 'yyyy-MM-dd'),
      endKey: format(end, 'yyyy-MM-dd'),
    };
  }, [selectedDate]);

  const visualItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCategory = filterCategory === 'Tudo' || item.category === filterCategory;
      if (!matchesCategory) return false;

      if (visualScope === 'all') return true;
      if (visualScope === 'day') return checkItemVisibility(item, selectedDate);
      return visualWeekRange.days.some((day) => checkItemVisibility(item, day));
    }).sort((a, b) => a.timestamp - b.timestamp);
  }, [items, filterCategory, visualScope, selectedDate, visualWeekRange.days]);

  const isItemDoneInVisualScope = (item: AgendaItem): boolean => {
    const completedDates = item.completedDates || [];

    if (visualScope === 'all') {
      return completedDates.length > 0;
    }

    if (visualScope === 'week') {
      return completedDates.some((date) => (
        date >= visualWeekRange.startKey && date <= visualWeekRange.endKey
      ));
    }

    return completedDates.includes(selectedDateKey);
  };

  const visualCategoryTimeline = useMemo(() => {
    const categoryDayMap: Record<string, Record<string, {
      dayDate: Date;
      entries: Array<{ item: AgendaItem; isDone: boolean }>;
    }>> = {};

    for (const item of visualItems) {
      const occurrenceDates: Date[] = [];

      if (visualScope === 'day') {
        if (checkItemVisibility(item, selectedDate)) {
          occurrenceDates.push(selectedDate);
        }
      } else if (visualScope === 'week') {
        for (const day of visualWeekRange.days) {
          if (checkItemVisibility(item, day)) {
            occurrenceDates.push(day);
          }
        }
      } else {
        const fallbackDate = new Date(item.timestamp);
        const baseDate = item.scheduledDate ? parseISO(item.scheduledDate) : fallbackDate;
        const validDate = Number.isNaN(baseDate.getTime()) ? fallbackDate : baseDate;
        occurrenceDates.push(validDate);
      }

      for (const occurrenceDate of occurrenceDates) {
        const dayKey = format(occurrenceDate, 'yyyy-MM-dd');

        if (!categoryDayMap[item.category]) {
          categoryDayMap[item.category] = {};
        }
        if (!categoryDayMap[item.category][dayKey]) {
          categoryDayMap[item.category][dayKey] = {
            dayDate: occurrenceDate,
            entries: [],
          };
        }

        const isDone = visualScope === 'all'
          ? (item.completedDates?.length || 0) > 0
          : (item.completedDates || []).includes(dayKey);

        categoryDayMap[item.category][dayKey].entries.push({ item, isDone });
      }
    }

    const timeline: Record<string, Array<{
      dayKey: string;
      dayDate: Date;
      entries: Array<{ item: AgendaItem; isDone: boolean }>;
    }>> = {};

    for (const [category, dayMap] of Object.entries(categoryDayMap)) {
      timeline[category] = Object.entries(dayMap)
        .map(([dayKey, data]) => ({
          dayKey,
          dayDate: data.dayDate,
          entries: [...data.entries].sort((a, b) => a.item.timestamp - b.item.timestamp),
        }))
        .sort((a, b) => a.dayKey.localeCompare(b.dayKey));
    }

    return timeline;
  }, [visualItems, visualScope, selectedDate, visualWeekRange.days]);

  const visualSummary = useMemo(() => {
    const groupedByCategory: Record<string, AgendaItem[]> = {};
    let completed = 0;

    for (const item of visualItems) {
      if (isItemDoneInVisualScope(item)) {
        completed += 1;
      }

      if (!groupedByCategory[item.category]) {
        groupedByCategory[item.category] = [];
      }
      groupedByCategory[item.category].push(item);
    }

    const categoryCards = Object.entries(groupedByCategory)
      .map(([category, categoryItems]) => {
        const doneCount = categoryItems.filter((item) =>
          isItemDoneInVisualScope(item)
        ).length;

        return {
          category,
          items: categoryItems,
          doneCount,
          total: categoryItems.length,
        };
      })
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, language === 'it' ? 'it-IT' : 'pt-BR'));

    return {
      total: visualItems.length,
      completed,
      pending: visualItems.length - completed,
      categoryCards,
    };
  }, [visualItems, visualScope, selectedDateKey, visualWeekRange.startKey, visualWeekRange.endKey, language]);

  const openAgendaForDate = (date: Date) => {
    const safeDate = startOfDay(date);
    setSelectedDate(safeDate);
    setCurrentMonth(safeDate);
    setFilterCategory('Tudo');
    setActiveTab('list');
  };

  const openAgendaForItem = (itemId: string, date: Date) => {
    openAgendaForDate(date);
    setSearchQuery('');
    setFocusedItemId(itemId);
  };

  const normalizedSearchQuery = useMemo(
    () => normalizeSearchText(searchQuery.trim()),
    [searchQuery]
  );

  const searchAgendaResults = useMemo(() => {
    if (!normalizedSearchQuery) return [];

    return items
      .flatMap((item) => getSearchReferenceDates(item, selectedDate).map((referenceDate) => {
        const referenceDateKey = format(referenceDate, 'yyyy-MM-dd');
        const recurrenceLabel = getRecurrenceLabel(item.recurrence);
        const isDoneOnReferenceDate = (item.completedDates || []).includes(referenceDateKey);
        const completedAt = getCompletionTimestamp(item, referenceDateKey);
        const searchIndex = normalizeSearchText(
          [
            item.text,
            item.category,
            recurrenceLabel,
            format(referenceDate, 'dd/MM/yy'),
            format(referenceDate, 'dd/MM/yyyy'),
            referenceDateKey,
            format(item.timestamp, 'HH:mm'),
            completedAt ? `${t.ui.doneAt} ${format(completedAt, 'HH:mm')}` : '',
            isDoneOnReferenceDate ? t.searchTerms.done : t.searchTerms.pending,
          ].join(' ')
        );

        if (!searchIndex.includes(normalizedSearchQuery)) {
          return null;
        }

        return {
          id: item.id,
          text: item.text,
          category: item.category,
          recurrenceLabel,
          isDoneOnReferenceDate,
          referenceDate,
          timestamp: item.timestamp,
          referenceDateLabel: format(referenceDate, 'dd/MM/yy'),
          timeLabel: format(item.timestamp, 'HH:mm'),
          completedAtLabel: completedAt ? format(completedAt, 'HH:mm') : null,
        };
      }))
      .filter((result): result is {
        id: string;
        text: string;
        category: string;
        recurrenceLabel: string;
        isDoneOnReferenceDate: boolean;
        referenceDate: Date;
        timestamp: number;
        referenceDateLabel: string;
        timeLabel: string;
        completedAtLabel: string | null;
      } => result !== null)
      .sort((a, b) => b.referenceDate.getTime() - a.referenceDate.getTime() || b.timestamp - a.timestamp);
  }, [items, normalizedSearchQuery, selectedDate, language]);

  const visibleAgendaResults = useMemo(
    () => searchAgendaResults.slice(0, searchResultLimit),
    [searchAgendaResults, searchResultLimit]
  );

  const handleCategoryFilterSelect = (category: string) => {
    setFilterCategory((prev) => (prev === category ? 'Tudo' : category));
  };

  const hasItemsOnDay = (date: Date) => {
    return items.some(item => checkItemVisibility(item, date));
  };

  const hasCompletedItemsOnDay = (date: Date) => {
    const dayKey = format(date, 'yyyy-MM-dd');
    return items.some((item) => item.completedDates?.includes(dayKey));
  };

  const isSelectedDateToday = isToday(selectedDate);

  useEffect(() => {
    if (!focusedItemId || activeTab !== 'list') return;

    const targetId = `agenda-item-${focusedItemId}`;
    const scrollTimer = window.setTimeout(() => {
      const target = document.getElementById(targetId);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);

    const clearHighlightTimer = window.setTimeout(() => {
      setFocusedItemId((current) => (current === focusedItemId ? null : current));
    }, 2600);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [focusedItemId, activeTab, filteredItems.length]);

  // Calendar rendering helpers
  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const visibleRecentTexts = useMemo(() => {
    const query = inputText.trim().toLocaleLowerCase();
    if (!query) return recentTexts;
    return recentTexts.filter((text) => text.toLocaleLowerCase().includes(query));
  }, [inputText, recentTexts]);

  if (ledgerOpen) return <Ledger language={language} punch={punch} onPunchChange={setPunch} onClose={() => setLedgerOpen(false)} />;

  return (
    <div className="app-shell flex flex-col bg-bg text-ink selection:bg-highlight/20 overflow-hidden">
      {/* Header */}
      <header className={`bg-white border-b-2 border-ink p-4 md:p-8 flex-col gap-4 z-30 shadow-sm flex-shrink-0 ${activeTab === 'notes' || isSearch ? 'hidden' : activeTab === 'calendar' ? 'hidden lg:flex' : 'flex'}`}>
        <div className="max-w-6xl mx-auto w-full">
          <AnimatePresence initial={false}>
            {!isHeaderCollapsed && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-visible space-y-4 md:space-y-6 mb-4"
              >
                <AnimatePresence>
                  {isRecentTextsOpen && visibleRecentTexts.length > 0 && (
                    <motion.button
                      type="button"
                      aria-label={t.ui.close}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => {
                        setIsRecentTextsOpen(false);
                        setRecentTextToDelete(null);
                      }}
                      className="fixed inset-0 z-30 cursor-default bg-ink/25 backdrop-blur-[2px]"
                    />
                  )}
                </AnimatePresence>
                <div className="flex flex-col md:flex-row gap-3">
                  <div ref={inputAreaRef} className="flex-grow relative z-40">
                    <input
                      ref={inputRef}
                      type="text"
                      placeholder={t.placeholders.task}
                      className="w-full h-[50px] md:h-[60px] pl-4 md:pl-6 pr-24 text-lg md:text-xl bg-white border-2 border-ink rounded-sm outline-none placeholder:text-neutral-400"
                      value={inputText}
                      onFocus={() => {
                        if (suppressRecentTextsOpenRef.current) {
                          suppressRecentTextsOpenRef.current = false;
                          return;
                        }

                        if (recentTexts.length > 0) {
                          setIsRecentTextsOpen(true);
                        }
                      }}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        if (recentTexts.length > 0) {
                          setIsRecentTextsOpen(true);
                        }
                        setRecentTextToDelete(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        if (isScheduling) handleAddItem(true);
                        else if (isToday(selectedDate)) handleAddItem(false);
                        else openScheduling();
                      }}
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <PhotoPicker compact language={language} images={pendingImages} busy={processingPhoto}
                        onPick={files => handleImageChange(files)} onRemove={index => setPendingImages(current => current.filter((_, i) => i !== index))} />
                      <button
                        type="button"
                        onClick={handleSpeechInput}
                        className={`p-2 rounded-sm transition-colors ${
                          isListeningToSpeech
                            ? 'bg-highlight text-white'
                            : 'text-neutral-400 hover:text-ink'
                        }`}
                        title={isListeningToSpeech ? t.titles.speechInputListening : t.titles.speechInput}
                        aria-label={isListeningToSpeech ? t.titles.speechInputListening : t.titles.speechInput}
                      >
                        <Mic size={20} />
                      </button>
                    </div>

                    <AnimatePresence>
                      {isRecentTextsOpen && visibleRecentTexts.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[min(56vh,390px)] overflow-y-auto overscroll-contain rounded-sm border-2 border-ink bg-white shadow-[6px_6px_0_rgba(33,37,41,0.18)]"
                        >
                          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-200 bg-white px-3 py-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
                              {t.ui.recentTexts}
                            </span>
                            <span className="text-[10px] font-bold tabular-nums text-neutral-400">
                              {visibleRecentTexts.length}
                            </span>
                          </div>
                          <div className="divide-y divide-neutral-100">
                            {visibleRecentTexts.map((text) => {
                              const isDeleteVisible = recentTextToDelete === text;

                              return (
                                <div
                                  key={text}
                                  className="flex min-h-[48px] items-stretch"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleRecentTextSelect(text)}
                                    onPointerDown={() => startRecentTextLongPress(text)}
                                    onPointerUp={clearRecentTextLongPress}
                                    onPointerCancel={clearRecentTextLongPress}
                                    onPointerLeave={clearRecentTextLongPress}
                                    onContextMenu={(event) => {
                                      event.preventDefault();
                                      setRecentTextToDelete(text);
                                    }}
                                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-neutral-50 active:bg-neutral-100"
                                  >
                                    <Clock size={17} className="flex-shrink-0 text-neutral-400" />
                                    <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-ink">
                                      {text}
                                    </span>
                                  </button>
                                  {isDeleteVisible && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleRecentTextDelete(text);
                                      }}
                                      className="m-2 ml-0 flex flex-shrink-0 items-center gap-1 rounded-sm border border-red-200 bg-red-50 px-2 text-[11px] font-black uppercase tracking-wide text-red-600"
                                    >
                                      <Trash2 size={13} />
                                      {t.ui.delete}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="flex gap-2">
                    {isSelectedDateToday && (
                    <button
                      disabled={processingPhoto} onClick={() => handleAddItem(false)}
                      className="flex-1 md:flex-none h-[50px] md:h-[60px] px-4 md:px-6 bg-ink text-white border-ink font-bold uppercase tracking-wider text-[11px] md:text-[13px] rounded-sm border-2 transition-all active:scale-95"
                      title={t.titles.addNow}
                    >
                      {t.ui.now}
                    </button>
                    )}
                    <button
                      onClick={openScheduling}
                      aria-expanded={isScheduling}
                      aria-controls="schedule-time-panel"
                      className="flex-1 md:flex-none h-[50px] md:h-[60px] px-4 md:px-6 bg-white text-ink font-bold uppercase tracking-wider text-[11px] md:text-[13px] rounded-sm transition-all active:scale-95 border-2 border-ink hover:bg-neutral-50"
                    >
                      {t.ui.schedule}
                    </button>
                  </div>
                </div>
                {isScheduling && (
                  <form
                    id="schedule-time-panel"
                    onSubmit={(event) => { event.preventDefault(); handleAddItem(true); }}
                    className="border-2 border-ink rounded-sm bg-neutral-50 p-4 space-y-3"
                  >
                    <p className="text-sm font-bold uppercase">
                      {format(selectedDate, 'eeee, dd/MM/yyyy', { locale: dateLocale })}
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                      <label className="flex w-full min-w-0 flex-col gap-1 sm:flex-1 text-sm font-bold">
                        {t.scheduling.time}
                        <input type="time" required value={selectedTime}
                          onChange={(event) => setSelectedTime(event.target.value)}
                          className="block w-full min-w-0 max-w-full box-border appearance-none min-h-[48px] border-2 border-border bg-white p-3 text-base rounded-sm outline-none focus:border-ink" />
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setIsScheduling(false)}
                          className="min-h-[48px] px-3 border-2 border-ink bg-white rounded-sm text-sm font-bold">
                          {t.scheduling.cancel}
                        </button>
                        <button type="submit" disabled={processingPhoto || !inputText.trim() || !selectedTime}
                          className="min-h-[48px] px-3 border-2 border-ink bg-ink text-white rounded-sm text-sm font-bold disabled:opacity-40">
                          {t.scheduling.confirm}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-col md:flex-row md:items-center gap-4 py-2 border-t border-ink/5 pt-4">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar flex-grow pr-4">
              <button 
                onClick={() => setIsHeaderCollapsed(!isHeaderCollapsed)}
                className={`flex-shrink-0 p-2 border-2 border-ink rounded-sm transition-all ${isHeaderCollapsed ? 'bg-highlight text-white' : 'bg-white text-ink'}`}
                title={isHeaderCollapsed ? t.titles.collapseOpen : t.titles.collapseClose}
              >
                <Plus size={16} className={`transition-transform duration-300 ${isHeaderCollapsed ? 'rotate-0' : 'rotate-45'}`} />
              </button>

              <button
                onClick={() => setFilterCategory('Tudo')}
                className={`text-[12px] font-bold uppercase tracking-widest whitespace-nowrap transition-all border-b-2 pb-1 ${
                  filterCategory === 'Tudo' 
                  ? 'text-ink border-highlight' 
                  : 'text-neutral-400 border-transparent hover:text-neutral-600'
                }`}
              >
                {t.ui.all}
              </button>
              {categories.map((cat) => (
                <div key={cat} className="group flex items-center gap-1">
                  <button
                    onClick={() => handleCategoryFilterSelect(cat)}
                    className={`text-[12px] font-bold uppercase tracking-widest whitespace-nowrap transition-all border-b-2 pb-1 ${
                      filterCategory === cat 
                      ? 'text-ink border-highlight' 
                      : 'text-neutral-400 border-transparent hover:text-neutral-600'
                    }`}
                  >
                    {cat}
                  </button>
                  <button 
                    onClick={() => deleteCategory(cat)}
                    className="opacity-0 group-hover:opacity-100 text-[8px] text-red-500 hover:text-red-700 transition-all font-black pb-1"
                  >
                    ✕
                  </button>
                </div>
              ))}
              
              {isAddingCategory ? (
                <div className="flex items-center gap-2">
                  <input 
                    autoFocus
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                    onBlur={() => !newCategoryName && setIsAddingCategory(false)}
                    placeholder={t.placeholders.newCategory}
                    className="bg-neutral-50 border-b-2 border-ink text-[11px] font-bold uppercase outline-none px-1 w-20"
                  />
                  <button onClick={handleAddCategory} className="text-highlight font-black text-sm">✓</button>
                </div>
              ) : (
                <button 
                  onClick={() => setIsAddingCategory(true)}
                  className="text-neutral-300 hover:text-highlight transition-all"
                >
                  <Plus size={16} strokeWidth={3} />
                </button>
              )}
            </div>

            <AnimatePresence>
              {!isHeaderCollapsed && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex items-center gap-3 md:gap-4 overflow-x-auto no-scrollbar"
                >
                  <div className="flex items-center gap-2 bg-neutral-50 p-1.5 px-3 border border-border rounded-sm whitespace-nowrap">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">{t.ui.repeat}</span>
                    <select 
                      value={selectedRecurrence}
                      onChange={(e) => setSelectedRecurrence(e.target.value as RecurrenceType)}
                      className="bg-transparent text-[11px] font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer p-0 h-auto appearance-none"
                    >
                      {RECURRENCE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{t.recurrence[opt.labelKey]}</option>
                      ))}
                    </select>
                  </div>
                  <button type="button" aria-label={language === 'it' ? 'Apri registro valori' : 'Abrir registro de valores'}
                    onClick={() => setLedgerOpen(true)}
                    className="grid min-h-11 min-w-11 place-items-center rounded-sm border border-emerald-700 bg-emerald-50 text-lg font-bold text-emerald-800">€</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <main ref={scrollArea} className="app-scroll flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden no-scrollbar">
        <div className={`max-w-6xl mx-auto min-h-full ${activeTab === 'calendar' ? 'max-lg:h-full' : 'pb-24 lg:pb-0'} ${activeTab === 'notes' ? '' : 'grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-0.5 bg-border'}`}>
          {/* Main Content */}
        <section className={`bg-white p-4 md:p-10 has-[[data-cone-view]]:pt-0 space-y-4 md:space-y-8 ${activeTab === 'calendar' ? 'hidden lg:block' : 'block'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 md:gap-4 mb-3 md:mb-6 [section:has(>[data-cone-view])>&]:hidden">
            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-ink uppercase min-w-0 break-words">
              {activeTab === 'notes' ? t.ui.notesTitle : isSearch ? t.ui.visual : format(selectedDate, 'eeee, dd/MM/yy', { locale: dateLocale })}
            </h1>
            <div className="flex items-center gap-2 md:gap-3 md:max-w-[70%] flex-wrap justify-end">
              {activeTab !== 'notes' && !isSearch && (
                <span className="text-[10px] md:text-sm font-bold text-neutral-400 uppercase tracking-widest whitespace-nowrap">
                  {`${filteredItems.length} ${t.ui.appointments}`}
                </span>
              )}

              <div className="hidden lg:flex items-center border border-border rounded-sm overflow-hidden flex-shrink-0">
                <button
                  onClick={() => setActiveTab('list')}
                  className={`px-2.5 md:px-3 py-2 text-[10px] font-black uppercase tracking-wider md:tracking-widest transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'list' ? 'bg-ink text-white' : 'bg-white text-neutral-500 hover:text-ink'
                  }`}
                >
                  <Clock size={12} />
                  {t.ui.list}
                </button>
                <button
                  onClick={() => setActiveTab('visual')}
                  className={`px-2.5 md:px-3 py-2 text-[10px] font-black uppercase tracking-wider md:tracking-widest transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'visual' ? 'bg-highlight text-white' : 'bg-white text-neutral-500 hover:text-ink'
                  }`}
                >
                  <Search size={12} />
                  {t.ui.visual}
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`px-2.5 md:px-3 py-2 text-[10px] font-black uppercase tracking-wider md:tracking-widest transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'notes' ? 'bg-ink text-white' : 'bg-white text-neutral-500 hover:text-ink'
                  }`}
                >
                  <FileText size={12} />
                  {t.ui.notes}
                </button>
              </div>

              <div className="relative flex-shrink-0" ref={settingsRef}>
                <button
                  onClick={() => setIsSettingsOpen((prev) => !prev)}
                  className={`px-2.5 py-1.5 text-[10px] font-black uppercase tracking-widest border rounded-sm transition-colors flex items-center gap-1.5 ${
                    isSettingsOpen
                      ? 'border-ink text-ink bg-neutral-50'
                      : 'border-border text-neutral-500 hover:text-ink hover:border-ink'
                  }`}
                  title={t.titles.options}
                  aria-label={t.titles.openOptions}
                >
                  <Settings size={13} />
                </button>

                {isSettingsOpen && createPortal(
                  <div ref={settingsMenuRef} className="fixed left-4 right-4 top-24 md:left-auto md:right-8 md:w-56 bg-white border border-border rounded-sm shadow-lg z-[80] p-1 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain">
                    <div className="px-3 py-2 border-b border-border mb-1">
                      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-2">
                        <Languages size={12} />
                        {t.ui.language}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          onClick={() => setLanguage('pt')}
                          className={`px-2 py-1.5 text-[8px] font-black uppercase tracking-wider border rounded-sm transition-colors truncate ${
                            language === 'pt'
                              ? 'bg-ink text-white border-ink'
                              : 'bg-white text-neutral-500 border-border hover:text-ink'
                          }`}
                        >
                          {t.ui.portuguese}
                        </button>
                        <button
                          onClick={() => setLanguage('it')}
                          className={`px-2 py-1.5 text-[8px] font-black uppercase tracking-wider border rounded-sm transition-colors truncate ${
                            language === 'it'
                              ? 'bg-ink text-white border-ink'
                              : 'bg-white text-neutral-500 border-border hover:text-ink'
                          }`}
                        >
                          {t.ui.italian}
                        </button>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        handleExportBackup();
                        setIsSettingsOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-[11px] font-bold uppercase tracking-widest text-neutral-600 hover:bg-neutral-50 hover:text-ink rounded-sm flex items-center gap-2"
                    >
                      <Download size={12} />
                      {t.ui.backup}
                    </button>
                    <button
                      onClick={() => {
                        backupInputRef.current?.click();
                        setIsSettingsOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-[11px] font-bold uppercase tracking-widest text-neutral-600 hover:bg-neutral-50 hover:text-ink rounded-sm flex items-center gap-2"
                    >
                      <Upload size={12} />
                      {t.ui.restore}
                    </button>
                    <div className="px-3 py-2 border-t border-border mt-1 text-xs text-neutral-500 space-y-2">
                      <p className="font-semibold">{t.ui.info}</p>
                      <p>{t.ui.privacy}</p>
                      <p className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500" />{t.ui.operational}</p>
                    </div>
                    <div className="px-3 py-2 border-t border-border text-[10px] text-neutral-400">
                      {t.weather.title}: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a> · <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" className="underline">GeoNames</a>
                    </div>
                  </div>, document.body
                )}
              </div>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </div>
          </div>

          {activeTab !== 'notes' && !isSearch && (
            <DayWeather key={selectedDateKey} dayKey={selectedDateKey} labels={t.weather} />
          )}

          <div className={`mb-6 space-y-3 ${activeTab === 'notes' ? 'hidden' : ''}`}>
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchResultLimit(12); }}
                aria-label={t.placeholders.search}
                enterKeyHint="search"
                placeholder={t.placeholders.search}
                className={`w-full pl-10 pr-10 border-2 font-medium outline-none focus:border-highlight ${isSearch ? 'h-14 rounded-xl border-blue-200 bg-blue-50/50 text-base' : 'h-11 border-border rounded-sm text-sm'}`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-ink"
                  title={t.titles.clearSearch}
                  aria-label={t.titles.clearSearch}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {normalizedSearchQuery && (
              <div className="grid grid-cols-1 gap-3">
                <div className="border border-border rounded-sm p-3 bg-neutral-50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
                      {t.ui.searchTopic}
                    </p>
                    <span className="text-[10px] font-bold text-neutral-400">
                      {searchAgendaResults.length} {t.ui.results}
                    </span>
                  </div>

                  {visibleAgendaResults.length === 0 ? (
                    <p className="text-sm text-neutral-400">{t.ui.noResults}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {visibleAgendaResults.map((result) => (
                        <button
                          key={`${result.id}-${result.referenceDateLabel}`}
                          onClick={() => openAgendaForItem(result.id, result.referenceDate)}
                          className="w-full text-left p-2 rounded-sm border border-transparent hover:border-border hover:bg-white transition-colors"
                        >
                          <p className={`text-sm break-words ${result.isDoneOnReferenceDate ? 'text-neutral-400 line-through' : 'text-ink'}`}>
                            {result.text}
                          </p>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 mt-1">
                            {result.referenceDateLabel} • {result.timeLabel} • {result.category}
                            {result.recurrenceLabel ? ` • ${result.recurrenceLabel}` : ''}
                            {result.completedAtLabel ? ` • ${t.ui.doneAt} ${result.completedAtLabel}` : ''}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchAgendaResults.length > visibleAgendaResults.length && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                        {t.ui.showing} {visibleAgendaResults.length} {t.ui.of} {searchAgendaResults.length}
                      </p>
                      <button type="button" onClick={() => setSearchResultLimit(limit => limit + 12)} className="w-full min-h-10 border border-border rounded-sm text-sm font-medium hover:bg-white">
                        {t.ui.showMore}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {activeTab === 'notes' ? (
            notesLoaded ? <Notes data={notes} language={language} onChange={handleNotesChange} /> : <p role="status">{t.alerts.load}</p>
          ) : isSearch ? normalizedSearchQuery ? null : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-lg">{t.ui.overview}</h2>
                {categories.length > 0 && (
                  <select aria-label={t.ui.categoryFilter} value={filterCategory} onChange={event => setFilterCategory(event.target.value)}
                    className="max-w-[64%] min-h-11 rounded-lg border border-border px-2 bg-white">
                    <option value="Tudo">{t.ui.categoryFilter}</option>
                    {categories.map(category => <option key={category}>{category}</option>)}
                  </select>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="grid grid-cols-3 w-full border border-border rounded-lg overflow-hidden [&>button]:min-h-11 [&>button]:px-1">
                  <button
                    onClick={() => setVisualScope('day')}
                    className={`px-3 py-2 text-[10px] font-black uppercase tracking-widest transition-colors ${
                      visualScope === 'day' ? 'bg-ink text-white' : 'bg-white text-neutral-500 hover:text-ink'
                    }`}
                  >
                    {t.ui.day}
                  </button>
                  <button
                    onClick={() => setVisualScope('week')}
                    className={`px-3 py-2 text-[10px] font-black uppercase tracking-widest transition-colors ${
                      visualScope === 'week' ? 'bg-ink text-white' : 'bg-white text-neutral-500 hover:text-ink'
                    }`}
                  >
                    {t.ui.week}
                  </button>
                  <button
                    onClick={() => setVisualScope('all')}
                    className={`px-3 py-2 text-[10px] font-black uppercase tracking-widest transition-colors ${
                      visualScope === 'all' ? 'bg-ink text-white' : 'bg-white text-neutral-500 hover:text-ink'
                    }`}
                  >
                    {t.ui.all}
                  </button>
                </div>

                {visualScope === 'day' && <span className="text-sm text-neutral-500">{format(selectedDate, 'eeee, dd/MM/yyyy', { locale: dateLocale })}</span>}
                {visualScope === 'week' && (
                  <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                    {format(visualWeekRange.start, 'dd/MM/yy')} {t.dateRangeSeparator} {format(visualWeekRange.end, 'dd/MM/yy')}
                  </span>
                )}
              </div>

              {visualItems.length === 0 ? (
                <div className="py-20 md:py-24 text-center border-2 border-dashed border-border rounded-sm">
                  <LayoutGrid className="mx-auto mb-4 text-neutral-200" size={40} />
                  <p className="text-neutral-400 font-bold uppercase text-[10px] tracking-widest">{t.ui.noVisualItems}</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                    <div className="p-2 sm:p-4 min-w-0 border border-border rounded-sm bg-neutral-50">
                      <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-1">{t.ui.total}</p>
                      <p className="text-2xl font-black text-ink">{visualSummary.total}</p>
                    </div>
                    <div className="p-2 sm:p-4 min-w-0 border border-border rounded-sm bg-neutral-50">
                      <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-1">{t.ui.pending}</p>
                      <p className="text-2xl font-black text-ink">{visualSummary.pending}</p>
                    </div>
                    <div className="p-2 sm:p-4 min-w-0 border border-border rounded-sm bg-neutral-50">
                      <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-1">{t.ui.completed}</p>
                      <p className="text-2xl font-black text-green-600">{visualSummary.completed}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {visualSummary.categoryCards.map((categoryCard) => {
                      const completionRate = categoryCard.total > 0
                        ? Math.round((categoryCard.doneCount / categoryCard.total) * 100)
                        : 0;
                      const dayGroups = visualCategoryTimeline[categoryCard.category] || [];

                      return (
                        <div
                          key={categoryCard.category}
                          className="p-4 border border-border rounded-sm bg-white shadow-sm"
                          style={{ borderLeft: `4px solid ${CATEGORY_STYLES[categoryCard.category] || '#343A40'}` }}
                        >
                          <div className="flex items-center justify-between gap-3 mb-3">
                            <div>
                              <p className="text-sm font-black uppercase tracking-wider text-ink">
                                {categoryCard.category || t.ui.uncategorized}
                              </p>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                                {categoryCard.doneCount}/{categoryCard.total} {t.ui.completedLower}
                              </p>
                            </div>
                            <span className="text-xs font-black text-highlight">{completionRate}%</span>
                          </div>

                          <div className="h-2 bg-neutral-100 rounded-full mb-4 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${completionRate}%`,
                                backgroundColor: CATEGORY_STYLES[categoryCard.category] || '#343A40',
                              }}
                            />
                          </div>

                          <div className="mt-3 pt-3 border-t border-border space-y-3">
                            {dayGroups.length === 0 ? (
                              <p className="text-[11px] font-bold text-neutral-400">{t.ui.noCategoryItems}</p>
                            ) : (
                              dayGroups.map((group) => (
                                <div key={`${categoryCard.category}-${group.dayKey}`} className="space-y-1.5">
                                  <button
                                    onClick={() => openAgendaForDate(group.dayDate)}
                                    className="text-[12px] font-black text-neutral-600 hover:text-ink hover:underline transition-colors"
                                  >
                                    {t.ui.day} {format(group.dayDate, 'dd/MM/yy')}
                                  </button>
                                  <div className="space-y-1.5">
                                    {group.entries.map((entry) => (
                                      <button
                                        key={`${entry.item.id}-${group.dayKey}`}
                                        onClick={() => openAgendaForDate(group.dayDate)}
                                        className="w-full flex items-start gap-2 text-left p-1.5 rounded-sm hover:bg-neutral-50 transition-colors"
                                      >
                                        {entry.isDone ? (
                                          <CheckCircle2 size={13} className="text-green-600 mt-0.5 flex-shrink-0" />
                                        ) : (
                                          <Circle size={13} className="text-neutral-300 mt-0.5 flex-shrink-0" />
                                        )}
                                        <span className="min-w-0">
                                          <span
                                            className={`block text-sm break-words ${entry.isDone ? 'line-through text-neutral-400' : 'text-ink'}`}
                                          >
                                            - {entry.item.text}
                                          </span>
                                          {entry.isDone && getCompletionTimestamp(entry.item, group.dayKey) && (
                                            <span className="block mt-0.5 text-[10px] font-bold uppercase tracking-widest text-green-600">
                                              {t.ui.doneAt} {format(getCompletionTimestamp(entry.item, group.dayKey)!, 'HH:mm')}
                                            </span>
                                          )}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {ledgerDay.map(([key, group]) => <div key={key} className="flex items-center justify-between gap-3 rounded-sm border border-border border-l-4 border-l-emerald-700 bg-white p-4 shadow-sm">
                <div className="min-w-0"><span className="block break-words font-bold">{group.name}</span>
                  <span className="text-xs text-emerald-800">{language === 'it' ? 'Registrazioni' : 'Lançamentos'} · {group.count}</span></div>
                <strong className="shrink-0 text-emerald-800">{formatAmount(group.amount, group.unit, language)}</strong>
              </div>)}
              {filteredItems.length === 0 && ledgerDay.length === 0 ? (
                <div className="py-20 md:py-24 text-center border-2 border-dashed border-border rounded-sm">
                  <Clock className="mx-auto mb-4 text-neutral-200" size={40} />
                  <p className="text-neutral-400 font-bold uppercase text-[10px] tracking-widest">{t.ui.emptyList}</p>
                </div>
              ) : (
                <AnimatePresence mode="popLayout" initial={false}>
                  {filteredItems.map((item) => {
                    const isDone = item.completedDates?.includes(selectedDateKey);
                    const completedAt = getCompletionTimestamp(item, selectedDateKey);
                    const isFocused = focusedItemId === item.id;
                    const photos = photosOf(item);
                    return (
                      <motion.div
                        id={`agenda-item-${item.id}`}
                        key={item.id}
                        layout
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        className={`flex flex-col md:grid md:grid-cols-[80px_1fr_120px] items-start md:items-center p-4 md:p-5 border border-border rounded-sm transition-all gap-3 md:gap-4 ${isDone ? 'opacity-40 grayscale' : 'bg-white hover:bg-neutral-50 shadow-sm md:shadow-none'} ${isFocused ? 'ring-2 ring-highlight ring-offset-2 ring-offset-white' : ''}`}
                        style={!isDone ? { borderLeft: `4px solid ${CATEGORY_STYLES[item.category] || '#343A40'}` } : {}}
                      >
                        <div className="flex items-center justify-between w-full md:w-auto">
                          <span className="text-sm font-black text-highlight tabular-nums">
                            {format(item.timestamp, 'HH:mm')}
                          </span>
                          <div className="md:hidden text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
                            {item.category || t.ui.uncategorized}
                          </div>
                        </div>
                        
                        <div className="flex items-start gap-3 w-full min-w-0">
                          <button 
                            onClick={() => toggleDone(item.id)}
                            className={`flex-shrink-0 w-6 h-6 border-2 border-ink rounded-sm flex items-center justify-center transition-colors ${isDone ? 'bg-ink' : 'bg-transparent'}`}
                          >
                            {isDone && <CheckCircle2 size={16} className="text-white" />}
                          </button>
                          
                          <div className="min-w-0 flex-1">
                            <p className={`text-base font-medium break-words ${isDone ? 'line-through' : 'text-ink'}`}>{item.text}</p>
                            {photos.length > 0 && (
                              <div className={`mt-3 grid gap-1.5 ${photos.length === 1 ? 'grid-cols-1 max-w-xs' : photos.length === 2 || photos.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                                {photos.map((src, index) => (
                                  <button type="button" key={index} onClick={() => setViewingImage(src)}
                                    className="overflow-hidden rounded-xl bg-slate-100 cursor-zoom-in">
                                    <img src={src} loading="lazy" referrerPolicy="no-referrer" alt={`Foto ${index + 1} / ${photos.length}`}
                                      className={`w-full ${photos.length === 1 ? 'max-h-52 object-contain' : 'aspect-square object-cover'}`} />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right w-full md:w-auto space-y-1 mt-2 md:mt-0 flex md:flex-col items-center md:items-end justify-between md:justify-end">
                          <div className="hidden md:block text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
                            {item.category || t.ui.uncategorized}
                          </div>
                          {item.recurrence !== 'none' && (
                            <div className="text-[9px] font-bold text-highlight uppercase tracking-[0.2em] flex items-center justify-end gap-1">
                              <Repeat size={10} />
                              {getRecurrenceLabel(item.recurrence)}
                            </div>
                          )}
                          {isDone && completedAt && (
                            <div className="text-[9px] font-bold text-green-600 uppercase tracking-[0.2em] flex items-center justify-end gap-1">
                              <CheckCircle2 size={10} />
                              {t.ui.doneAt} {format(completedAt, 'HH:mm')}
                            </div>
                          )}
                          <button type="button" aria-label={t.titles.options} aria-haspopup="dialog"
                            onClick={() => { actionItem.current = item; actions.current?.showModal(); }}
                            className="ml-auto flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
                            <MoreHorizontal size={21} />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          )}
          {activeTab === 'list' && (
            <div className="pt-4">
              <button type="button" onClick={handleDownloadReport} disabled={isGeneratingReport || !reportTexts.length}
                className="w-full p-4 border-2 border-ink bg-white text-ink text-[11px] font-black uppercase tracking-widest hover:bg-ink hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors rounded-sm flex items-center justify-center gap-2">
                <Download size={18} />{isGeneratingReport ? t.pdf.generating : t.pdf.download}
              </button>
              {!reportTexts.length && <p className="text-sm text-neutral-400 mt-2">{t.pdf.empty}</p>}
            </div>
          )}
        </section>

        {/* Side Panel / Mobile Calendar Tab */}
        <aside className={`bg-white p-3 lg:bg-[#F1F3F5] lg:p-10 flex-col ${activeTab === 'calendar' ? 'flex' : 'hidden'} ${activeTab === 'notes' ? '' : 'lg:flex'}`}>
          <div className="bg-white lg:border lg:border-border lg:p-5 lg:rounded-sm lg:shadow-sm lg:space-y-4 max-lg:flex max-lg:flex-col max-lg:flex-1 max-lg:gap-3">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold capitalize text-ink lg:text-xs lg:uppercase lg:tracking-widest">
                {format(currentMonth, 'MMMM yyyy', { locale: dateLocale })}
              </h2>
              <div className="flex gap-2">
                <button aria-label={language === 'it' ? 'Mese precedente' : 'Mês anterior'} onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="p-2 max-lg:p-3.5 hover:bg-neutral-100 rounded-sm border border-transparent hover:border-border transition-all"><ChevronLeft size={16} /></button>
                <button aria-label={language === 'it' ? 'Mese successivo' : 'Próximo mês'} onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-2 max-lg:p-3.5 hover:bg-neutral-100 rounded-sm border border-transparent hover:border-border transition-all"><ChevronRight size={16} /></button>
              </div>
            </div>
            
            <div className="grid grid-cols-7 gap-1 max-lg:flex-1 max-lg:grid-rows-[2rem] max-lg:auto-rows-[minmax(44px,1fr)]">
              {t.weekdays.map((day, index) => (
                <div key={`${day}-${index}`} className="h-8 flex items-center justify-center text-sm lg:text-xs font-semibold text-neutral-500">
                  {day}
                </div>
              ))}
              {monthDays.map((date) => {
                const isSelected = isSameDay(date, selectedDate);
                const hasItems = hasItemsOnDay(date);
                const hasCompleted = hasCompletedItemsOnDay(date);
                const isCurrentDay = isToday(date);
                const isCurrentMonth = isSameDay(startOfMonth(date), startOfMonth(currentMonth));
                
                return (
                  <button
                    key={date.toString()}
                    aria-label={format(date, 'eeee, d MMMM yyyy', { locale: dateLocale })}
                    aria-current={isCurrentDay ? 'date' : undefined}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedDate(date);
                      if (window.innerWidth < 1024) setActiveTab('list');
                    }}
                    className={`lg:aspect-square relative flex items-center justify-center text-lg lg:text-[11px] font-semibold rounded-lg lg:rounded-sm transition-all border ${
                      isSelected 
                        ? 'bg-ink text-white border-ink' 
                        : hasItems 
                          ? 'border-highlight text-highlight' 
                          : 'border-transparent text-ink hover:border-neutral-200'
                    } ${!isCurrentMonth ? 'opacity-20' : ''}`}
                  >
                    <span className={isCurrentDay ? 'underline underline-offset-4 decoration-2' : ''}>{format(date, 'd')}</span>
                    {ledgerDates.has(format(date, 'yyyy-MM-dd')) && <span aria-label={language === 'it' ? 'Valori registrati' : 'Valores registrados'}
                      className="absolute right-1 top-1 size-1.5 rounded-full bg-emerald-500"/>}
                    {hasCompleted && (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1 z-10">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-green-300' : 'bg-green-600'}`}
                          title={t.titles.completedOnDay}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            
            <button 
              onClick={() => {
                setSelectedDate(startOfToday());
                setCurrentMonth(startOfToday());
                if (window.innerWidth < 1024) setActiveTab('list');
              }}
              className="w-full mt-4 p-3 border-2 border-ink bg-white text-ink text-[11px] font-black uppercase tracking-widest hover:bg-ink hover:text-white transition-all rounded-sm"
            >
              {t.ui.today}
            </button>
          </div>

        </aside>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className={`${activeTab === 'calendar' ? 'shrink-0' : 'fixed bottom-0 left-0 right-0'} bg-white border-t-2 border-ink p-3 grid grid-cols-4 lg:hidden z-40`}>
        <button 
          onClick={() => setActiveTab('list')}
          className={`flex flex-col items-center justify-center py-2 gap-1 transition-all ${activeTab === 'list' ? 'text-highlight' : 'text-neutral-400'}`}
        >
          <Clock size={20} className={activeTab === 'list' ? 'fill-highlight/10' : ''} />
          <span className="text-[10px] font-black uppercase tracking-widest">{t.ui.agenda}</span>
        </button>
        <button 
          onClick={() => setActiveTab('visual')}
          className={`flex flex-col items-center justify-center py-2 gap-1 transition-all ${activeTab === 'visual' ? 'text-highlight' : 'text-neutral-400'}`}
        >
          <Search size={20} className={activeTab === 'visual' ? 'fill-highlight/10' : ''} />
          <span className="text-[10px] font-black uppercase tracking-widest">{t.ui.visual}</span>
        </button>
        <button 
          onClick={() => setActiveTab('calendar')}
          className={`flex flex-col items-center justify-center py-2 gap-1 transition-all ${activeTab === 'calendar' ? 'text-highlight' : 'text-neutral-400'}`}
        >
          <CalendarDays size={20} className={activeTab === 'calendar' ? 'fill-highlight/10' : ''} />
          <span className="text-[10px] font-black uppercase tracking-widest">{t.ui.calendar}</span>
        </button>
        <button 
          onClick={() => setActiveTab('notes')}
          className={`flex flex-col items-center justify-center py-2 gap-1 transition-all ${activeTab === 'notes' ? 'text-highlight' : 'text-neutral-400'}`}
        >
          <FileText size={20} className={activeTab === 'notes' ? 'fill-highlight/10' : ''} />
          <span className="text-[10px] font-black uppercase tracking-widest">{t.ui.notes}</span>
        </button>
      </nav>

      <dialog ref={actions} aria-label={t.titles.options} className="m-auto w-[calc(100%-2rem)] max-w-xs rounded-2xl bg-white p-2 shadow-xl backdrop:bg-black/35">
        <button type="button" className="flex w-full items-center gap-3 rounded-xl p-4 font-semibold text-teal-800 hover:bg-teal-50"
          onClick={() => {
            const item = actionItem.current;
            actions.current?.close();
            if (!item) return;
            setEditingItem(item);
            setEditText(item.text);
            setEditCategory(item.category);
            setEditRecurrence(item.recurrence);
            setEditTime(format(item.timestamp, 'HH:mm'));
          }}>
          <Pencil size={18} />{t.ui.edit}
        </button>
        <button type="button" className="flex w-full items-center gap-3 rounded-xl p-4 font-semibold text-red-600 hover:bg-red-50"
          onClick={() => { actions.current?.close(); setDeletingItem(actionItem.current); }}>
          <Trash2 size={18} />{t.ui.delete}
        </button>
        <button type="button" className="w-full border-t border-slate-100 py-3 text-sm font-medium text-slate-600" onClick={() => actions.current?.close()}>{t.editModal.cancel}</button>
      </dialog>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingItem(null)}
              className="absolute inset-0 bg-ink/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              role="dialog" aria-modal="true" aria-label={t.editModal.title}
              className="relative max-h-full overflow-y-auto overscroll-contain bg-white rounded-2xl p-5 w-full max-w-md shadow-xl"
            >
              <h3 className="text-xl font-semibold mb-4">{t.editModal.title}</h3>
              
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-600">{t.editModal.text}</label>
                  <input 
                    type="text" 
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-3 focus:outline-teal-700"
                  />
                </div>

                <PhotoPicker language={language} images={photosOf(editingItem)} busy={processingPhoto}
                  onPick={files => handleImageChange(files, editingItem)}
                  onRemove={index => setEditingItem({ ...editingItem, ...photoFields(photosOf(editingItem).filter((_, i) => i !== index)) })} />

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-600">{t.editModal.time}</label>
                    <input 
                      type="time" 
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="min-w-0 w-full min-h-11 rounded-xl border border-slate-300 bg-white p-2 focus:outline-teal-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-600">{t.editModal.category}</label>
                    <select 
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="min-w-0 w-full min-h-11 rounded-xl border border-slate-300 bg-white p-2 focus:outline-teal-700"
                    >
                      <option value="">{t.ui.uncategorized}</option>
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-600">{t.editModal.repeat}</label>
                  <select 
                    value={editRecurrence}
                    onChange={(e) => setEditRecurrence(e.target.value as RecurrenceType)}
                    className="min-w-0 w-full min-h-11 rounded-xl border border-slate-300 bg-white p-2 focus:outline-teal-700"
                  >
                    {RECURRENCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t.recurrence[o.labelKey]}</option>)}
                  </select>
                </div>
              </div>

              <div className="flex gap-3 mt-5">
                <button 
                  onClick={() => setEditingItem(null)}
                  className="flex-1 p-3 rounded-xl bg-slate-100 font-semibold text-sm hover:bg-slate-200 transition-colors"
                >
                  {t.editModal.cancel}
                </button>
                <button 
                  disabled={processingPhoto || !editText.trim()} onClick={handleUpdateItem}
                  className="flex-1 p-3 rounded-xl bg-teal-700 text-white font-semibold text-sm disabled:opacity-50 hover:opacity-90 transition-opacity"
                >
                  {t.editModal.save}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Undo Completion Confirmation Modal */}
      <AnimatePresence>
        {undoingCompletion && (
          <div className="fixed inset-0 z-[55] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setUndoingCompletion(null)}
              className="absolute inset-0 bg-ink/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 24 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="undo-completion-title"
              className="relative bg-white border-4 border-ink p-6 md:p-8 w-full max-w-sm shadow-[10px_10px_0px_#000] rounded-sm"
            >
              <div className="w-12 h-12 border-2 border-ink bg-yellow-100 flex items-center justify-center rounded-sm shadow-[4px_4px_0px_#000] mb-5">
                <AlertTriangle size={24} className="text-yellow-700" />
              </div>

              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400 mb-2">
                {t.undoModal.eyebrow}
              </p>
              <h3 id="undo-completion-title" className="text-xl font-black uppercase tracking-tighter mb-3 text-ink">
                {t.undoModal.title}
              </h3>
              <p className="text-sm font-medium leading-relaxed text-neutral-600 mb-4">
                {t.undoModal.beforeDate} {undoingCompletion.dateLabel}
                {undoingCompletion.completedAtLabel ? ` ${t.ui.timeConnector} ${undoingCompletion.completedAtLabel}` : ''}.
                {t.undoModal.afterDate}
              </p>
              <div className="p-3 border border-border bg-neutral-50 rounded-sm mb-7">
                <p className="text-sm font-bold text-ink break-words">
                  {undoingCompletion.item.text}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setUndoingCompletion(null)}
                  className="flex-1 p-3 border-2 border-ink font-bold uppercase text-sm hover:bg-neutral-50 transition-colors rounded-sm"
                >
                  {t.undoModal.keep}
                </button>
                <button
                  onClick={confirmUndoCompletion}
                  className="flex-1 p-3 bg-red-600 text-white border-2 border-ink font-bold uppercase text-sm hover:bg-red-700 transition-colors shadow-[4px_4px_0px_#000] rounded-sm"
                >
                  {t.undoModal.undo}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletingItem(null)}
              className="absolute inset-0 bg-ink/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white border-4 border-ink p-6 md:p-8 w-full max-w-sm shadow-[10px_10px_0px_#000]"
            >
              <h3 className="text-xl font-black uppercase tracking-tighter mb-4 text-red-600">{t.deleteModal.title}</h3>
              <p className="text-sm font-medium mb-8 text-neutral-600">
                {deletingItem.recurrence === 'none'
                  ? t.deleteModal.single
                  : t.deleteModal.recurring}
              </p>

              {deletingItem.recurrence === 'none' ? (
                <div className="flex gap-3">
                  <button
                    onClick={() => setDeletingItem(null)}
                    className="flex-1 p-3 border-2 border-ink font-bold uppercase text-sm hover:bg-neutral-50 transition-colors"
                  >
                    {t.deleteModal.cancel}
                  </button>
                  <button
                    onClick={() => deleteItem(deletingItem.id, true)}
                    className="flex-1 p-3 bg-red-600 text-white border-2 border-ink font-bold uppercase text-sm hover:bg-red-700 transition-colors shadow-[4px_4px_0px_#000]"
                  >
                    {t.deleteModal.delete}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <button 
                    onClick={() => deleteItem(deletingItem.id, false)}
                    className="w-full p-4 border-2 border-ink font-bold uppercase text-[11px] tracking-widest hover:bg-neutral-50 transition-all flex items-center justify-between group"
                  >
                    <span>{t.deleteModal.onlyThisDate}</span>
                    <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                  <button 
                    onClick={() => deleteItem(deletingItem.id, true)}
                    className="w-full p-4 bg-red-600 text-white border-2 border-ink font-bold uppercase text-[11px] tracking-widest hover:bg-red-700 transition-all flex items-center justify-between group shadow-[4px_4px_0px_#000]"
                  >
                    <span>{t.deleteModal.allOccurrences}</span>
                    <Trash2 size={16} className="group-hover:scale-110 transition-transform" />
                  </button>
                  <button 
                    onClick={() => setDeletingItem(null)}
                    className="w-full p-4 text-neutral-400 font-bold uppercase text-[10px] tracking-widest hover:text-ink transition-colors"
                  >
                    {t.deleteModal.cancel}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Image Viewer Modal */}
      <AnimatePresence>
        {viewingImage && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewingImage(null)}
              className="absolute inset-0 bg-ink/90 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative max-w-4xl max-h-[85vh] w-full flex flex-col items-center"
            >
              <button 
                onClick={() => setViewingImage(null)}
                className="absolute -top-12 right-0 text-white hover:text-highlight transition-colors flex items-center gap-2 font-bold uppercase text-[10px] tracking-widest"
              >
                <X size={20} /> {t.ui.close}
              </button>
              <img 
                src={viewingImage} 
                className="max-w-full max-h-full object-contain border-4 border-white shadow-[20px_20px_0px_#000] rounded-sm" 
                referrerPolicy="no-referrer"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
