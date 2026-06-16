const fs = require('fs');
const path = require('path');

const STORAGE_KEY = 'aiFocusCompanion';

const DEFAULT_STATE = {
  top3Tasks: [],
  vitality: 0,
  focusCount: 0,
  focusMinutes: 0,
  streakDays: 1,
  firstVisitDate: '',
  lastVisitDate: '',
  yesterdayCompletedCount: 0,
  timerDuration: 25,
  healthReminderMinutes: 30,
  healthReminderVersion: 1,
  waterReminder: 30,
  standReminder: 30,
  stretchReminder: 30,
  timerRemaining: 25 * 60,
  currentTask: null,
  isRunning: false,
  focusSessionActive: false,
  awaitingTaskCompletion: false,
  returnToIdleAfterBubble: false,
  allDoneBonusAwarded: false,
  currentPage: 'tasks',
  quickNotes: [],
  quickNoteSummary: null,
  quickNoteCategoryResults: {},
  petState: 'idle',
  bubbleText: '欢迎回来！今天我们一起完成 3 件重要的事吧。',
  showBubble: false,
  showRecoveryActions: false,
  bubbleActionMode: '',
  bubbleId: 0,
  bubbleDuration: 3000,
  alwaysOnTop: true,
  aiProvider: 'mock',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiModel: 'gpt-4.1-mini',
  aiApiKey: ''
};

const DEFAULT_BOUNDS = {
  width: 260,
  height: 340
};

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function mergeState(value) {
  const today = dateKey();
  const incoming = value && typeof value === 'object' ? value : {};
  const merged = { ...clone(DEFAULT_STATE), ...incoming };

  if (!merged.firstVisitDate) merged.firstVisitDate = today;
  if (!merged.lastVisitDate) {
    merged.lastVisitDate = today;
  } else if (merged.lastVisitDate !== today) {
    merged.vitality = 0;
    merged.focusCount = 0;
    merged.lastVisitDate = today;
  }

  merged.top3Tasks = Array.isArray(merged.top3Tasks) ? merged.top3Tasks : [];
  merged.quickNotes = Array.isArray(merged.quickNotes)
    ? merged.quickNotes.map(normalizeQuickNote).filter((note) => note.content || note.image)
    : [];
  merged.quickNoteSummary = merged.quickNoteSummary && typeof merged.quickNoteSummary === 'object'
    ? merged.quickNoteSummary
    : null;
  merged.quickNoteCategoryResults = merged.quickNoteCategoryResults && typeof merged.quickNoteCategoryResults === 'object'
    ? merged.quickNoteCategoryResults
    : {};
  merged.vitality = Number.isFinite(Number(merged.vitality)) ? Number(merged.vitality) : 0;
  merged.focusCount = Number.isFinite(Number(merged.focusCount)) ? Number(merged.focusCount) : 0;
  merged.focusMinutes = Number.isFinite(Number(merged.focusMinutes)) ? Number(merged.focusMinutes) : 0;
  merged.streakDays = Number.isFinite(Number(merged.streakDays)) ? Number(merged.streakDays) : 1;
  merged.yesterdayCompletedCount = Number.isFinite(Number(merged.yesterdayCompletedCount)) ? Number(merged.yesterdayCompletedCount) : 0;
  merged.timerDuration = normalizeDuration(merged.timerDuration, DEFAULT_STATE.timerDuration);
  merged.healthReminderMinutes = normalizeReminder(
    incoming.healthReminderVersion === 1 ? incoming.healthReminderMinutes : DEFAULT_STATE.healthReminderMinutes,
    DEFAULT_STATE.healthReminderMinutes
  );
  merged.healthReminderVersion = 1;
  merged.waterReminder = merged.healthReminderMinutes;
  merged.standReminder = merged.healthReminderMinutes;
  merged.stretchReminder = merged.healthReminderMinutes;
  merged.timerRemaining = readNumber(merged.timerRemaining, merged.timerDuration * 60);
  merged.currentTask = merged.currentTask === null || merged.currentTask === undefined ? null : Number(merged.currentTask);
  merged.isRunning = Boolean(merged.isRunning);
  merged.focusSessionActive = Boolean(merged.focusSessionActive);
  merged.awaitingTaskCompletion = Boolean(merged.awaitingTaskCompletion);
  merged.returnToIdleAfterBubble = Boolean(merged.returnToIdleAfterBubble);
  if (merged.petState === 'success' && !merged.awaitingTaskCompletion && !merged.returnToIdleAfterBubble) {
    merged.petState = 'idle';
  }
  if (merged.petState === 'work' && !merged.isRunning) {
    merged.petState = 'idle';
  }
  merged.allDoneBonusAwarded = Boolean(merged.allDoneBonusAwarded);
  merged.showBubble = merged.showBubble !== false;
  merged.showRecoveryActions = Boolean(merged.showRecoveryActions);
  merged.bubbleActionMode = typeof merged.bubbleActionMode === 'string' ? merged.bubbleActionMode : '';
  merged.alwaysOnTop = merged.alwaysOnTop !== false;
  merged.aiProvider = typeof merged.aiProvider === 'string' ? merged.aiProvider : DEFAULT_STATE.aiProvider;
  merged.aiBaseUrl = typeof merged.aiBaseUrl === 'string' && merged.aiBaseUrl.trim() ? merged.aiBaseUrl.trim() : DEFAULT_STATE.aiBaseUrl;
  merged.aiModel = typeof merged.aiModel === 'string' && merged.aiModel.trim() ? merged.aiModel.trim() : DEFAULT_STATE.aiModel;
  merged.aiApiKey = typeof merged.aiApiKey === 'string' ? merged.aiApiKey : '';

  return merged;
}

function readNumber(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function normalizeDuration(value, fallback = DEFAULT_STATE.timerDuration) {
  const next = Math.round(readNumber(value, fallback));
  return Math.min(180, Math.max(1, next));
}

function normalizeReminder(value, fallback = DEFAULT_STATE.healthReminderMinutes) {
  const next = Math.round(readNumber(value, fallback));
  return Math.min(180, Math.max(0, next));
}

function normalizeQuickNote(note) {
  const value = note && typeof note === 'object' ? note : {};
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `note-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    content: typeof value.content === 'string' ? value.content.trim() : '',
    image: typeof value.image === 'string' ? value.image.trim() : '',
    createdAt: typeof value.createdAt === 'string' && value.createdAt ? value.createdAt : new Date().toISOString(),
    taskName: '',
    category: normalizeQuickNoteCategory(value.category)
  };
}

function normalizeQuickNoteCategory(category) {
  const value = String(category || '').trim();
  return ['好句子', '灵感', '待办'].includes(value) ? value : '灵感';
}

function createStore(userDataPath) {
  const filePath = path.join(userDataPath, 'desktop-pet-state.json');
  let state = clone(DEFAULT_STATE);
  let petBounds = null;

  function load() {
    try {
      if (!fs.existsSync(filePath)) {
        state = mergeState({});
        save();
        return state;
      }

      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      state = mergeState(parsed[STORAGE_KEY] || parsed.state || parsed);
      petBounds = parsed.petBounds || null;
      return state;
    } catch (error) {
      state = mergeState({});
      petBounds = null;
      save();
      return state;
    }
  }

  function save() {
    ensureDir(filePath);
    fs.writeFileSync(filePath, JSON.stringify({ [STORAGE_KEY]: state, petBounds }, null, 2), 'utf8');
  }

  function getState() {
    const currentDayState = mergeState(state);
    if (currentDayState.lastVisitDate !== state.lastVisitDate) {
      state = currentDayState;
      save();
    }
    return clone(state);
  }

  function setState(nextState) {
    state = mergeState(nextState);
    save();
    return getState();
  }

  function patchState(patch) {
    state = mergeState({ ...state, ...(patch || {}) });
    save();
    return getState();
  }

  function getPetBounds() {
    return petBounds ? { ...petBounds } : null;
  }

  function setPetBounds(bounds) {
    if (!bounds) return getPetBounds();
    petBounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width || DEFAULT_BOUNDS.width),
      height: Math.round(bounds.height || DEFAULT_BOUNDS.height)
    };
    save();
    return getPetBounds();
  }

  load();

  return {
    getState,
    setState,
    patchState,
    getPetBounds,
    setPetBounds,
    filePath
  };
}

module.exports = {
  STORAGE_KEY,
  DEFAULT_STATE,
  DEFAULT_BOUNDS,
  createStore,
  dateKey
};
