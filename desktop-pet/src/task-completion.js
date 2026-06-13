function nextIncompleteTaskIndex(tasks, startIndex = 0) {
  if (!Array.isArray(tasks) || !tasks.length) return null;
  const nextAfterCurrent = tasks.findIndex((task, index) => index > startIndex && !task.completed);
  if (nextAfterCurrent >= 0) return nextAfterCurrent;
  const firstOpen = tasks.findIndex((task) => !task.completed);
  return firstOpen >= 0 ? firstOpen : null;
}

function buildCompletedTaskPatch(state) {
  const index = state.currentTask;
  const task = index === null || index === undefined ? null : state.top3Tasks[index];
  if (!state.awaitingTaskCompletion || !task || task.completed) return null;

  const tasks = state.top3Tasks.map((item, taskIndex) => (
    taskIndex === index ? { ...item, completed: true } : item
  ));
  const allDone = tasks.length > 0 && tasks.every((item) => item.completed);
  const awardAllDoneBonus = allDone && !state.allDoneBonusAwarded;
  const nextTask = nextIncompleteTaskIndex(tasks, index);

  return {
    top3Tasks: tasks,
    currentTask: nextTask,
    vitality: Math.min(100, Number(state.vitality || 0) + 10 + (awardAllDoneBonus ? 20 : 0)),
    allDoneBonusAwarded: Boolean(state.allDoneBonusAwarded || awardAllDoneBonus),
    isRunning: false,
    focusSessionActive: false,
    awaitingTaskCompletion: false,
    returnToIdleAfterBubble: false,
    petState: 'idle',
    bubbleText: nextTask === null
      ? '当前任务已完成，休息一下吧。'
      : '当前任务已完成，继续下一个任务，还是休息一下？',
    showBubble: true,
    showRecoveryActions: true,
    bubbleActionMode: nextTask === null ? 'task-complete-rest' : 'task-complete',
    bubbleId: Date.now(),
    bubbleDuration: 0
  };
}

module.exports = {
  buildCompletedTaskPatch,
  nextIncompleteTaskIndex
};
