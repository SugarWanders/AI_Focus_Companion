const path = require('path');
const fs = require('fs');
const officeParser = require('officeparser');
const {
  app,
  BrowserWindow,
  dialog,
  Menu,
  Tray,
  ipcMain,
  nativeImage,
  screen,
  clipboard
} = require('electron');
const { createStore, DEFAULT_BOUNDS } = require('./store');
const {
  buildMockBriefing,
  buildBriefingMessages,
  parseAiBriefing
} = require('./briefing');
const { buildCompletedTaskPatch } = require('./task-completion');

let store;
let petWindow;
let panelWindow;
let noteWindow;
let tray;
let isQuitting = false;
let idleResetTimeout = null;
let dailyResetTimeout = null;

const PET_SIZE = {
  width: DEFAULT_BOUNDS.width,
  height: DEFAULT_BOUNDS.height
};

function assetPath(...parts) {
  return path.join(__dirname, '..', 'assets', ...parts);
}

function pagePath(name) {
  return path.join(__dirname, name);
}

function getDefaultPetBounds() {
  const display = screen.getPrimaryDisplay();
  const workArea = display.workArea;
  return {
    width: PET_SIZE.width,
    height: PET_SIZE.height,
    x: Math.round(workArea.x + workArea.width - PET_SIZE.width - 24),
    y: Math.round(workArea.y + workArea.height - PET_SIZE.height - 24)
  };
}

function createPetWindow() {
  const savedBounds = store.getPetBounds();
  const bounds = savedBounds || getDefaultPetBounds();
  const state = store.getState();

  petWindow = new BrowserWindow({
    width: bounds.width || PET_SIZE.width,
    height: bounds.height || PET_SIZE.height,
    x: bounds.x,
    y: bounds.y,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    alwaysOnTop: state.alwaysOnTop !== false,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: pagePath('preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  petWindow.setAlwaysOnTop(state.alwaysOnTop !== false, 'screen-saver');
  petWindow.loadFile(pagePath('pet.html'));

  petWindow.on('moved', savePetBounds);
  petWindow.on('closed', () => {
    petWindow = null;
  });

  petWindow.webContents.on('context-menu', () => {
    buildPetMenu().popup({ window: petWindow });
  });
}

function createPanelWindow() {
  panelWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 820,
    minHeight: 620,
    show: false,
    title: 'AI Focus Companion',
    backgroundColor: '#fff8f0',
    webPreferences: {
      preload: pagePath('preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  panelWindow.loadFile(pagePath('panel.html'));

  panelWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      panelWindow.hide();
    }
  });

  panelWindow.on('closed', () => {
    panelWindow = null;
  });
}

function createNoteWindow() {
  if (noteWindow && !noteWindow.isDestroyed()) {
    noteWindow.show();
    noteWindow.focus();
    return noteWindow;
  }

  noteWindow = new BrowserWindow({
    width: 480,
    height: 460,
    minWidth: 400,
    minHeight: 400,
    show: false,
    title: '随手记',
    backgroundColor: '#fff8f0',
    alwaysOnTop: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: pagePath('preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  noteWindow.setMenu(null);
  noteWindow.loadFile(pagePath('note.html'));

  noteWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      noteWindow.hide();
    }
  });

  noteWindow.on('closed', () => {
    noteWindow = null;
  });

  noteWindow.once('ready-to-show', () => {
    noteWindow.show();
    noteWindow.focus();
  });

  return noteWindow;
}

function createTray() {
  const icon = nativeImage.createFromPath(assetPath('pet', 'idle.png')).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('AI Focus Companion');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', showPanel);
}

function buildTrayMenu() {
  const state = store.getState();
  return Menu.buildFromTemplate([
    { label: '打开控制面板', click: showPanel },
    { label: '显示桌宠', click: showPet },
    { label: '随手记', click: showNoteWindow },
    {
      label: '始终置顶',
      type: 'checkbox',
      checked: state.alwaysOnTop !== false,
      click: (item) => setAlwaysOnTop(item.checked)
    },
    { type: 'separator' },
    { label: '退出', click: quitApp }
  ]);
}

function buildPetMenu() {
  const state = store.getState();
  return Menu.buildFromTemplate([
    { label: '打开控制面板', click: showPanel },
    { label: '随手记', click: showNoteWindow },
    { type: 'separator' },
    { label: '我摸鱼了', click: () => handlePetCommand('distracted') },
    { label: '休息一下', click: () => handlePetCommand('break') },
    {
      label: '恢复常规状态',
      enabled: state.petState !== 'idle' && !state.isRunning,
      click: () => handlePetCommand('reset-pet')
    },
    {
      label: '始终置顶',
      type: 'checkbox',
      checked: state.alwaysOnTop !== false,
      click: (item) => setAlwaysOnTop(item.checked)
    },
    { type: 'separator' },
    { label: '退出', click: quitApp }
  ]);
}

function refreshTrayMenu() {
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function savePetBounds() {
  if (!petWindow) return;
  store.setPetBounds(petWindow.getBounds());
}

function showPet() {
  if (!petWindow) createPetWindow();
  petWindow.show();
  petWindow.focus();
}

function showPanel() {
  if (!panelWindow) createPanelWindow();
  panelWindow.show();
  panelWindow.focus();
}

function showNoteWindow() {
  createNoteWindow();
  return store.getState();
}

function hidePanel() {
  if (panelWindow) panelWindow.hide();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

function setAlwaysOnTop(value) {
  const state = store.patchState({ alwaysOnTop: Boolean(value) });
  if (petWindow) petWindow.setAlwaysOnTop(state.alwaysOnTop, 'screen-saver');
  broadcastState();
  refreshTrayMenu();
}

function patchAndBroadcast(patch) {
  const state = store.patchState(patch);
  if (patch.alwaysOnTop !== undefined && petWindow) {
    petWindow.setAlwaysOnTop(state.alwaysOnTop, 'screen-saver');
    refreshTrayMenu();
  }
  scheduleIdleReset(state);
  broadcastState();
  return state;
}

function scheduleDailyReset() {
  clearTimeout(dailyResetTimeout);
  const now = new Date();
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());

  dailyResetTimeout = setTimeout(() => {
    patchAndBroadcast({});
    scheduleDailyReset();
  }, delay);
}

function scheduleIdleReset(state) {
  clearTimeout(idleResetTimeout);
  idleResetTimeout = null;
  if (!state.returnToIdleAfterBubble || state.petState !== 'success') return;

  const bubbleId = state.bubbleId;
  const duration = Number.isFinite(Number(state.bubbleDuration))
    ? Math.max(0, Number(state.bubbleDuration))
    : 3000;

  idleResetTimeout = setTimeout(() => {
    const latest = store.getState();
    if (!latest.returnToIdleAfterBubble || latest.bubbleId !== bubbleId || latest.petState !== 'success') return;
    patchAndBroadcast({
      petState: 'idle',
      bubbleText: '',
      showBubble: false,
      showRecoveryActions: false,
      awaitingTaskCompletion: false,
      returnToIdleAfterBubble: false
    });
  }, duration);
}

function broadcastState() {
  const state = store.getState();
  [petWindow, panelWindow].forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send('app:state-changed', state);
    }
  });
}

function showBubblePatch(petState, bubbleText, options = {}) {
  return {
    petState,
    bubbleText,
    showBubble: true,
    showRecoveryActions: Boolean(options.recovery),
    bubbleActionMode: options.actionMode || (options.recovery ? 'recovery' : ''),
    bubbleId: Date.now(),
    bubbleDuration: options.duration === undefined ? 3000 : options.duration
  };
}

function completeCurrentTaskFromPet() {
  const state = store.getState();
  const patch = buildCompletedTaskPatch(state);
  return patch ? patchAndBroadcast(patch) : state;
}

function handlePetCommand(command, payload = {}) {
  if (command === 'open-panel') {
    showPanel();
    return store.getState();
  }

  if (command === 'show-pet') {
    showPet();
    return store.getState();
  }

  if (command === 'quick-note') {
    return showNoteWindow();
  }

  if (command === 'distracted') {
    return patchAndBroadcast({
      ...showBubblePatch(
        'sad',
        '计时已暂停。要休息一下，还是继续专注？',
        { recovery: true, duration: 0 }
      ),
      isRunning: false
    });
  }

  if (command === 'break') {
    return patchAndBroadcast({
      ...showBubblePatch('sleep', '好的，休息一下吧。我会在这里等你回来。'),
      isRunning: false,
      focusSessionActive: false,
      awaitingTaskCompletion: false,
      returnToIdleAfterBubble: false,
      bubbleActionMode: ''
    });
  }

  if (command === 'reset-pet') {
    return patchAndBroadcast({
      petState: 'idle',
      bubbleText: '',
      showBubble: false,
      showRecoveryActions: false,
      bubbleActionMode: '',
      awaitingTaskCompletion: false,
      returnToIdleAfterBubble: false,
      bubbleId: Date.now()
    });
  }

  if (command === 'complete-current-task') {
    return completeCurrentTaskFromPet();
  }

  if (command === 'continue-next-task') {
    const state = store.getState();
    const task = state.currentTask === null ? null : state.top3Tasks[state.currentTask];
    if (state.bubbleActionMode !== 'task-complete' || !task || task.completed) return state;

    const next = patchAndBroadcast({
      currentPage: 'focus',
      timerRemaining: Number(state.timerDuration || 25) * 60,
      petState: 'idle',
      bubbleText: '',
      showBubble: false,
      showRecoveryActions: false,
      bubbleActionMode: '',
      bubbleId: Date.now(),
      bubbleDuration: 3000
    });
    showPanel();
    return next;
  }

  if (command === 'return-to-focus') {
    const state = store.getState();
    const fallbackTask = state.top3Tasks.findIndex((task) => !task.completed);
    const currentTask = state.currentTask !== null && state.top3Tasks[state.currentTask] && !state.top3Tasks[state.currentTask].completed
      ? state.currentTask
      : fallbackTask;

    if (currentTask < 0) {
      showPanel();
      return patchAndBroadcast(showBubblePatch('idle', '当前没有可继续的任务，可以先规划一下。'));
    }

    const safeRemaining = Number(state.timerRemaining) > 0
      ? Number(state.timerRemaining)
      : Number(state.timerDuration || 25) * 60;

    return patchAndBroadcast({
      ...showBubblePatch('work', '继续专注，我们从刚才的位置接上。'),
      currentTask,
      currentPage: 'focus',
      timerRemaining: safeRemaining,
      isRunning: true,
      focusSessionActive: true,
      awaitingTaskCompletion: false,
      returnToIdleAfterBubble: false,
      showRecoveryActions: false,
      bubbleActionMode: ''
    });
  }

  if (command === 'panel-message') {
    return patchAndBroadcast(payload || {});
  }

  return store.getState();
}

function registerIpc() {
  ipcMain.handle('app:get-state', () => store.getState());
  ipcMain.handle('app:set-state', (_event, state) => {
    const next = store.setState(state);
    if (petWindow) petWindow.setAlwaysOnTop(next.alwaysOnTop, 'screen-saver');
    refreshTrayMenu();
    scheduleIdleReset(next);
    broadcastState();
    return next;
  });
  ipcMain.handle('app:patch-state', (_event, patch) => patchAndBroadcast(patch));
  ipcMain.handle('app:update-pet', (_event, payload = {}) => {
    const patch = {
      petState: payload.petState,
      bubbleText: payload.bubbleText,
      showBubble: payload.showBubble !== false,
      showRecoveryActions: Boolean(payload.showRecoveryActions),
      bubbleActionMode: payload.bubbleActionMode,
      bubbleId: payload.bubbleId || Date.now(),
      bubbleDuration: payload.bubbleDuration === undefined ? 3000 : payload.bubbleDuration
    };
    Object.keys(patch).forEach((key) => patch[key] === undefined && delete patch[key]);
    return patchAndBroadcast(patch);
  });
  ipcMain.handle('app:show-panel', () => {
    showPanel();
    return store.getState();
  });
  ipcMain.handle('app:show-note-window', () => showNoteWindow());
  ipcMain.handle('app:hide-panel', () => {
    hidePanel();
    return store.getState();
  });
  ipcMain.handle('app:quit', () => {
    quitApp();
    return true;
  });
  ipcMain.handle('app:pet-command', (_event, message = {}) => handlePetCommand(message.command, message.payload));
  ipcMain.handle('app:generate-briefing', (_event, input) => generateBriefing(input));
  ipcMain.handle('app:test-ai-connection', () => testAiConnection());
  ipcMain.handle('app:read-clipboard', () => clipboard.readText());
  ipcMain.handle('app:read-local-document', () => readLocalDocument());
  ipcMain.handle('app:add-quick-note', (_event, content) => addQuickNote(content));
  ipcMain.handle('app:delete-quick-note', (_event, noteId) => deleteQuickNote(noteId));
  ipcMain.handle('app:clear-quick-notes', () => clearQuickNotes());
  ipcMain.handle('app:organize-quick-notes', () => organizeQuickNotes());
  ipcMain.handle('app:process-quick-note-category', (_event, payload) => processQuickNoteCategory(payload));
  ipcMain.handle('app:move-pet-window', (_event, { x, y }) => {
    if (petWindow && !petWindow.isDestroyed()) {
      petWindow.setPosition(x, y);
    }
  });
  ipcMain.handle('app:get-pet-bounds', () => {
    if (petWindow && !petWindow.isDestroyed()) {
      return petWindow.getBounds();
    }
    return null;
  });
}

async function readLocalDocument() {
  const parentWindow = panelWindow && !panelWindow.isDestroyed() ? panelWindow : undefined;
  const options = {
    title: '选择要生成摘要的文档',
    properties: ['openFile'],
    filters: [
      {
        name: '常见文档',
        extensions: [
          'docx',
          'doc',
          'pdf',
          'pptx',
          'ppt',
          'xlsx',
          'xls',
          'odt',
          'odp',
          'ods',
          'rtf',
          'txt',
          'md',
          'markdown',
          'csv',
          'json',
          'log',
          'html',
          'htm'
        ]
      },
      { name: '所有文件', extensions: ['*'] }
    ]
  };
  const result = parentWindow ? await dialog.showOpenDialog(parentWindow, options) : await dialog.showOpenDialog(options);
  if (result.canceled || !result.filePaths.length) {
    return { ok: false, canceled: true };
  }

  const filePath = result.filePaths[0];
  try {
    const text = await extractDocumentText(filePath);
    if (!text.trim()) {
      return { ok: false, error: '这个文件没有读取到可用文本。' };
    }

    return {
      ok: true,
      fileName: path.basename(filePath),
      text
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message || '读取文件失败。'
    };
  }
}

async function extractDocumentText(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const legacyOfficeExtensions = new Set(['.doc', '.ppt', '.xls']);
  if (legacyOfficeExtensions.has(extension)) {
    throw new Error('暂不支持旧版 .doc / .ppt / .xls 二进制格式，请另存为 .docx / .pptx / .xlsx 后读取。');
  }

  const textExtensions = new Set(['.txt', '.text', '.log', '.json']);
  if (textExtensions.has(extension)) {
    return fs.promises.readFile(filePath, 'utf8');
  }

  const ast = await officeParser.parseOffice(filePath, {
    ocr: false,
    newlineDelimiter: '\n',
    ignoreComments: true,
    ignoreNotes: false,
    ignoreHeadersAndFooters: false
  });

  if (ast && typeof ast.toText === 'function') {
    return ast.toText();
  }
  if (ast && typeof ast.to === 'function') {
    const output = await ast.to('text');
    if (typeof output === 'string') return output;
    if (output && typeof output.value === 'string') return output.value;
  }
  return '';
}

function addQuickNote(payload) {
  const value = payload && typeof payload === 'object' ? payload : { content: payload };
  const text = String(value.content || '').trim();
  const image = String(value.image || '').trim();
  if (!text && !image) return { ok: false, error: '请输入随手记内容或绘制图案。' };
  const category = normalizeQuickNoteCategory(value.category);

  const state = store.getState();
  const note = {
    id: `note-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    content: text,
    image,
    createdAt: new Date().toISOString(),
    taskName: '',
    category
  };

  const quickNotes = [note, ...(Array.isArray(state.quickNotes) ? state.quickNotes : [])];
  const quickNoteCategoryResults = { ...(state.quickNoteCategoryResults || {}) };
  delete quickNoteCategoryResults[category];
  patchAndBroadcast({
    quickNotes,
    quickNoteSummary: null,
    quickNoteCategoryResults
  });
  return { ok: true, note };
}

function normalizeQuickNoteCategory(category) {
  const value = String(category || '').trim();
  return ['好句子', '灵感', '待办'].includes(value) ? value : '灵感';
}

function deleteQuickNote(noteId) {
  const state = store.getState();
  const quickNotes = (Array.isArray(state.quickNotes) ? state.quickNotes : [])
    .filter((note) => note.id !== noteId);
  const quickNoteCategoryResults = { ...(state.quickNoteCategoryResults || {}) };
  const deletedNote = (Array.isArray(state.quickNotes) ? state.quickNotes : []).find((note) => note.id === noteId);
  if (deletedNote) delete quickNoteCategoryResults[normalizeQuickNoteCategory(deletedNote.category)];
  return patchAndBroadcast({
    quickNotes,
    quickNoteSummary: null,
    quickNoteCategoryResults
  });
}

function clearQuickNotes() {
  return patchAndBroadcast({
    quickNotes: [],
    quickNoteSummary: null,
    quickNoteCategoryResults: {}
  });
}

async function organizeQuickNotes() {
  const state = store.getState();
  const notes = Array.isArray(state.quickNotes) ? state.quickNotes : [];
  if (!notes.length) {
    return patchAndBroadcast({ quickNoteSummary: null });
  }

  let output;
  if (state.aiProvider === 'openai-compatible' && state.aiApiKey && state.aiModel) {
    try {
      output = await requestAiNoteSummary(notes, state);
    } catch (error) {
      output = {
        ...buildLocalNoteSummary(notes),
        error: error.message || 'AI 整理失败，已使用本地规则兜底。'
      };
    }
  } else {
    output = buildLocalNoteSummary(notes);
  }

  return patchAndBroadcast({
    quickNoteSummary: {
      ...output,
      generatedAt: new Date().toISOString()
    }
  });
}

async function processQuickNoteCategory(payload) {
  const state = store.getState();
  const category = normalizeQuickNoteCategory(payload && payload.category);
  const prompt = String(payload && payload.prompt ? payload.prompt : '').trim();
  const notes = (Array.isArray(state.quickNotes) ? state.quickNotes : [])
    .filter((note) => normalizeQuickNoteCategory(note.category) === category);

  if (!notes.length) {
    return patchAndBroadcast({
      quickNoteCategoryResults: {
        ...(state.quickNoteCategoryResults || {}),
        [category]: {
          category,
          prompt,
          source: 'mock',
          summary: `${category}里还没有记录。`,
          items: [],
          actions: [],
          generatedAt: new Date().toISOString(),
          error: ''
        }
      }
    });
  }

  let result;
  if (state.aiProvider === 'openai-compatible' && state.aiApiKey && state.aiModel) {
    try {
      result = await requestAiNoteCategoryResult(notes, state, category, prompt);
    } catch (error) {
      result = {
        ...buildLocalNoteCategoryResult(notes, category, prompt),
        error: error.message || 'AI 处理失败，已使用本地规则兜底。'
      };
    }
  } else {
    result = buildLocalNoteCategoryResult(notes, category, prompt);
  }

  return patchAndBroadcast({
    quickNoteCategoryResults: {
      ...(state.quickNoteCategoryResults || {}),
      [category]: {
        ...result,
        category,
        prompt,
        generatedAt: new Date().toISOString()
      }
    }
  });
}

async function requestAiNoteCategoryResult(notes, state, category, prompt) {
  const content = await requestChatCompletion({
    state,
    messages: [
      {
        role: 'system',
        content: [
          '你是 AI Focus Companion 的随手记分类处理助手。',
          '你会根据用户对某一类随手记下达的指令，输出整理结果。',
          '只输出严格 JSON，不要 Markdown，不要代码块。',
          'JSON 格式：{"summary":"string","items":["string"],"actions":["string"]}'
        ].join('\n')
      },
      {
        role: 'user',
        content: JSON.stringify({
          category,
          instruction: prompt,
          notes: notes.map((note) => ({
            id: note.id,
            content: note.content,
            taskName: note.taskName || '',
            createdAt: note.createdAt
          }))
        }, null, 2)
      }
    ],
    maxTokens: 1200
  });
  return normalizeNoteCategoryResult(parseJsonObject(content), notes, category, prompt, 'ai');
}

function buildLocalNoteCategoryResult(notes, category, prompt) {
  const contents = notes.map((note) => note.content);
  const defaultAction = category === '待办'
    ? '挑出最紧急的一条，放进今日 Top 3 或下一轮专注。'
    : category === '好句子'
      ? '选 1 到 2 句放入长期素材库，并标注适用场景。'
      : '挑 1 个灵感扩写成可验证的小方案。';

  return {
    source: 'mock',
    summary: `根据指令「${prompt || '整理这一类记录'}」，已整理 ${notes.length} 条${category}。`,
    items: contents.slice(0, 6).map((item, index) => `${index + 1}. ${item.slice(0, 100)}`),
    actions: [defaultAction],
    error: ''
  };
}

function normalizeNoteCategoryResult(value, notes, category, prompt, source) {
  const result = value && typeof value === 'object' ? value : {};
  return {
    source,
    summary: stringOrDefault(result.summary, `根据指令「${prompt || '整理这一类记录'}」，已处理 ${notes.length} 条${category}。`),
    items: Array.isArray(result.items) ? result.items.map((item) => String(item)).filter(Boolean).slice(0, 10) : [],
    actions: Array.isArray(result.actions) ? result.actions.map((item) => String(item)).filter(Boolean).slice(0, 8) : [],
    error: ''
  };
}

async function requestAiNoteSummary(notes, state) {
  const content = await requestChatCompletion({
    state,
    messages: [
      {
        role: 'system',
        content: [
          '你是 AI Focus Companion 的随手记整理助手。',
          '请把用户随手记录的句子、灵感、待办分类梳理。',
          '只输出严格 JSON，不要 Markdown，不要代码块。',
          'JSON 格式：{"summary":"string","categories":[{"name":"string","description":"string","noteIds":["id"]}],"highlights":["string"],"actions":["string"]}'
        ].join('\n')
      },
      {
        role: 'user',
        content: JSON.stringify(notes.map((note) => ({
          id: note.id,
          content: note.content,
          taskName: note.taskName || '',
          createdAt: note.createdAt
        })), null, 2)
      }
    ],
    maxTokens: 1200
  });
  return normalizeNoteSummary(parseJsonObject(content), notes, 'ai');
}

function buildLocalNoteSummary(notes) {
  const categories = [
    buildNoteCategory('灵感', '临时冒出的产品、设计、写作或工作想法。', notes, /灵感|想法|点子|可以|也许|如果|设计|功能|idea/i),
    buildNoteCategory('好句子', '适合保留为表达、引用或写作素材的句子。', notes, /“|”|"|金句|句子|摘录|喜欢|表达|比喻|quote/i),
    buildNoteCategory('待办', '包含要推进、要检查、要回复、要完成的事项。', notes, /要|待办|完成|检查|回复|整理|提交|处理|跟进|todo/i),
    buildNoteCategory('阅读资料', '来自文章、网页、资料或报告的观察。', notes, /文章|网页|资料|报告|研究|看到|链接|阅读|来源/i)
  ].filter((category) => category.noteIds.length);

  const categorizedIds = new Set(categories.flatMap((category) => category.noteIds));
  const uncategorized = notes.filter((note) => !categorizedIds.has(note.id));
  if (uncategorized.length) {
    categories.push({
      name: '其他记录',
      description: '暂未匹配明确类别，但值得保留回看。',
      noteIds: uncategorized.map((note) => note.id)
    });
  }

  return {
    source: 'mock',
    summary: `共整理 ${notes.length} 条随手记，主要集中在${categories.slice(0, 3).map((item) => item.name).join('、') || '零散记录'}。`,
    categories,
    highlights: notes.slice(0, 4).map((note) => note.content.slice(0, 80)),
    actions: buildLocalNoteActions(notes),
    error: ''
  };
}

function buildNoteCategory(name, description, notes, pattern) {
  return {
    name,
    description,
    noteIds: notes.filter((note) => note.category === name || pattern.test(note.content)).map((note) => note.id)
  };
}

function buildLocalNoteActions(notes) {
  const actions = ['挑 1 条最有价值的记录，转成今天或明天的具体任务。'];
  if (notes.some((note) => /好句|摘录|表达|“|”|"/.test(note.content))) {
    actions.push('把好句摘录移入长期素材库，后续写作或汇报可复用。');
  }
  if (notes.some((note) => /要|完成|检查|回复|提交|跟进/i.test(note.content))) {
    actions.push('把待办类记录拆成可执行动作，并安排到 Top 3 或日程里。');
  }
  return actions;
}

function normalizeNoteSummary(value, notes, source) {
  const summary = value && typeof value === 'object' ? value : {};
  return {
    source,
    summary: typeof summary.summary === 'string' && summary.summary.trim()
      ? summary.summary.trim()
      : `共整理 ${notes.length} 条随手记。`,
    categories: Array.isArray(summary.categories)
      ? summary.categories.map((category) => ({
        name: stringOrDefault(category.name, '未命名分类'),
        description: stringOrDefault(category.description, ''),
        noteIds: Array.isArray(category.noteIds)
          ? category.noteIds.filter((id) => notes.some((note) => note.id === id))
          : []
      })).filter((category) => category.noteIds.length || category.description)
      : [],
    highlights: Array.isArray(summary.highlights) ? summary.highlights.map((item) => String(item)).filter(Boolean).slice(0, 8) : [],
    actions: Array.isArray(summary.actions) ? summary.actions.map((item) => String(item)).filter(Boolean).slice(0, 8) : [],
    error: ''
  };
}

function stringOrDefault(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function parseJsonObject(content) {
  const text = String(content || '').trim();
  try {
    return JSON.parse(text);
  } catch (error) {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw error;
  }
}

async function generateBriefing(input) {
  const text = String(input || '').trim();
  if (!text) {
    return {
      ok: false,
      source: 'mock',
      error: '请输入需要处理的文本。',
      output: buildMockBriefing('')
    };
  }

  const state = store.getState();
  if (state.aiProvider !== 'openai-compatible' || !state.aiApiKey || !state.aiModel) {
    return {
      ok: true,
      source: 'mock',
      output: buildMockBriefing(text)
    };
  }

  try {
    const output = await requestAiBriefing(text, state);
    return {
      ok: true,
      source: 'ai',
      output
    };
  } catch (error) {
    return {
      ok: false,
      source: 'mock',
      error: error.message || 'AI 调用失败，已使用本地模拟结果兜底。',
      output: buildMockBriefing(text)
    };
  }
}

async function testAiConnection() {
  const state = store.getState();
  if (state.aiProvider !== 'openai-compatible') {
    return { ok: false, error: '当前 AI 模式是本地模拟，请先切换到 OpenAI 兼容 API。' };
  }
  if (!state.aiApiKey || !state.aiModel) {
    return { ok: false, error: '请先填写 API Key 和模型名称。' };
  }

  try {
    const models = await requestModelList(state);
    if (models.length) {
      const hasConfiguredModel = models.some((model) => model.toLowerCase() === state.aiModel.toLowerCase());
      if (!hasConfiguredModel) {
        return {
          ok: false,
          models,
          error: `API Key 和 Base URL 可以连通，但模型列表中没有「${state.aiModel}」。可用模型：${models.slice(0, 6).join('、')}`
        };
      }
    }

    await requestChatCompletion({
      state,
      messages: [
        { role: 'system', content: '只回复 OK。' },
        { role: 'user', content: '测试连接。' }
      ],
      maxTokens: 64
    });
    return { ok: true, models };
  } catch (error) {
    return { ok: false, error: error.message || 'AI 连接测试失败。' };
  }
}

async function requestAiBriefing(input, state) {
  const content = await requestChatCompletion({
    state,
    messages: buildBriefingMessages(input),
    maxTokens: 1200
  });
  return parseAiBriefing(content);
}

async function requestChatCompletion({ state, messages, maxTokens }) {
  const response = await fetch(getChatCompletionsUrl(state.aiBaseUrl), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${state.aiApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildChatRequestBody({ state, messages, maxTokens }))
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
    throw new Error(message);
  }

  const content = extractChatContent(data);
  if (!content) {
    const finishReason = data && data.choices && data.choices[0] ? data.choices[0].finish_reason : 'unknown';
    throw new Error(`AI 返回为空。finish_reason=${finishReason}。如果使用 DeepSeek V4，请确认账号支持该模型，或把模型改为测试列表返回的可用模型。`);
  }
  return content;
}

function buildChatRequestBody({ state, messages, maxTokens }) {
  const body = {
    model: state.aiModel,
    messages,
    stream: false,
    temperature: 0.2,
    max_tokens: maxTokens
  };

  if (isDeepSeekRequest(state)) {
    body.thinking = { type: 'disabled' };
  }

  return body;
}

function extractChatContent(data) {
  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  if (!choice) return '';
  if (typeof choice.text === 'string' && choice.text.trim()) return choice.text.trim();

  const message = choice.message || {};
  const candidates = [
    message.content,
    message.reasoning_content,
    message.refusal
  ];

  for (const value of candidates) {
    const text = normalizeMessageContent(value);
    if (text) return text;
  }

  return '';
}

function normalizeMessageContent(value) {
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value)) return '';

  return value
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item.text === 'string') return item.text;
      if (item && typeof item.output_text === 'string') return item.output_text;
      return '';
    })
    .join('')
    .trim();
}

async function requestModelList(state) {
  const response = await fetch(getModelsUrl(state.aiBaseUrl), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${state.aiApiKey}`,
      'Content-Type': 'application/json'
    }
  });

  if (response.status === 404 || response.status === 405) {
    return [];
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
    throw new Error(message);
  }

  return Array.isArray(data.data) ? data.data.map((model) => model.id).filter(Boolean) : [];
}

function normalizeBaseUrl(value) {
  const url = String(value || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  return url || 'https://api.openai.com/v1';
}

function getChatCompletionsUrl(value) {
  const url = normalizeBaseUrl(value);
  if (/\/chat\/completions$/i.test(url)) return url;
  return `${url}/chat/completions`;
}

function getModelsUrl(value) {
  const url = normalizeBaseUrl(value);
  if (/\/chat\/completions$/i.test(url)) {
    return url.replace(/\/chat\/completions$/i, '/models');
  }
  return `${url}/models`;
}

function isDeepSeekRequest(state) {
  const baseUrl = String(state.aiBaseUrl || '').toLowerCase();
  const model = String(state.aiModel || '').toLowerCase();
  return baseUrl.includes('deepseek') || model.startsWith('deepseek-');
}

app.whenReady().then(() => {
  store = createStore(app.getPath('userData'));
  const savedState = store.getState();
  const hasPendingTaskChoice = ['task-complete', 'task-complete-rest'].includes(savedState.bubbleActionMode);
  store.patchState(hasPendingTaskChoice ? {
    isRunning: false,
    focusSessionActive: false,
    petState: 'idle',
    showBubble: true,
    showRecoveryActions: true,
    bubbleDuration: 0,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false
  } : {
    isRunning: false,
    focusSessionActive: false,
    petState: 'idle',
    bubbleText: '',
    showBubble: false,
    showRecoveryActions: false,
    bubbleActionMode: '',
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    bubbleId: Date.now()
  });
  registerIpc();
  createPetWindow();
  createPanelWindow();
  createTray();
  scheduleDailyReset();

  app.on('activate', () => {
    if (!petWindow) createPetWindow();
    showPet();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  clearTimeout(dailyResetTimeout);
});

app.on('window-all-closed', () => {});
