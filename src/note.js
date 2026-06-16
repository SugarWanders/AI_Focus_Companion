const api = window.desktopPet;

const noteInput = document.getElementById('noteInput');
const statusText = document.getElementById('statusText');
const categoryButtons = Array.from(document.querySelectorAll('[data-category]'));
const modeTabs = document.querySelectorAll('.mode-tab');
const textArea = document.getElementById('textArea');
const drawArea = document.getElementById('drawArea');
const canvas = document.getElementById('drawCanvas');
const ctx = canvas.getContext('2d');
const penTool = document.getElementById('penTool');
const eraserTool = document.getElementById('eraserTool');
const clearCanvas = document.getElementById('clearCanvas');
const colorPicker = document.getElementById('colorPicker');
const sizePicker = document.getElementById('sizePicker');

let isDrawing = false;
let lastX = 0;
let lastY = 0;
let currentTool = 'pen';
let currentColor = colorPicker.value;
let currentSize = sizePicker.value;
let hasDrawn = false;

function initCanvas() {
  const container = canvas.parentElement;
  const rect = container.getBoundingClientRect();
  canvas.width = Math.max(300, rect.width - 20);
  canvas.height = Math.max(150, rect.height - 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  hasDrawn = false;
}

function setStatus(message, type) {
  statusText.textContent = message || '';
  statusText.className = `status ${type || ''}`.trim();
}

function switchMode(mode) {
  modeTabs.forEach(tab => {
    tab.classList.toggle('active', tab.dataset.mode === mode);
  });
  const isDraw = mode === 'draw';
  textArea.classList.toggle('hidden', isDraw);
  drawArea.classList.toggle('hidden', !isDraw);
  categoryButtons.forEach(btn => {
    btn.textContent = isDraw ? `保存为${btn.dataset.category}` : btn.dataset.category;
  });
  if (isDraw) {
    initCanvas();
  }
}

function startDrawing(e) {
  isDrawing = true;
  const pos = getPosition(e);
  lastX = pos.x;
  lastY = pos.y;
  ctx.beginPath();
  ctx.moveTo(lastX, lastY);
}

function draw(e) {
  if (!isDrawing) return;
  e.preventDefault();
  const pos = getPosition(e);
  ctx.lineWidth = currentSize;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (currentTool === 'pen') {
    ctx.strokeStyle = currentColor;
    ctx.globalCompositeOperation = 'source-over';
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.globalCompositeOperation = 'destination-out';
  }
  ctx.lineTo(pos.x, pos.y);
  ctx.stroke();
  lastX = pos.x;
  lastY = pos.y;
  hasDrawn = true;
}

function stopDrawing() {
  if (isDrawing) {
    isDrawing = false;
  }
}

function getPosition(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: clientX - rect.left,
    y: clientY - rect.top
  };
}

function setTool(tool) {
  currentTool = tool;
  penTool.classList.toggle('active', tool === 'pen');
  eraserTool.classList.toggle('active', tool === 'eraser');
}

function clearCanvasContent() {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  hasDrawn = false;
}

function isCanvasBlank() {
  return !hasDrawn;
}

function getCanvasImage() {
  try {
    return canvas.toDataURL('image/png');
  } catch (e) {
    return '';
  }
}

async function saveNote(category) {
  const content = noteInput.value.trim();
  const image = drawArea.classList.contains('hidden') ? '' : getCanvasImage();
  const hasContent = content.length > 0;
  const hasImage = image.length > 0 && !isCanvasBlank();
  if (!hasContent && !hasImage) {
    setStatus('先写一点内容或绘制图案再保存。', 'error');
    if (!drawArea.classList.contains('hidden')) {
      canvas.focus();
    } else {
      noteInput.focus();
    }
    return;
  }

  categoryButtons.forEach((button) => {
    button.disabled = true;
  });

  try {
    const result = await api.addQuickNote({ content, image: hasImage ? image : '', category });
    if (!result.ok) {
      setStatus(result.error || '保存失败。', 'error');
      return;
    }
    noteInput.value = '';
    clearCanvasContent();
    setStatus(`已保存为${category}。`, 'ok');
    if (!drawArea.classList.contains('hidden')) {
      canvas.focus();
    } else {
      noteInput.focus();
    }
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

modeTabs.forEach(tab => {
  tab.addEventListener('click', () => switchMode(tab.dataset.mode));
});

canvas.addEventListener('mousedown', startDrawing);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', stopDrawing);
canvas.addEventListener('mouseout', stopDrawing);
canvas.addEventListener('touchstart', startDrawing);
canvas.addEventListener('touchmove', draw);
canvas.addEventListener('touchend', stopDrawing);

penTool.addEventListener('click', () => setTool('pen'));
eraserTool.addEventListener('click', () => setTool('eraser'));
clearCanvas.addEventListener('click', clearCanvasContent);
colorPicker.addEventListener('input', (e) => currentColor = e.target.value);
sizePicker.addEventListener('input', (e) => currentSize = e.target.value);

noteInput.focus();
