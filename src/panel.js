const api = window.desktopPet;

const NAV_ITEMS = [
  { id: 'tasks', label: '今日任务' },
  { id: 'focus', label: '专注模式' },
  { id: 'notes', label: '随手记' },
  { id: 'briefing', label: '长文本摘要' },
  { id: 'review', label: '每日复盘' },
  { id: 'settings', label: '设置' }
];

const PET_ASSETS = {
  idle: '../assets/pet/idle.png',
  work: '../assets/pet/work.png',
  success: '../assets/pet/success.png',
  sad: '../assets/pet/distracted.png',
  sleep: '../assets/pet/sleep.png'
};

const PET_LABELS = {
  idle: '待机中',
  work: '专注中',
  success: '完成啦',
  sad: '温柔拉回',
  sleep: '休息中'
};

const NOTE_CATEGORIES = ['灵感', '好句子', '待办'];

let state = null;
let timerInterval = null;
let reminderIntervals = {};
let reminderKey = '';
let activeNoteCategory = NOTE_CATEGORIES[0];
let notePromptDrafts = {};

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readNumber(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function normalizeDuration(value, fallback = 25) {
  const next = Math.round(readNumber(value, fallback));
  return Math.min(180, Math.max(1, next));
}

function normalizeReminder(value, fallback = 30) {
  const next = Math.round(readNumber(value, fallback));
  return Math.min(180, Math.max(0, next));
}

function normalize(next) {
  const today = dateKey();
  const merged = {
    top3Tasks: [],
    vitality: 0,
    focusCount: 0,
    focusMinutes: 0,
    streakDays: 1,
    firstVisitDate: today,
    lastVisitDate: today,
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
    alwaysOnTop: true,
    aiProvider: 'mock',
    aiBaseUrl: 'https://api.openai.com/v1',
    aiModel: 'gpt-4.1-mini',
    aiApiKey: '',
    ...(next || {})
  };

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
  merged.vitality = readNumber(merged.vitality, 0);
  merged.focusCount = readNumber(merged.focusCount, 0);
  merged.focusMinutes = readNumber(merged.focusMinutes, 0);
  merged.timerDuration = normalizeDuration(merged.timerDuration, 25);
  merged.timerRemaining = readNumber(merged.timerRemaining, merged.timerDuration * 60);
  merged.healthReminderMinutes = normalizeReminder(
    next && next.healthReminderVersion === 1 ? merged.healthReminderMinutes : 30,
    30
  );
  merged.healthReminderVersion = 1;
  merged.waterReminder = merged.healthReminderMinutes;
  merged.standReminder = merged.healthReminderMinutes;
  merged.stretchReminder = merged.healthReminderMinutes;
  merged.currentTask = merged.currentTask === undefined || merged.currentTask === null ? null : Number(merged.currentTask);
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
  merged.bubbleActionMode = typeof merged.bubbleActionMode === 'string' ? merged.bubbleActionMode : '';
  merged.alwaysOnTop = merged.alwaysOnTop !== false;
  merged.aiProvider = typeof merged.aiProvider === 'string' ? merged.aiProvider : 'mock';
  merged.aiBaseUrl = typeof merged.aiBaseUrl === 'string' && merged.aiBaseUrl.trim() ? merged.aiBaseUrl.trim() : 'https://api.openai.com/v1';
  merged.aiModel = typeof merged.aiModel === 'string' && merged.aiModel.trim() ? merged.aiModel.trim() : 'gpt-4.1-mini';
  merged.aiApiKey = typeof merged.aiApiKey === 'string' ? merged.aiApiKey : '';
  return merged;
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
  return NOTE_CATEGORIES.includes(value) ? value : '灵感';
}

async function save(nextState) {
  state = normalize(nextState);
  state = normalize(await api.setState(state));
  render();
  setupTimer();
  setupHealthReminders();
}

async function patch(patchValue) {
  state = normalize({ ...state, ...patchValue });
  state = normalize(await api.patchState(patchValue));
  render();
  setupTimer();
  setupHealthReminders();
}

async function notifyPet(petState, bubbleText, options = {}) {
  state = normalize({
    ...state,
    petState,
    bubbleText,
    showBubble: true,
    showRecoveryActions: Boolean(options.recovery),
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
  state = normalize(await api.updatePet({
    petState,
    bubbleText,
    showBubble: true,
    showRecoveryActions: Boolean(options.recovery),
    bubbleActionMode: '',
    bubbleId: state.bubbleId,
    bubbleDuration: 3000
  }));
  render();
}

function completedTasks() {
  return state.top3Tasks.filter((task) => task.completed).length;
}

function orderedTaskEntries() {
  const tasks = Array.isArray(state.top3Tasks) ? state.top3Tasks : [];
  return tasks
    .map((task, index) => ({ task, index }))
    .sort((left, right) => {
      if (left.task.completed === right.task.completed) return left.index - right.index;
      return left.task.completed ? 1 : -1;
    });
}

function nextIncompleteTaskIndex(tasks, startIndex = 0) {
  if (!Array.isArray(tasks) || !tasks.length) return null;
  const nextAfterCurrent = tasks.findIndex((task, index) => index > startIndex && !task.completed);
  if (nextAfterCurrent >= 0) return nextAfterCurrent;
  const firstOpen = tasks.findIndex((task) => !task.completed);
  return firstOpen >= 0 ? firstOpen : null;
}

function addVitality(amount) {
  state.vitality = Math.min(100, state.vitality + amount);
}

function render() {
  if (!state) return;
  renderNav();
  renderShell();
  renderTasks();
  renderFocus();
  renderNotes();
  renderBriefing();
  renderReview();
  renderSettings();
}

function renderNav() {
  const nav = document.getElementById('nav');
  nav.innerHTML = NAV_ITEMS.map((item) => (
    `<button class="${state.currentPage === item.id ? 'active' : ''}" data-page="${item.id}">${item.label}</button>`
  )).join('');

  nav.querySelectorAll('button').forEach((button) => {
    button.addEventListener('click', () => changePage(button.dataset.page));
  });

  document.querySelectorAll('.page').forEach((page) => page.classList.remove('active'));
  document.getElementById(`page-${state.currentPage}`)?.classList.add('active');
  document.getElementById('pageTitle').textContent = NAV_ITEMS.find((item) => item.id === state.currentPage)?.label || '今日任务';
}

function renderShell() {
  const total = state.top3Tasks.length || 3;
  const done = completedTasks();
  document.getElementById('todayStatus').textContent = `今日完成度 ${done} / ${total}`;
  document.getElementById('vitalityText').textContent = `${state.vitality} / 100`;
  document.getElementById('focusCountText').textContent = String(state.focusCount);
  document.getElementById('statusPetImage').src = PET_ASSETS[state.petState] || PET_ASSETS.idle;
  document.getElementById('statusPetLabel').textContent = PET_LABELS[state.petState] || PET_LABELS.idle;
}

function renderTasks() {
  const list = document.getElementById('taskList');
  if (!state.top3Tasks.length) {
    list.innerHTML = '<div class="task-card"><h4>还没有今日 Top 3</h4><p>先输入几条任务，我会帮你把今天变得更清楚。</p></div>';
    return;
  }

  list.innerHTML = orderedTaskEntries().map(({ task, index }) => `
    <article class="task-card ${task.completed ? 'done' : ''}">
      <header>
        <div>
          <h4>${index + 1}. ${escapeHtml(task.name)}</h4>
          <p>${escapeHtml(task.reason || '按输入顺序保留')}</p>
          <p>${escapeHtml(task.tip || '')}</p>
        </div>
        <span class="pill">${task.completed ? '已完成' : '待推进'}</span>
      </header>
      <div class="action-row">
        <button class="secondary-button" data-action="select-task" data-index="${index}" ${task.completed ? 'disabled' : ''}>进入专注</button>
        <button class="text-button" data-action="complete-task" data-index="${index}" ${task.completed ? 'disabled' : ''}>标记完成</button>
      </div>
    </article>
  `).join('');

  list.querySelectorAll('[data-action="select-task"]').forEach((button) => {
    button.addEventListener('click', () => selectTask(Number(button.dataset.index)));
  });
  list.querySelectorAll('[data-action="complete-task"]').forEach((button) => {
    button.addEventListener('click', () => completeTask(Number(button.dataset.index)));
  });
}

function renderFocus() {
  const current = state.currentTask === null || state.top3Tasks[state.currentTask]?.completed ? null : state.top3Tasks[state.currentTask];
  document.getElementById('currentTaskName').textContent = current ? current.name : '还没有选择任务';
  document.getElementById('timerDisplay').textContent = formatTime(state.timerRemaining);

  document.querySelectorAll('#durationRow button').forEach((button) => {
    const isPreset = button.dataset.minutes !== undefined;
    button.classList.toggle('active', isPreset && Number(button.dataset.minutes) === Number(state.timerDuration));
    button.disabled = state.isRunning;
  });
  const customDurationInput = document.getElementById('customDurationInput');
  if (document.activeElement !== customDurationInput) {
    customDurationInput.value = String(state.timerDuration);
  }
  customDurationInput.disabled = state.isRunning;
  document.getElementById('applyDurationButton').disabled = state.isRunning;

  const focusList = document.getElementById('focusTaskList');
  if (!state.top3Tasks.length) {
    focusList.innerHTML = '<div class="compact-task"><div><h4>暂无任务</h4><p>先去今日任务里生成 Top 3。</p></div></div>';
    return;
  }

  focusList.innerHTML = orderedTaskEntries().map(({ task, index }) => `
    <article class="compact-task ${task.completed ? 'done' : ''}">
      <div>
        <h4>${index + 1}. ${escapeHtml(task.name)}</h4>
        <p>${task.completed ? '已完成' : escapeHtml(task.reason || '')}</p>
      </div>
      <button class="secondary-button" data-focus-index="${index}" ${task.completed ? 'disabled' : ''}>选择</button>
    </article>
  `).join('');

  focusList.querySelectorAll('[data-focus-index]').forEach((button) => {
    button.addEventListener('click', () => selectTask(Number(button.dataset.focusIndex)));
  });
}

function renderBriefing() {
  document.getElementById('briefingInput').value = state.briefingInput || '';
  document.getElementById('briefingModeText').textContent = state.aiProvider === 'openai-compatible'
    ? (state.aiModel || '未设置模型')
    : '本地模拟摘要';
  const output = document.getElementById('briefingOutput');
  if (!state.briefingOutput) {
    output.classList.remove('active');
    output.innerHTML = '';
    return;
  }

  const briefing = state.briefingOutput;
  const sourceText = briefing.source === 'ai' ? 'AI API' : '本地模拟兜底';
  const errorHtml = briefing.error ? `<h4>调用提示</h4><ul><li>${escapeHtml(briefing.error)}</li></ul>` : '';
  output.classList.add('active');
  output.innerHTML = `
    <h4>来源</h4>
    <ul><li>${sourceText}</li></ul>
    ${errorHtml}
    <h4>核心摘要</h4>
    <ul><li>${escapeHtml(briefing.summary)}</li></ul>
    <h4>关键要点</h4>
    <ul>${briefing.points.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    <h4>待办事项</h4>
    <ul>${briefing.todos.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    <h4>紧急程度</h4>
    <ul><li>${escapeHtml(briefing.urgency)}</li></ul>
    <h4>建议下一步</h4>
    <ul><li>${escapeHtml(briefing.nextStep)}</li></ul>
  `;
}

function renderReview() {
  const total = state.top3Tasks.length || 3;
  const done = completedTasks();
  document.getElementById('reviewCompleted').textContent = `${done} / ${total}`;
  document.getElementById('reviewFocusCount').textContent = String(state.focusCount);
  document.getElementById('reviewFocusMinutes').textContent = String(state.focusMinutes);
  document.getElementById('reviewVitality').textContent = String(state.vitality);
  document.getElementById('reviewText').textContent = buildReviewText();
}

function renderNotes() {
  const board = document.getElementById('quickNotesBoard');
  if (!board) return;

  activeNoteCategory = NOTE_CATEGORIES.includes(activeNoteCategory) ? activeNoteCategory : NOTE_CATEGORIES[0];
  board.innerHTML = renderNoteCategoryPanel(activeNoteCategory);

  board.querySelectorAll('[data-note-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      activeNoteCategory = button.dataset.noteTab;
      setNotesStatus('', '');
      renderNotes();
    });
  });
  board.querySelectorAll('[data-delete-note]').forEach((button) => {
    button.addEventListener('click', () => deleteQuickNote(button.dataset.deleteNote));
  });
  board.querySelectorAll('[data-process-category]').forEach((button) => {
    button.addEventListener('click', () => processNoteCategory(button.dataset.processCategory));
  });
  board.querySelectorAll('[data-category-prompt]').forEach((textarea) => {
    textarea.addEventListener('input', () => {
      notePromptDrafts[textarea.dataset.categoryPrompt] = textarea.value;
    });
  });
}

function renderNoteCategoryPanel(category) {
  const notes = state.quickNotes.filter((note) => (note.category || '灵感') === category);
  const result = state.quickNoteCategoryResults[category] || null;
  const promptDraft = Object.prototype.hasOwnProperty.call(notePromptDrafts, category)
    ? notePromptDrafts[category]
    : result && result.prompt ? result.prompt : '';

  return `
    <section class="notes-panel notes-tabs-panel" data-category-panel="${escapeHtml(category)}">
      <div class="notes-tabbar">
        <div class="notes-tabs" role="tablist" aria-label="随手记分类">
          ${NOTE_CATEGORIES.map((item) => `
            <button
              type="button"
              class="notes-tab ${item === category ? 'active' : ''}"
              data-note-tab="${escapeHtml(item)}"
              role="tab"
              aria-selected="${item === category ? 'true' : 'false'}"
            >${escapeHtml(item)}</button>
          `).join('')}
        </div>
        <span class="notes-count-pill">${notes.length} 条</span>
      </div>
      <div class="quick-notes-list" role="tabpanel" aria-label="${escapeHtml(category)}记录">
        ${notes.length ? notes.map((note) => renderQuickNoteCard(note)).join('') : `<div class="empty-state">还没有${escapeHtml(category)}记录。</div>`}
      </div>
      <label class="category-ai-box">
        <span>给 AI 的下一步指令</span>
        <textarea data-category-prompt="${escapeHtml(category)}" placeholder="${escapeHtml(getCategoryPromptPlaceholder(category))}">${escapeHtml(promptDraft)}</textarea>
      </label>
      <button class="secondary-button full" data-process-category="${escapeHtml(category)}">处理${escapeHtml(category)}</button>
      <div class="notes-summary">${renderCategoryResult(result)}</div>
    </section>
  `;
}

function renderQuickNoteCard(note) {
  const imageHtml = note.image ? `<img src="${escapeHtml(note.image)}" alt="手绘图片" style="max-width: 100%; border-radius: 8px; margin-top: 8px;" />` : '';
  return `
    <article class="quick-note-card">
      <div class="note-meta">
        <span>${escapeHtml(formatDateTime(note.createdAt))}</span>
        <button class="text-button danger" data-delete-note="${escapeHtml(note.id)}">删除</button>
      </div>
      ${note.content ? `<p>${escapeHtml(note.content)}</p>` : ''}
      ${imageHtml}
    </article>
  `;
}

function getCategoryPromptPlaceholder(category) {
  if (category === '好句子') return '例如：把这些好句整理成可用于汇报开场的表达';
  if (category === '待办') return '例如：按优先级拆成今天可以执行的行动清单';
  return '例如：把这些灵感整理成产品功能或写作提纲';
}

function renderCategoryResult(result) {
  if (!result) {
    return '<div class="empty-state">输入指令后点击处理，我会按这一类记录生成整理结果。</div>';
  }

  const source = result.source === 'ai' ? 'AI API' : '本地规则';
  const items = Array.isArray(result.items) ? result.items : [];
  const actions = Array.isArray(result.actions) ? result.actions : [];
  const error = result.error ? `<h4>调用提示</h4><ul><li>${escapeHtml(result.error)}</li></ul>` : '';

  return `
    <div class="note-meta"><span>${source}</span><span>${escapeHtml(formatDateTime(result.generatedAt))}</span></div>
    ${error}
    <h4>处理结果</h4>
    <p>${escapeHtml(result.summary || '暂无结果。')}</p>
    <h4>整理要点</h4>
    <ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>暂无要点。</li>'}</ul>
    <h4>下一步</h4>
    <ul>${actions.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>暂无行动建议。</li>'}</ul>
  `;
}

function renderSettings() {
  document.getElementById('healthReminderMinutes').value = String(state.healthReminderMinutes);
  document.getElementById('alwaysOnTop').checked = state.alwaysOnTop !== false;
  document.getElementById('aiProvider').value = state.aiProvider || 'mock';
  document.getElementById('aiBaseUrl').value = state.aiBaseUrl || 'https://api.openai.com/v1';
  document.getElementById('aiModel').value = state.aiModel || 'gpt-4.1-mini';
  document.getElementById('aiApiKey').value = state.aiApiKey || '';
}

function changePage(page) {
  patch({ currentPage: page });
}

function fillSampleTasks() {
  document.getElementById('taskInput').value = [
    '准备路演 PPT 第一版',
    '整理昨天会议纪要',
    '回复客户邮件',
    '检查本周截止提交材料'
  ].join('\n');
  notifyPet('idle', '演示任务已填好，点生成就能看到 Top 3 排序。');
}

function parseTasks(input) {
  return [...new Set(input
    .split(/\n|、|，|,|；|;/)
    .map((item) => item.trim())
    .filter(Boolean))];
}

function generateTop3() {
  const tasks = parseTasks(document.getElementById('taskInput').value);
  if (!tasks.length) {
    notifyPet('idle', '请先输入一些任务。');
    return;
  }

  const ranked = tasks
    .map((name, index) => ({ name, index, ...rankTask(name, index) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3);

  const nextTasks = ranked.map((task, index) => ({
    name: task.name,
    tip: getTaskTip(task.name, index),
    reason: task.reason,
    completed: false,
    createdAt: dateKey()
  }));

  save({
    ...state,
    top3Tasks: nextTasks,
    currentTask: null,
    timerRemaining: state.timerDuration * 60,
    isRunning: false,
    focusSessionActive: false,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    allDoneBonusAwarded: false,
    currentPage: 'tasks',
    petState: 'idle',
    bubbleText: '今日 Top 3 已生成！我按紧急度和展示影响帮你排过序了。',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function rankTask(name, index) {
  const rules = [
    { pattern: /截止|ddl|提交|今天|明天|本周|尽快|务必/i, score: 8, label: '有明确时间压力' },
    { pattern: /PPT|路演|汇报|演示|答辩|展示/i, score: 7, label: '影响展示效果' },
    { pattern: /方案|报告|论文|考试|复习|设计|项目/i, score: 6, label: '需要深度专注' },
    { pattern: /客户|老板|老师|评审|面试/i, score: 5, label: '涉及外部反馈' },
    { pattern: /写|准备|完成|梳理|开发|调试/i, score: 3, label: '需要产出结果' },
    { pattern: /整理|回复|邮件|会议纪要|通知|归档/i, score: 2, label: '适合收尾处理' }
  ];
  const matched = rules.filter((rule) => rule.pattern.test(name));
  const baseScore = Math.max(0, 3 - index * 0.3);
  const score = matched.reduce((sum, rule) => sum + rule.score, baseScore);
  const reason = matched.length ? matched.slice(0, 2).map((rule) => rule.label).join('、') : '按输入顺序保留';
  return { score, reason };
}

function getTaskTip(name, index) {
  if (/PPT|路演|汇报|演示|答辩|展示/i.test(name)) {
    return '直接影响展示效果，建议优先完成核心结构。';
  }
  if (/截止|ddl|提交|今天|明天|本周|尽快|务必/i.test(name)) {
    return '有时间压力，先处理可以减少后续焦虑。';
  }
  if (/方案|报告|论文|考试|复习|设计|项目/i.test(name)) {
    return '需要较高专注度，适合安排在精力比较好的时段。';
  }
  if (/整理|回复|邮件|会议纪要|通知|归档/i.test(name)) {
    return '颗粒度较清晰，适合作为收尾任务推进。';
  }
  return index === 0 ? '影响核心进度，建议先启动。' : '重要任务，建议今天完成。';
}

function selectTask(index) {
  const task = state.top3Tasks[index];
  if (!task || task.completed) {
    notifyPet('idle', '这个任务已经完成啦，换一个继续推进吧。');
    return;
  }
  patch({
    currentTask: index,
    currentPage: 'focus',
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    petState: 'idle',
    bubbleText: `已选择「${task.name}」。点开始专注后，我再进入工作状态。`,
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function startTimer() {
  if (state.currentTask === null || !state.top3Tasks[state.currentTask] || state.top3Tasks[state.currentTask].completed) {
    notifyPet('idle', '先选一个任务，我们再开始番茄钟。');
    patch({ currentPage: 'tasks' });
    return;
  }
  if (state.isRunning) return;

  if (state.timerRemaining <= 0) {
    state.timerRemaining = state.timerDuration * 60;
  }

  if (!state.focusSessionActive) {
    addVitality(2);
    state.focusSessionActive = true;
    state.bubbleText = '专注已开始，先奖励 2 点元气，启动本身就很重要。';
  } else {
    state.bubbleText = '继续刚才的节奏，我们稳稳往前推。';
  }

  save({
    ...state,
    isRunning: true,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    petState: 'work',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function setupTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  if (!state || !state.isRunning) return;

  timerInterval = setInterval(() => {
    if (!state.isRunning) {
      clearInterval(timerInterval);
      return;
    }

    state.timerRemaining = Math.max(0, state.timerRemaining - 1);
    renderFocus();

    if (state.timerRemaining <= 0) {
      completeFocusTimer();
    } else {
      api.patchState({ timerRemaining: state.timerRemaining });
    }
  }, 1000);
}

function completeFocusTimer() {
  clearInterval(timerInterval);
  addVitality(5);
  save({
    ...state,
    isRunning: false,
    focusSessionActive: false,
    focusCount: state.focusCount + 1,
    focusMinutes: state.focusMinutes + state.timerDuration,
    timerRemaining: state.timerDuration * 60,
    petState: 'success',
    awaitingTaskCompletion: true,
    returnToIdleAfterBubble: false,
    bubbleText: '专注结束啦，点击“完成啦”确认当前任务。',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 0
  });
}

function pauseTimer() {
  if (!state.isRunning) return;
  save({
    ...state,
    isRunning: false,
    petState: 'idle',
    bubbleText: '已暂停。需要喘口气也没关系，回来后继续就好。',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function resetTimer() {
  save({
    ...state,
    isRunning: false,
    focusSessionActive: false,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    timerRemaining: state.timerDuration * 60,
    petState: 'idle',
    bubbleText: '计时器已重置，我们可以重新开始。',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function changeDuration(minutes) {
  if (state.isRunning) return;
  const nextDuration = normalizeDuration(minutes, state.timerDuration);
  save({
    ...state,
    timerDuration: nextDuration,
    timerRemaining: nextDuration * 60,
    showBubble: state.showBubble,
    showRecoveryActions: state.showRecoveryActions,
    bubbleActionMode: state.bubbleActionMode
  });
}

function applyCustomDuration() {
  const input = document.getElementById('customDurationInput');
  const nextDuration = normalizeDuration(input.value, state.timerDuration);
  input.value = String(nextDuration);
  changeDuration(nextDuration);
}

function completeTask(index = state.currentTask) {
  if (index === null || index === undefined || !state.top3Tasks[index]) {
    notifyPet('idle', '还没有正在专注的任务。');
    return;
  }

  const tasks = state.top3Tasks.map((task, taskIndex) => (
    taskIndex === index ? { ...task, completed: true } : task
  ));

  if (state.top3Tasks[index].completed) {
    notifyPet('idle', '这个任务已经被点亮啦。');
    return;
  }

  addVitality(10);
  const allDone = tasks.length > 0 && tasks.every((task) => task.completed);
  let allDoneBonusAwarded = state.allDoneBonusAwarded;
  let bubbleText = '任务完成！又往前推进了一大步。';

  if (allDone && !allDoneBonusAwarded) {
    addVitality(20);
    allDoneBonusAwarded = true;
    bubbleText = '太厉害了！今天所有重点任务都完成了，去复盘收尾吧。';
  }

  save({
    ...state,
    top3Tasks: tasks,
    currentTask: nextIncompleteTaskIndex(tasks, index),
    isRunning: false,
    focusSessionActive: false,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: true,
    allDoneBonusAwarded,
    petState: 'success',
    bubbleText,
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now(),
    bubbleDuration: 3000
  });
}

function clearTasks() {
  save({
    ...state,
    top3Tasks: [],
    currentTask: null,
    timerRemaining: state.timerDuration * 60,
    isRunning: false,
    focusSessionActive: false,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    allDoneBonusAwarded: false,
    petState: 'idle',
    bubbleText: '今日任务已清空，可以重新规划。',
    showBubble: true,
    showRecoveryActions: false,
    bubbleActionMode: '',
    bubbleId: Date.now()
  });
}

function markDistracted() {
  api.sendCommand('distracted');
}

function takeBreak() {
  api.sendCommand('break');
}

async function openNoteWindow() {
  await api.showNoteWindow();
}

async function deleteQuickNote(noteId) {
  await api.deleteQuickNote(noteId);
}

async function clearQuickNotes() {
  if (!state.quickNotes.length) {
    setNotesStatus('当前没有可清空的随手记。', 'error');
    return;
  }
  if (!window.confirm('确定要清空全部随手记吗？')) return;
  await api.clearQuickNotes();
  setNotesStatus('随手记已清空。', 'ok');
}

async function processNoteCategory(category) {
  activeNoteCategory = NOTE_CATEGORIES.includes(category) ? category : activeNoteCategory;
  const notes = state.quickNotes.filter((note) => (note.category || '灵感') === category);
  if (!notes.length) {
    setNotesStatus(`${category} 里还没有记录。`, 'error');
    return;
  }

  const promptInput = findByDataset('categoryPrompt', category);
  const prompt = promptInput ? promptInput.value.trim() : '';
  if (!prompt) {
    setNotesStatus(`先给「${category}」写一句处理指令。`, 'error');
    promptInput?.focus();
    return;
  }
  notePromptDrafts[category] = prompt;

  const button = findByDataset('processCategory', category);
  const originalText = button ? button.textContent : '';
  if (button) {
    button.disabled = true;
    button.textContent = state.aiProvider === 'openai-compatible' ? 'AI 处理中...' : '处理中...';
  }
  setNotesStatus(`正在处理「${category}」...`, '');

  try {
    const nextState = await api.processQuickNoteCategory({ category, prompt });
    state = normalize(nextState);
    render();
    const result = state.quickNoteCategoryResults[category] || {};
    setNotesStatus(result.error ? `「${category}」已用本地规则兜底处理。` : `「${category}」处理完成。`, result.error ? 'error' : 'ok');
  } catch (error) {
    setNotesStatus(`处理「${category}」失败：${error.message || '未知错误'}`, 'error');
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

function findByDataset(key, value) {
  return Array.from(document.querySelectorAll(`[data-${kebabCase(key)}]`))
    .find((element) => element.dataset[key] === value) || null;
}

function kebabCase(value) {
  return String(value).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function setNotesStatus(message, type) {
  const status = document.getElementById('notesStatusText');
  if (!status) return;
  status.textContent = message || '';
  status.className = `briefing-status ${type || ''}`.trim();
}

async function setBriefingInput(text) {
  const input = document.getElementById('briefingInput');
  input.value = text;
  await patch({
    briefingInput: text,
    briefingOutput: null
  });
}

async function pasteBriefingText() {
  const text = await api.readClipboard();
  if (!text || !text.trim()) {
    setBriefingStatus('剪贴板里还没有可用文本。', 'error');
    return;
  }
  await setBriefingInput(text);
  setBriefingStatus('已粘贴剪贴板文本，可以生成摘要了。', 'ok');
}

async function clearBriefingText() {
  await setBriefingInput('');
  setBriefingStatus('已清空长文本摘要内容。', 'ok');
}

async function readBriefingFile() {
  const result = await api.readLocalDocument();
  if (!result || result.canceled) return;
  if (!result.ok) {
    setBriefingStatus(`读取文件失败：${result.error || '未知错误'}`, 'error');
    return;
  }

  await setBriefingInput(result.text);
  setBriefingStatus(`已读取 ${result.fileName || '本地文件'}，可以生成摘要了。`, 'ok');
}

function fillSampleBriefing() {
  const text = '项目例会纪要：本周路演 PPT 需要在周五 18:00 前提交第一版。前端页面已完成 70%，但移动端适配和桌宠图片路径仍需修复。后端 API 本期暂不接入，长文本摘要使用模拟规则兜底。明天上午 10 点召开联调检查会，请设计同学补齐成功和休息状态素材，测试同学准备 5 分钟演示流程。';
  document.getElementById('briefingInput').value = text;
  patch({ briefingInput: text });
  setBriefingStatus('演示文本已填好，可以生成摘要看结构化结果。', 'ok');
}

async function generateBriefing() {
  const input = document.getElementById('briefingInput').value.trim();
  if (!input) {
    setBriefingStatus('请先粘贴文本，或者读取一个本地文本文件。', 'error');
    return;
  }

  const button = document.getElementById('generateBriefingButton');
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = state.aiProvider === 'openai-compatible' ? 'AI 生成中...' : '生成中...';
  setBriefingStatus(state.aiProvider === 'openai-compatible' ? '正在调用 AI 生成摘要...' : '正在生成模拟摘要...', '');

  try {
    const result = await api.generateBriefing(input);
    const output = {
      ...(result.output || buildBriefing(input)),
      source: result.source || 'mock',
      error: result.error || ''
    };
    const statusText = result.source === 'ai'
      ? 'AI 摘要已生成，我帮你抓出了重点和下一步。'
      : result.error
        ? 'AI 暂不可用，已使用本地模拟摘要兜底。'
        : '模拟摘要已生成。';

    await save({
      ...state,
      briefingInput: input,
      briefingOutput: output,
      currentPage: 'briefing'
    });
    setBriefingStatus(statusText, result.error ? 'error' : 'ok');
  } catch (error) {
    await save({
      ...state,
      briefingInput: input,
      briefingOutput: {
        ...buildBriefing(input),
        source: 'mock',
        error: error.message || 'AI 调用异常，已使用本地模拟摘要兜底。'
      },
      currentPage: 'briefing'
    });
    setBriefingStatus('AI 调用异常，已使用本地模拟摘要兜底。', 'error');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function setBriefingStatus(message, type) {
  const status = document.getElementById('briefingStatusText');
  if (!status) return;
  status.textContent = message || '';
  status.className = `briefing-status ${type || ''}`.trim();
}

function buildBriefing(input) {
  const lowered = input.toLowerCase();
  const hasMeeting = /会议|例会|纪要|联调/.test(input);
  const hasEmail = /邮件|客户|回复|抄送/.test(input);
  const hasDeadline = /截止|提交|ddl|周五|明天|18:00|尽快/i.test(input);
  const hasNotice = /通知|安排|要求|材料/.test(input);

  const type = hasMeeting ? '会议纪要' : hasEmail ? '邮件沟通' : hasNotice ? '通知材料' : '普通文本';
  const urgency = hasDeadline ? '高：文本中出现明确截止或提交要求。' : lowered.includes('asap') ? '高：文本中出现 ASAP。' : '中：建议今天内整理下一步。';

  const points = [
    `${type}需要先提取责任人、时间点和交付物。`,
    hasDeadline ? '存在明确时间压力，建议优先确认截止前的最小可交付版本。' : '没有明显截止时间，可先整理为可执行清单。',
    hasMeeting ? '会议相关内容适合整理成会后行动项。' : '文本可先按摘要、要点、待办拆分处理。'
  ];

  const todos = [];
  if (/PPT|路演|汇报|演示/i.test(input)) todos.push('推进路演或汇报材料的第一版。');
  if (/移动端|适配|页面|前端/i.test(input)) todos.push('检查页面适配和前端剩余问题。');
  if (/设计|素材|状态/.test(input)) todos.push('补齐桌宠状态素材或设计交付。');
  if (/测试|演示|流程/.test(input)) todos.push('准备演示流程和测试检查点。');
  if (!todos.length) todos.push('把文本中的事项拆成 2 到 3 个可执行动作。');

  return {
    summary: `这段内容主要是关于${type}的事项整理，需要关注时间、交付物和下一步责任。`,
    points,
    todos,
    urgency,
    nextStep: hasDeadline ? '先确认最近截止项，今天完成最小可交付版本。' : '先把待办按优先级排序，再选择一个任务进入专注。'
  };
}

function buildReviewText() {
  const total = state.top3Tasks.length || 3;
  const done = completedTasks();
  const focusPart = state.focusCount > 0 ? `今天完成了 ${state.focusCount} 次专注，` : '今天还没有完整番茄钟，';

  if (done === 0) {
    return `${focusPart}没关系，今天可以先从一个很小的动作收尾，明天继续。`;
  }
  if (done < total) {
    return `${focusPart}完成了 ${done} 个重点任务，节奏已经推进起来了。明天可以先处理剩下最需要深度思考的任务。`;
  }
  return `${focusPart}今日 Top 3 全部完成，闭环很漂亮。可以放心收工，并把这个节奏留给明天。`;
}

function setupHealthReminders() {
  const nextKey = state ? String(state.healthReminderMinutes) : '';
  if (nextKey === reminderKey) return;
  reminderKey = nextKey;

  Object.values(reminderIntervals).forEach((id) => clearInterval(id));
  reminderIntervals = {};
  if (!state) return;

  const minutes = Number(state.healthReminderMinutes);
  if (minutes > 0) {
    reminderIntervals.health = setInterval(() => {
      if (state.awaitingTaskCompletion || state.bubbleActionMode) return;
      const text = '专注一段时间了，喝口水、起身活动并拉伸一下吧。';
      notifyPet(state.isRunning ? 'work' : 'idle', state.isRunning ? `轻提醒：${text}` : text);
    }, minutes * 60 * 1000);
  }
}

function saveSettings() {
  patch(collectSettingsPatch());
  setSettingsStatus('设置已保存。', 'ok');
}

function collectSettingsPatch() {
  const healthReminderMinutes = normalizeReminder(
    document.getElementById('healthReminderMinutes').value,
    state.healthReminderMinutes || 30
  );
  return {
    healthReminderMinutes,
    healthReminderVersion: 1,
    waterReminder: healthReminderMinutes,
    standReminder: healthReminderMinutes,
    stretchReminder: healthReminderMinutes,
    alwaysOnTop: document.getElementById('alwaysOnTop').checked,
    aiProvider: document.getElementById('aiProvider').value,
    aiBaseUrl: document.getElementById('aiBaseUrl').value.trim() || 'https://api.openai.com/v1',
    aiModel: document.getElementById('aiModel').value.trim() || 'gpt-4.1-mini',
    aiApiKey: document.getElementById('aiApiKey').value.trim()
  };
}

async function testAiConnection() {
  const button = document.getElementById('testAiButton');
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = '测试中...';
  setSettingsStatus('正在测试 AI 连接...', '');

  try {
    await patch(collectSettingsPatch());
    const result = await api.testAiConnection();
    if (result.ok) {
      const models = Array.isArray(result.models) && result.models.length
        ? `可用模型：${result.models.slice(0, 4).join('、')}${result.models.length > 4 ? '...' : ''}`
        : '连接测试成功。';
      setSettingsStatus(`AI 连接成功。${models}`, 'ok');
    } else {
      setSettingsStatus(`AI 连接失败：${result.error}`, 'error');
    }
  } catch (error) {
    const message = error.message || '未知错误';
    setSettingsStatus(`AI 连接测试异常：${message}`, 'error');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function setSettingsStatus(message, type) {
  const status = document.getElementById('settingsStatus');
  status.textContent = message || '';
  status.className = `settings-status ${type || ''}`.trim();
}

function resetData() {
  if (!window.confirm('确定要清除桌面版本地数据吗？')) return;
  save(normalize({
    firstVisitDate: dateKey(),
    lastVisitDate: dateKey(),
    bubbleText: '本地数据已清除，可以重新开始。',
    bubbleId: Date.now()
  }));
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatDateTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function bindEvents() {
  document.getElementById('showPetButton').addEventListener('click', () => api.sendCommand('show-pet'));
  document.getElementById('hidePanelButton').addEventListener('click', () => api.hidePanel());
  document.getElementById('sampleTasksButton').addEventListener('click', fillSampleTasks);
  document.getElementById('generateTop3Button').addEventListener('click', generateTop3);
  document.getElementById('clearTasksButton').addEventListener('click', clearTasks);
  document.getElementById('startTimerButton').addEventListener('click', startTimer);
  document.getElementById('pauseTimerButton').addEventListener('click', pauseTimer);
  document.getElementById('resetTimerButton').addEventListener('click', resetTimer);
  document.getElementById('completeTaskButton').addEventListener('click', () => completeTask());
  document.getElementById('openNoteWindowButton').addEventListener('click', openNoteWindow);
  document.getElementById('clearNotesButton').addEventListener('click', clearQuickNotes);
  document.getElementById('pasteBriefingButton').addEventListener('click', pasteBriefingText);
  document.getElementById('clearBriefingButton').addEventListener('click', clearBriefingText);
  document.getElementById('readBriefingFileButton').addEventListener('click', readBriefingFile);
  document.getElementById('generateBriefingButton').addEventListener('click', generateBriefing);
  document.getElementById('saveSettingsButton').addEventListener('click', saveSettings);
  document.getElementById('testAiButton').addEventListener('click', testAiConnection);
  document.getElementById('resetDataButton').addEventListener('click', resetData);

  document.querySelectorAll('#durationRow button').forEach((button) => {
    if (button.dataset.minutes !== undefined) {
      button.addEventListener('click', () => changeDuration(Number(button.dataset.minutes)));
    }
  });

  document.getElementById('applyDurationButton').addEventListener('click', applyCustomDuration);
  document.getElementById('customDurationInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyCustomDuration();
    }
  });

  document.getElementById('briefingInput').addEventListener('input', (event) => {
    state.briefingInput = event.target.value;
  });
}

api.onStateChanged((next) => {
  state = normalize(next);
  render();
  setupTimer();
  setupHealthReminders();
});

api.getState().then((next) => {
  state = normalize(next);
  bindEvents();
  render();
  setupTimer();
  setupHealthReminders();
});
