const api = window.desktopPet;

const noteInput = document.getElementById('noteInput');
const statusText = document.getElementById('statusText');
const categoryButtons = Array.from(document.querySelectorAll('[data-category]'));

function setStatus(message, type) {
  statusText.textContent = message || '';
  statusText.className = `status ${type || ''}`.trim();
}

async function saveNote(category) {
  const content = noteInput.value.trim();
  if (!content) {
    setStatus('先写一点内容再分类保存。', 'error');
    noteInput.focus();
    return;
  }

  categoryButtons.forEach((button) => {
    button.disabled = true;
  });

  try {
    const result = await api.addQuickNote({ content, category });
    if (!result.ok) {
      setStatus(result.error || '保存失败。', 'error');
      return;
    }
    noteInput.value = '';
    setStatus(`已保存为${category}。`, 'ok');
    noteInput.focus();
  } catch (error) {
    setStatus(`保存失败：${error.message || '未知错误'}`, 'error');
  } finally {
    categoryButtons.forEach((button) => {
      button.disabled = false;
    });
  }
}

categoryButtons.forEach((button) => {
  button.addEventListener('click', () => saveNote(button.dataset.category));
});
document.getElementById('viewButton').addEventListener('click', async () => {
  await api.patchState({ currentPage: 'notes' });
  await api.showPanel();
});
document.getElementById('closeButton').addEventListener('click', () => window.close());

noteInput.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    saveNote('灵感');
  }
});

noteInput.focus();
