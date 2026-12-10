/**
 * AI-YTA Dashboard — AI Agent Office (isometric dollhouse view)
 *
 * Renders an isometric grid where each enhancement tool has its own
 * pixel-art robot avatar in its own 3D office. All modules degrade
 * gracefully without API keys (red badge overlay).
 *
 * Standalone browser implementation - no Node.js dependencies.
 */

// Tool configuration - maps internal keys to display names and colors
const TOOLS = [
  { key: 'surfer',     color: 'orange',    name: 'Surfer SEO' },
  { key: 'runway',     color: 'gray',      name: 'RunwayML' },
  { key: 'socialblade',color: 'blue',      name: 'Social Blade' },
  { key: 'whisper',    color: 'yellow',    name: 'Whisper Captions' },
  { key: 'canva',      color: 'pink',      name: 'Canva Thumbnails' },
  { key: 'vidooly',    color: 'cyan',      name: 'Vidooly' },
  { key: 'ga4',        color: 'purple',    name: 'GA4 Analytics' },
  { key: 'vidooly2',   color: 'red',       name: 'RunwayML (error)' }
];

// Log directory relative to server root
const LOGS_DIR = 'output/logs';

const STATE = {
  cells: [],
  theme: 'light',
};

// ---------------------------------------------------------------------------
// Core: build dashboard
// ---------------------------------------------------------------------------

function render() {
  const dashboard = document.getElementById('dashboard');
  if (!dashboard) return;

  // Calculate grid dimensions based on number of tools (2 rows, 4 cols)
  const cols = 4;
  const rows = 2;

  document.documentElement.style.setProperty('--grid-cols', cols);
  document.documentElement.style.setProperty('--grid-rows', rows);

  dashboard.innerHTML = '';
  STATE.cells = [];

  TOOLS.forEach((tool, idx) => {
    const cell = document.createElement('div');
    cell.className = `cell robot-${tool.key}`;

    // Create the 3D room structure
    const room = createRoom(tool);
    cell.appendChild(room);

    // Speech bubble
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = 'Initializing...';
    cell.appendChild(bubble);

    // Tooltip
    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.textContent = `${tool.name} — key status`;
    cell.appendChild(tooltip);

    cell.appendChild(room);
    dashboard.appendChild(cell);

    STATE.cells.push({
      cell,
      room,
      bubble,
      monitor: room.querySelector('.monitor'),
      robot: room.querySelector('.robot'),
      face: room.querySelector('.robot .face'),
      mouth: room.querySelector('.robot .mouth'),
      badge: room.querySelector('.robot .badge'),
      idx,
      toolKey: tool.key,
      toolName: tool.name,
      toolColor: tool.color,
    });
  });

  // Pause control overlay per cell
  STATE.cells.forEach(({ cell, bubble }) => {
    const pauseBtn = document.createElement('button');
    pauseBtn.className = 'pause-btn';
    pauseBtn.textContent = 'Pause';
    let paused = false;
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      paused = !paused;
      pauseBtn.textContent = paused ? 'Resume' : 'Pause';
      if (paused) {
        cell.classList.add('paused');
        bubble.textContent = 'Taking a break';
      } else {
        cell.classList.remove('paused');
        bubble.textContent = 'Ready';
      }
    });
    cell.appendChild(pauseBtn);

    const overlay = document.createElement('div');
    overlay.className = 'pause-overlay';
    cell.appendChild(overlay);

    // Click to open side panel
    cell.addEventListener('click', () => {
      // Generate log filename from tool name
      let logPath = `${LOGS_DIR}/${cell.toolName.toLowerCase().replace(/ /g, '-')}.log`;
      // Handle special case for RunwayML (error)
      if (cell.toolKey === 'vidooly2' || cell.toolKey === 'runway') {
        logPath = `${LOGS_DIR}/runwayml.log`;
      }
      openSidePanel(cell.toolName, logPath);
    });
  });

  updateAll();
}

// ---------------------------------------------------------------------------
// Room Builder - Creates 3D isometric office structure
// ---------------------------------------------------------------------------

function createRoom(tool) {
  const room = document.createElement('div');
  room.className = `room robot-${tool.key}`;

  // Floor
  const floor = document.createElement('div');
  floor.className = 'floor';
  room.appendChild(floor);

  // Front wall
  const wallFront = document.createElement('div');
  wallFront.className = 'wall-front';
  room.appendChild(wallFront);

  // Left wall (side)
  const wallLeft = document.createElement('div');
  wallLeft.className = 'wall-left';
  room.appendChild(wallLeft);

  // Ceiling
  const ceiling = document.createElement('div');
  ceiling.className = 'ceiling';
  room.appendChild(ceiling);

  // Create robot avatar inside the room
  const robotEl = createRobot(tool);
  room.appendChild(robotEl);

  // Furniture
  const furniture = createFurniture();
  furniture.forEach(el => room.appendChild(el));

  // Desk
  const desk = createDesk();
  room.appendChild(desk);

  // Monitor
  const monitor = createMonitor();
  room.appendChild(monitor);

  return room;
}

// ---------------------------------------------------------------------------
// Robot Avatar Factory - Pixel-art style
// ---------------------------------------------------------------------------

function createRobot(tool) {
  const robot = document.createElement('div');
  robot.className = `robot robot-${tool.color}`;
  robot.title = tool.name;

  // Create pixel-art head structure
  const head = document.createElement('div');
  head.className = 'head';

  // Body/base
  const body = document.createElement('div');
  body.className = 'body';

  // Face with eyes and mouth
  const face = document.createElement('div');
  face.className = 'face';

  const eyeL = document.createElement('div');
  eyeL.className = 'eye';

  const eyeR = document.createElement('div');
  eyeR.className = 'eye right';

  const mouth = document.createElement('div');
  mouth.className = 'mouth active';

  face.appendChild(eyeL);
  face.appendChild(eyeR);
  face.appendChild(mouth);
  head.appendChild(face);

  robot.appendChild(head);
  robot.appendChild(body);

  // Badge (red overlay when key missing)
  const badge = document.createElement('div');
  badge.className = 'badge';
  badge.title = 'API key missing';
  robot.appendChild(badge);

  return robot;
}

// ---------------------------------------------------------------------------
// Furniture Factory
// ---------------------------------------------------------------------------

function createFurniture() {
  const items = [];
  const positions = ['coffee', 'plant', 'clock'];
  positions.forEach((type) => {
    const el = document.createElement('div');
    el.className = `furniture ${type}`;
    el.setAttribute('data-label', type.charAt(0).toUpperCase());
    items.push(el);
  });
  return items;
}

// ---------------------------------------------------------------------------
// Desk Factory
// ---------------------------------------------------------------------------

function createDesk() {
  const desk = document.createElement('div');
  desk.className = 'desk';
  return desk;
}

// ---------------------------------------------------------------------------
// Monitor Factory
// ---------------------------------------------------------------------------

function createMonitor() {
  const monitor = document.createElement('div');
  monitor.className = 'monitor';
  monitor.textContent = '--';
  return monitor;
}

// ---------------------------------------------------------------------------
// Status update loop (simulated - checks for API keys via localStorage/env)
// ---------------------------------------------------------------------------

async function updateAll() {
  for (const cell of STATE.cells) {
    updateCell(cell);
  }
  // Re-run every 30s to refresh status
  setTimeout(updateAll, 30000);
}

async function updateCell(cell) {
  // 1. Check if API key is present (simulated - defaults to no key for demo)
  const hasKey = checkKeyPresent(cell.toolKey);
  const badge = cell.badge;
  if (hasKey) {
    badge.classList.remove('visible');
  } else {
    badge.classList.add('visible');
  }

  // 2. Set status text
  let statusText = hasKey ? 'Active' : 'Key missing';
  let expression = hasKey ? 'smile' : 'frown';

  // 3. Update UI
  cell.monitor.textContent = statusText;
  cell.bubble.textContent = `${cell.toolName}: ${statusText}`;
  setExpression(cell.face, expression);
}

function checkKeyPresent(toolKey) {
  // In browser context, we simulate missing keys (graceful degradation)
  // Keys would be checked from localStorage, cookie, or env in a real app
  // For demo purposes, all keys are considered missing (red badges will show)

  // Optionally check localStorage for saved key status:
  // const saved = localStorage.getItem(`key_${toolKey}`);
  // if (saved !== null) return saved === 'true';

  return false; // Default: keys missing (graceful degradation)
}

function setExpression(face, type) {
  const mouth = face.querySelector('.mouth');
  if (!mouth) return;
  // Reset classes
  mouth.className = 'mouth active';
  switch (type) {
    case 'laugh':
      mouth.style.borderRadius = '50%';
      mouth.style.width = '14px';
      mouth.style.height = '14px';
      mouth.style.top = '50%';
      mouth.style.left = '50%';
      mouth.style.transform = 'translate(-50%, -50%)';
      break;
    case 'frown':
      mouth.style.borderRadius = '3px';
      mouth.style.width = '12px';
      mouth.style.height = '4px';
      mouth.style.top = '60%';
      mouth.style.left = '50%';
      mouth.style.transform = 'translateX(-50%)';
      // Flip vertically via clip-path not supported in simple CSS; keep as flat frown
      break;
    case 'smirk':
      mouth.style.borderRadius = '3px';
      mouth.style.width = '12px';
      mouth.style.height = '6px';
      mouth.style.top = '50%';
      mouth.style.left = '55%';
      mouth.style.transform = 'translateX(-50%)';
      break;
    case 'smile':
    default:
      mouth.style.borderRadius = '3px';
      mouth.style.width = '12px';
      mouth.style.height = '6px';
      mouth.style.top = '55%';
      mouth.style.left = '50%';
      mouth.style.transform = 'translateX(-50%)';
      break;
  }
}

// ---------------------------------------------------------------------------
// Side panel: click cell to view logs
// ---------------------------------------------------------------------------

let sidePanel = null;

async function openSidePanel(toolName, logPath) {
  if (sidePanel) sidePanel.remove();

  sidePanel = document.createElement('div');
  sidePanel.style.position = 'fixed';
  sidePanel.style.top = '60px';
  sidePanel.style.right = '10px';
  sidePanel.style.width = '300px';
  sidePanel.style.maxHeight = '80vh';
  sidePanel.style.background = 'var(--cell-bg)';
  sidePanel.style.border = '1px solid #ccc';
  sidePanel.style.borderRadius = '8px';
  sidePanel.style.padding = '12px';
  sidePanel.style.zIndex = '10000';
  sidePanel.style.overflowY = 'auto';
  sidePanel.style.boxShadow = '0 4px 12px rgba(0,0,0,0.2)';
  sidePanel.style.fontFamily = 'monospace';

  const header = document.createElement('div');
  header.textContent = toolName;
  header.style.fontWeight = 'bold';
  header.style.marginBottom = '8px';
  sidePanel.appendChild(header);

  const logList = document.createElement('pre');
  logList.textContent = 'Loading logs...';
  logList.style.fontSize = '0.8rem';
  logList.style.whiteSpace = 'pre-wrap';
  logList.style.backgroundColor = '#f9f9f9';
  logList.style.padding = '8px';
  logList.style.borderRadius = '4px';
  sidePanel.appendChild(logList);

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Close';
  closeBtn.style.marginTop = '8px';
  closeBtn.style.padding = '4px 8px';
  closeBtn.style.cursor = 'pointer';
  closeBtn.onclick = () => sidePanel.remove();
  sidePanel.appendChild(closeBtn);

  document.body.appendChild(sidePanel);

  // Fetch log file via HTTP (browser-compatible)
  try {
    const response = await fetch(logPath);
    if (response.ok) {
      const text = await response.text();
      logList.textContent = text;
    } else {
      logList.textContent = `Log file not found at:\n${logPath}\n\nHTTP Status: ${response.status}`;
    }
  } catch (e) {
    logList.textContent = `Logs unavailable: ${e.message}\n\nMake sure the server is running and serving the /${LOGS_DIR} directory.`;
  }
}

// ---------------------------------------------------------------------------
// Theme toggle
// ---------------------------------------------------------------------------

function setupThemeToggle() {
  const themeBtn = document.getElementById('theme-toggle');
  if (!themeBtn) return;

  themeBtn.addEventListener('click', () => {
    STATE.theme = STATE.theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', STATE.theme);
  });
}

// ---------------------------------------------------------------------------
// Snapshot export
// ---------------------------------------------------------------------------

function setupSnapshot() {
  const snapshotBtn = document.getElementById('snapshot-btn');
  if (!snapshotBtn) return;

  snapshotBtn.addEventListener('click', async () => {
    const dashboard = document.getElementById('dashboard');
    if (!dashboard) return;

    // Try to use html2canvas if available, otherwise fallback
    if (window.html2canvas) {
      try {
        const canvas = await window.html2canvas(dashboard, {
          backgroundColor: null,
          scale: 2
        });
        const link = document.createElement('a');
        link.download = 'ai-yta-dashboard.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
        return;
      } catch (e) {
        // Fall through to basic canvas approach
      }
    }

    // Fallback: create a simple snapshot
    const canvas = document.createElement('canvas');
    const rect = dashboard.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext('2d');

    // Fill with background
    const bgColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-light').trim() || '#f5f5f5';
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw cells as colored rectangles with labels
    const cols = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols') || '4');
    const rows = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-rows') || '2');
    const cellWidth = rect.width / cols;
    const cellHeight = rect.height / rows;

    // Color map for fallback
    const colorMap = {
      orange: '#ff9800',
      gray: '#607d8b',
      blue: '#2196f3',
      yellow: '#ffeb3b',
      red: '#f44336',
      cyan: '#00bcd4',
      purple: '#9c27b0',
      pink: '#e91e63',
      green: '#4caf50',
    };

    let cellIndex = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (cellIndex < STATE.cells.length) {
          const { toolColor, toolName } = STATE.cells[cellIndex];
          ctx.fillStyle = colorMap[toolColor] || '#999';
          ctx.fillRect(col * cellWidth + 2, row * cellHeight + 2, cellWidth - 4, cellHeight - 4);
          // Draw tool name
          ctx.fillStyle = '#333';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            toolName,
            col * cellWidth + cellWidth / 2,
            row * cellHeight + cellHeight / 2
          );
        }
        cellIndex++;
      }
    }

    const link = document.createElement('a');
    link.download = 'ai-yta-dashboard.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
}

// ---------------------------------------------------------------------------
// Snapshot button
// ---------------------------------------------------------------------------

function createSnapshotButton() {
  const snapshotBtn = document.createElement('button');
  snapshotBtn.id = 'snapshot-btn';
  snapshotBtn.textContent = 'Snapshot';
  snapshotBtn.style.position = 'fixed';
  snapshotBtn.style.top = '10px';
  snapshotBtn.style.right = '10px';
  snapshotBtn.style.background = 'var(--primary-blue)';
  snapshotBtn.style.color = 'white';
  snapshotBtn.style.border = 'none';
  snapshotBtn.style.padding = '6px 12px';
  snapshotBtn.style.borderRadius = '6px';
  snapshotBtn.style.cursor = 'pointer';
  snapshotBtn.style.fontSize = '0.9rem';
  snapshotBtn.style.zIndex = '1000';
  document.body.appendChild(snapshotBtn);
  return snapshotBtn;
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  render();
  setupThemeToggle();
  const snapshotBtn = createSnapshotButton();
  setupSnapshot();
});