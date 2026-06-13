const api = window.desktopPet;

const ASSETS = {
  idle: '../assets/pet/idle.png',
  work: '../assets/pet/work.png',
  success: '../assets/pet/success.png',
  sad: '../assets/pet/distracted.png',
  sleep: '../assets/pet/sleep.png'
};

const LABELS = {
  idle: '待机中',
  work: '专注中',
  success: '完成啦',
  sad: '拉回来',
  sleep: '休息中'
};

let state = null;
let bubbleTimer = null;
let lastBubbleId = 0;
let hasRendered = false;
let isRestHoverVisible = false;

const petShell = document.getElementById('petShell');
const petImage = document.getElementById('petImage');
const stateChip = document.getElementById('stateChip');
const focusTaskLabel = document.getElementById('focusTaskLabel');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubbleText');
const bubbleActions = document.getElementById('bubbleActions');
const returnButton = document.getElementById('returnButton');
const breakBubbleButton = document.getElementById('breakBubbleButton');

function render(nextState) {
  state = nextState || state || {};
  const petState = state.petState || 'idle';

  petImage.src = ASSETS[petState] || ASSETS.idle;
  stateChip.className = `state-chip no-drag ${petState}`;
  stateChip.textContent = getStateChipText(petState);
  stateChip.title = state.awaitingTaskCompletion ? '确认完成当前任务' : '打开控制面板';

  const currentTask = getCurrentTask();
  focusTaskLabel.hidden = petState !== 'work' || !currentTask;
  focusTaskLabel.textContent = currentTask ? currentTask.name : '';
  focusTaskLabel.title = currentTask ? `当前专注：${currentTask.name}` : '打开控制面板';

  const isInitialRender = !hasRendered;
  const hasNewBubble = !isInitialRender && Boolean(state.bubbleId && state.bubbleId !== lastBubbleId);
  const isPersistentBubble = Number(state.bubbleDuration) <= 0;
  const shouldShowBubble = state.showBubble !== false && Boolean(state.bubbleText);
  bubbleText.textContent = state.bubbleText || '';
  bubble.hidden = !shouldShowBubble || (!hasNewBubble && !isPersistentBubble);
  bubbleActions.hidden = !state.showRecoveryActions;
  returnButton.textContent = state.bubbleActionMode === 'task-complete' ? '继续下一个任务' : '继续专注';
  returnButton.hidden = state.bubbleActionMode === 'task-complete-rest';
  breakBubbleButton.hidden = false;

  if (isInitialRender) {
    lastBubbleId = state.bubbleId || 0;
  } else if (hasNewBubble) {
    lastBubbleId = state.bubbleId;
    scheduleBubbleHide(state.bubbleDuration);
  }
  hasRendered = true;
}

function getStateChipText(petState) {
  if (petState === 'work') {
    return formatTime(state.timerRemaining);
  }
  return LABELS[petState] || LABELS.idle;
}

function getCurrentTask() {
  if (!state || state.currentTask === null || state.currentTask === undefined) return null;
  const tasks = Array.isArray(state.top3Tasks) ? state.top3Tasks : [];
  return tasks[state.currentTask] || null;
}

function formatTime(totalSeconds) {
  const safeSeconds = Number.isFinite(Number(totalSeconds)) ? Math.max(0, Number(totalSeconds)) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = Math.floor(safeSeconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function scheduleBubbleHide(duration = 3000) {
  clearTimeout(bubbleTimer);
  const nextDuration = Number(duration);
  if (Number.isFinite(nextDuration) && nextDuration <= 0) return;

  bubbleTimer = setTimeout(() => {
    bubble.hidden = true;
  }, Number.isFinite(nextDuration) ? nextDuration : 3000);
}

function showRestHoverBubble() {
  if (!state || state.petState !== 'sleep') return;
  clearTimeout(bubbleTimer);
  isRestHoverVisible = true;
  bubbleText.textContent = '休息好了吗？继续专注吧。';
  bubble.hidden = false;
  bubbleActions.hidden = false;
  returnButton.textContent = '继续专注';
  returnButton.hidden = false;
  breakBubbleButton.hidden = true;
}

function hideRestHoverBubble() {
  if (!isRestHoverVisible) return;
  isRestHoverVisible = false;
  render(state);
}

document.getElementById('openPanelButton').addEventListener('click', () => api.showPanel());
document.getElementById('stateChip').addEventListener('click', () => {
  if (state && state.petState === 'success' && state.awaitingTaskCompletion) {
    api.sendCommand('complete-current-task');
    return;
  }
  api.showPanel();
});
document.getElementById('focusTaskLabel').addEventListener('click', () => api.showPanel());
returnButton.addEventListener('click', () => {
  api.sendCommand(state && state.bubbleActionMode === 'task-complete' ? 'continue-next-task' : 'return-to-focus');
});
breakBubbleButton.addEventListener('click', () => api.sendCommand('break'));
petShell.addEventListener('mouseenter', showRestHoverBubble);
petShell.addEventListener('mouseleave', hideRestHoverBubble);

api.onStateChanged(render);

api.getState().then(render);
