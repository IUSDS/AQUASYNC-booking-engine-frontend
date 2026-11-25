/* Kokomo Yachts — FareHarbor-Style Booking Flows, Items & Embeds */

// Add SVG icons needed by flows, items, and embeds
if (typeof paths !== 'undefined') {
  Object.assign(paths, {
    drag: 'M9 5h.01 M9 12h.01 M9 19h.01 M15 5h.01 M15 12h.01 M15 19h.01',
    pencil: 'M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
    code: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
    copy: 'M8 4v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.242a2 2 0 0 0-.602-1.43L16.083 2.57A2 2 0 0 0 14.685 2H10a2 2 0 0 0-2 2z M16 18v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2',
    external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3',
    link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71 M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    sidebar: 'M3 3h18v18H3z M9 3v18',
    box: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12',
    qr: 'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M14 14h2v2h-2z M18 14h3v3h-3z M14 18h3v3h-3z M19 19h2v2h-2z M5 5h2v2H5z M17 5h2v2h-2z M5 17h2v2H5z',
    trash: 'M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M10 11v6 M14 11v6'
  });
}

// -------------------------------------------------------------
// 1. ITEMS CATALOG (SS 6)
// One item = yacht + tour type (e.g. "Ocean Rode | 35' Aviara | Half Day Charter")
// -------------------------------------------------------------
let catalogItems = [
  {
    id: 'item-1',
    title: "Ocean Rode | 35' Aviara Luxury Day Yacht | Half Day Charter",
    yacht: "35' Aviara - Ocean Rode",
    tour: "Half Day Charter",
    headline: "4 Hour Private Charter",
    price: 1199,
    duration: 240,
    durationLabel: "4 hours",
    capacity: 12,
    image: "images/sea-breeze-v2.jpg",
    description: "Cruise Sarasota Bay aboard our 35' Aviara Luxury Day Yacht with an experienced captain and premium amenities.",
    status: "Active",
    tags: ["Half Day", "Sarasota", "Private"]
  },
  {
    id: 'item-2',
    title: "Ocean Rode | 35' Aviara Luxury Day Yacht | 3 Hour Charter",
    yacht: "35' Aviara - Ocean Rode",
    tour: "3 Hour Charter",
    headline: "3 Hour Private Charter",
    price: 899,
    duration: 180,
    durationLabel: "3 hours",
    capacity: 12,
    image: "images/sea-breeze-v2.jpg",
    description: "A perfect 3-hour cruise along the coastal waters of Sarasota.",
    status: "Active",
    tags: ["3 Hour", "Sarasota", "Private"]
  },
  {
    id: 'item-3',
    title: "Ocean Rode | 35' Aviara Luxury Day Yacht | Sunset Charter",
    yacht: "35' Aviara - Ocean Rode",
    tour: "Sunset Charter",
    headline: "2 Hour Sunset Charter",
    price: 999,
    duration: 120,
    durationLabel: "2 hours",
    capacity: 12,
    image: "images/sunset-sailing.jpg",
    description: "Golden hour over the Gulf of Mexico aboard the luxury Aviara.",
    status: "Active",
    tags: ["Sunset", "Sarasota", "Private"]
  },
  {
    id: 'item-4',
    title: "Miraculous | 38' Pardo Luxury Yacht | Full Day Charter",
    yacht: "38' Pardo - Miraculous",
    tour: "Full Day Charter",
    headline: "6 or 8 Hour Private Charter",
    price: 2850,
    duration: 480,
    durationLabel: "6 or 8 hours",
    capacity: 12,
    image: "images/motor-yacht.jpg",
    description: "Italian styling meets pure luxury. Full-day private charter with custom itinerary.",
    status: "Active",
    tags: ["Full Day", "Sarasota", "Private"]
  },
  {
    id: 'item-5',
    title: "Miraculous | 38' Pardo Luxury Yacht | Half Day Charter",
    yacht: "38' Pardo - Miraculous",
    tour: "Half Day Charter",
    headline: "4 Hour Private Charter",
    price: 1995,
    duration: 240,
    durationLabel: "4 hours",
    capacity: 12,
    image: "images/motor-yacht.jpg",
    description: "Half-day luxury charter aboard the 38' Pardo. Spacious sundeck and walkaround deck.",
    status: "Active",
    tags: ["Half Day", "Sarasota", "Private"]
  },
  {
    id: 'item-6',
    title: "Miraculous | 38' Pardo Luxury Yacht | Sunset Charter",
    yacht: "38' Pardo - Miraculous",
    tour: "Sunset Charter",
    headline: "3 or 4 Hour Private Sunset Charter",
    price: 1495,
    duration: 180,
    durationLabel: "3 or 4 hours",
    capacity: 12,
    image: "images/sunset-sailing.jpg",
    description: "Spectacular Sarasota sunset cruise with captain and mate.",
    status: "Active",
    tags: ["Sunset", "Sarasota", "Private"]
  },
  {
    id: 'item-7',
    title: "Boundless | 40' Fountaine Pajot Luxury Sailing Catamaran | Full Day Charter",
    yacht: "40' Fountaine Pajot - Boundless",
    tour: "Full Day Charter",
    headline: "8 Hour Private Charter",
    price: 2600,
    duration: 480,
    durationLabel: "8 hours",
    capacity: 12,
    image: "images/catamaran.jpg",
    description: "Luxurious sailing catamaran with expansive foredeck trampolines and shaded cockpit.",
    status: "Active",
    tags: ["Full Day", "Catamaran", "Private"]
  },
  {
    id: 'item-8',
    title: "Boundless | 40' Fountaine Pajot Luxury Sailing Catamaran | Half Day Charter",
    yacht: "40' Fountaine Pajot - Boundless",
    tour: "Half Day Charter",
    headline: "4 Hour Private Charter",
    price: 1750,
    duration: 240,
    durationLabel: "4 hours",
    capacity: 12,
    image: "images/catamaran.jpg",
    description: "4-hour sailing experience on the bay with calm waters and sea life viewing.",
    status: "Active",
    tags: ["Half Day", "Catamaran", "Private"]
  },
  {
    id: 'item-9',
    title: "Top Shelf | 38' Sea Ray Luxury Day Yacht | 8 Hour Charter",
    yacht: "38' Sea Ray - Top Shelf",
    tour: "8 Hour Charter",
    headline: "8 Hour Private Charter",
    price: 2400,
    duration: 480,
    durationLabel: "8 hours",
    capacity: 12,
    image: "images/azure-v2.jpg",
    description: "Premium day yacht equipped with luxury sound, hydraulic swim platform, and water toys.",
    status: "Active",
    tags: ["8 Hour", "Sea Ray", "Private"]
  },
  {
    id: 'item-10',
    title: "Serenity | 65' Lagoon Luxury Catamaran | Private Half-Day Charter",
    yacht: "Serenity (65' Lagoon)",
    tour: "Private half-day charter",
    headline: "4 Hour Private Charter",
    price: 2400,
    duration: 240,
    durationLabel: "4 hours",
    capacity: 22,
    image: "images/serenity-v2.jpg",
    description: "Flagship luxury catamaran. Ample seating, flybridge, air conditioning, and swim ladder.",
    status: "Active",
    tags: ["Catamaran", "Flagship"]
  },
  {
    id: 'item-11',
    title: "Sea Breeze | 54' Pardo Luxury Yacht | Coastal Escape",
    yacht: "Sea Breeze (54' Pardo)",
    tour: "Coastal escape",
    headline: "4 Hour Private Charter",
    price: 1850,
    duration: 240,
    durationLabel: "4 hours",
    capacity: 12,
    image: "images/sea-breeze-v2.jpg",
    description: "High-performance motor yacht for rapid cruising, sandbar stops, and secluded cove anchoring.",
    status: "Active",
    tags: ["Motor Yacht", "Coastal"]
  },
  {
    id: 'item-12',
    title: "Wanderlust | 42' Bali Sailing Catamaran | Sunset Sailing",
    yacht: "Wanderlust (42' Bali)",
    tour: "Sunset sailing",
    headline: "2 Hour Private Charter",
    price: 1600,
    duration: 120,
    durationLabel: "2 hours",
    capacity: 12,
    image: "images/wanderlust-v2.jpg",
    description: "Solid forward cockpit and tilting garage door salon for unmatched open-air enjoyment.",
    status: "Active",
    tags: ["Sunset", "Sailing"]
  }
];

// -------------------------------------------------------------
// 2. BOOKING FLOWS (SS 1–5)
// Reference: FareHarbor Kokomo Account screenshot 1
// -------------------------------------------------------------
let bookingFlows = [
  {
    id: '1105855',
    name: 'Default Booking Flow',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-1', 'item-2', 'item-3', 'item-4', 'item-5', 'item-6', 'item-7', 'item-8', 'item-9', 'item-10', 'item-11', 'item-12'] },
      { type: 'flow', flowId: '1136590' },
      { type: 'flow', flowId: '1136593' },
      { type: 'flow', flowId: '1136597' },
      { type: 'link', title: 'Private Event Inquiries', url: 'https://kokomoyachts.com/private-events' }
    ]
  },
  {
    id: '1136496',
    name: 'Memory Maker Only',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-10', 'item-11', 'item-12'] }
    ]
  },
  {
    id: '1136502',
    name: 'Top Shelf Only',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-9'] },
      { type: 'link', title: 'Top Shelf VIP Amenities', url: 'https://kokomoyachts.com/amenities' },
      { type: 'flow', flowId: '1141185' },
      { type: 'items', itemIds: ['item-1'] }
    ]
  },
  {
    id: '1136590',
    name: 'Half Day',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-1', 'item-5', 'item-8', 'item-10'] }
    ]
  },
  {
    id: '1136593',
    name: 'Full Day',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-4', 'item-7', 'item-9'] }
    ]
  },
  {
    id: '1136597',
    name: 'Sunset',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-3', 'item-6', 'item-12'] }
    ]
  },
  {
    id: '1141185',
    name: 'Full Day (6HR)',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-4'] },
      { type: 'link', title: 'Custom 6-Hour Route', url: 'https://kokomoyachts.com/itinerary' }
    ]
  },
  {
    id: '1220332',
    name: 'Duration',
    includeCalendar: true,
    blocks: [
      { type: 'flow', flowId: '1136590' },
      { type: 'flow', flowId: '1136593' },
      { type: 'flow', flowId: '1136597' },
      { type: 'flow', flowId: '1141185' }
    ]
  },
  {
    id: '1234786',
    name: 'St. Petersburg',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-11', 'item-4', 'item-5'] }
    ]
  },
  {
    id: '1238325',
    name: 'Sarasota',
    includeCalendar: true,
    blocks: [
      { type: 'items', itemIds: ['item-1', 'item-2', 'item-3', 'item-7', 'item-8', 'item-9', 'item-10', 'item-12'] }
    ]
  },
  {
    id: '1257684',
    name: 'Kokomo Yacht Club',
    includeCalendar: false,
    blocks: [
      { type: 'items', itemIds: ['item-1', 'item-4', 'item-7', 'item-10'] }
    ]
  }
];

// Helper to count total blocks in a flow
function flowBlockCount(flow) {
  let count = 0;
  for (const b of (flow.blocks || [])) {
    if (b.type === 'items') {
      count += (b.itemIds ? b.itemIds.length : 1);
    } else {
      count += 1;
    }
  }
  return Math.max(flow.blocks ? flow.blocks.length : 1, count);
}

// -------------------------------------------------------------
// 3. BOOK BUTTONS & EMBEDS (SS 7)
// Standalone code generator state
// -------------------------------------------------------------
let embedGenState = {
  widgetType: 'button', // 'button' | 'grid' | 'calendar'
  targetType: 'flow',   // 'flow' | 'item' | 'availability'
  targetId: '1105855',  // ID of selected flow, item, or departure slot
  buttonLabel: 'Book online now!',
  buttonStyle: 'fh-button-flat-blue fh-shape-round',
  includeDetails: true,
  startOnCalendar: false,
  language: 'en',
  activeCodeTab: 'html' // 'html' | 'link' | 'js' | 'wp' | 'qr'
};

// Flow builder dropdown popover active states
let flowBuilderState = {
  activeFlowId: '1105855',
  addBlockMenuOpen: false,
  addBlockType: 'items',
  reorderDrawerOpen: false,
  embedMenuOpen: false,
  embedTab: 'button', // 'button' | 'grid' | 'calendar'
  embedCodeTab: 'html',
  embedLabel: 'Book online now!',
  embedIncludeDetails: true
};

// -------------------------------------------------------------
// FLOWS MANAGEMENT FUNCTIONS (Reorder, New, Edit, Delete)
// -------------------------------------------------------------

function reorderFlow(fromIndex, toIndex) {
  if (fromIndex < 0 || fromIndex >= bookingFlows.length || toIndex < 0 || toIndex >= bookingFlows.length) return;
  const [moved] = bookingFlows.splice(fromIndex, 1);
  bookingFlows.splice(toIndex, 0, moved);
  if (typeof toast === 'function') {
    toast(`Default flow is now: ${bookingFlows[0].name}`);
  }
  render();
}

let draggedFlowIndex = null;
function handleFlowDragStart(e, index) {
  draggedFlowIndex = index;
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('dragging');
}
function handleFlowDragEnd(e) {
  draggedFlowIndex = null;
  document.querySelectorAll('.flows-table tr').forEach(tr => {
    tr.classList.remove('dragging', 'drag-over');
  });
}
function handleFlowDragOver(e, index) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}
function handleFlowDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}
function handleFlowDrop(e, targetIndex) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if (draggedFlowIndex !== null && draggedFlowIndex !== targetIndex) {
    reorderFlow(draggedFlowIndex, targetIndex);
  }
}

// -------------------------------------------------------------
// FLOWS LIST PAGE (SS 1)
// -------------------------------------------------------------
function flowsPage(underSettings = false) {
  const tableRows = bookingFlows.map((flow, index) => {
    const isDefault = index === 0;
    const blocksCount = flowBlockCount(flow);
    return `
      <tr draggable="true" 
          ondragstart="handleFlowDragStart(event, ${index})" 
          ondragend="handleFlowDragEnd(event)"
          ondragover="handleFlowDragOver(event, ${index})"
          ondragleave="handleFlowDragLeave(event)"
          ondrop="handleFlowDrop(event, ${index})">
        <td class="flow-drag-cell">
          <span class="flow-drag-handle" title="Drag to reorder">⋮⋮</span>
          <span class="flow-reorder-btns">
            ${index > 0 ? `<button class="flow-reorder-btn" title="Move Up" onclick="reorderFlow(${index}, ${index - 1})">▲</button>` : ''}
            ${index < bookingFlows.length - 1 ? `<button class="flow-reorder-btn" title="Move Down" onclick="reorderFlow(${index}, ${index + 1})">▼</button>` : ''}
          </span>
        </td>
        <td>
          <a class="flow-id-link" href="#flow/${flow.id}">${E(flow.id)}</a>
        </td>
        <td>
          <div class="flow-name-cell">
            ${isDefault ? `<span class="flow-default-badge">Default</span>` : ''}
            <a href="#flow/${flow.id}" style="color:var(--ink);font-weight:600;text-decoration:none">${E(flow.name)}</a>
          </div>
        </td>
        <td style="color:#64748b">${blocksCount}</td>
        <td>
          <button class="flow-edit-btn" onclick="location.hash='flow/${flow.id}'" title="Edit flow">
            ${icon('pencil')}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  const content = `
    <div class="heading">
      <div>
        <p class="eyebrow">ONLINE BOOKING CONFIGURATION</p>
        <h1>Booking Flows</h1>
        <p class="sub">Group and organize items for online booking. <a href="https://fareharbor.com/help/" target="_blank" class="text-link" style="display:inline-flex;margin-left:4px">Learn more about booking flows ${icon('arrow')}</a></p>
      </div>
      <div class="actions">
        <button class="btn primary" onclick="showNewFlowModal()">
          ${icon('plus')} New flow
        </button>
      </div>
    </div>

    <div class="notice" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px">
      <span>To change your default flow, drag it to the top of the list or use the arrows.</span>
      <span style="font-weight:600;color:var(--ink)">Default: <strong>${E(bookingFlows[0]?.name || 'None')}</strong></span>
    </div>

    <div class="flows-table-wrap">
      <table class="flows-table">
        <thead>
          <tr>
            <th style="width:60px"></th>
            <th style="width:130px">ID</th>
            <th>Name</th>
            <th style="width:120px"># Blocks</th>
            <th style="width:70px"></th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
  `;

  if (underSettings) {
    main.innerHTML = heading('Settings', 'Company defaults, tenant branding, booking flows, and embeds.', false) +
      tabs('settings', ['Company', 'Booking Flows', 'Book Buttons & Embeds', 'Branding', 'Domain & email', 'Staff & roles', 'API keys', 'Plan & modules'], 'Booking Flows') +
      `<div style="margin-top:20px">${content}</div>`;
  } else {
    main.innerHTML = content;
  }
}

// -------------------------------------------------------------
// NEW FLOW MODAL / SCREEN (SS 3)
// -------------------------------------------------------------
function showNewFlowModal() {
  showModal('New flow', `
    <div style="margin-bottom:16px">
      <p class="sub">Set a name for this booking flow. You can add items, nested flows, or external links afterwards.</p>
    </div>
    <form id="new-flow-form" onsubmit="event.preventDefault();submitNewFlow()">
      <div style="display:flex;flex-direction:column;gap:16px">
        <label>
          <strong>Name *</strong>
          <input type="text" id="new-flow-name" required placeholder="e.g. Sunset Charters, Top Shelf Only..." maxlength="80" style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label class="field-check" style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:6px;margin:0">
          <input type="checkbox" id="new-flow-calendar" checked>
          <span>Include calendar</span>
        </label>
      </div>
    </form>
  `, `
    <button class="btn" onclick="modal.close()">Cancel</button>
    <button class="btn primary" onclick="submitNewFlow()">Create</button>
  `);
}

function submitNewFlow() {
  const nameInput = document.getElementById('new-flow-name');
  if (!nameInput || !nameInput.value.trim()) {
    if (typeof toast === 'function') toast('Please enter a flow name.');
    return;
  }
  const name = nameInput.value.trim();
  const includeCalendar = document.getElementById('new-flow-calendar')?.checked ?? true;
  const newId = String(Math.floor(1000000 + Math.random() * 9000000));
  
  const newFlow = {
    id: newId,
    name: name,
    includeCalendar: includeCalendar,
    blocks: [
      { type: 'items', itemIds: ['item-1', 'item-4', 'item-5'] }
    ]
  };
  
  bookingFlows.push(newFlow);
  modal.close();
  if (typeof toast === 'function') toast(`Flow "${name}" created.`);
  location.hash = `flow/${newId}`;
}

// -------------------------------------------------------------
// FLOW BUILDER PAGE (SS 2, 4, 5)
// -------------------------------------------------------------
function flowBuilderPage(flowId) {
  const flow = bookingFlows.find(f => f.id === flowId) || bookingFlows[0];
  flowBuilderState.activeFlowId = flow.id;

  // Gather items to show in the live preview
  let previewItems = [];
  (flow.blocks || []).forEach(b => {
    if (b.type === 'items' && b.itemIds) {
      b.itemIds.forEach(id => {
        const itm = catalogItems.find(i => i.id === id);
        if (itm && !previewItems.some(p => p.id === itm.id)) {
          previewItems.push(itm);
        }
      });
    }
  });
  if (!previewItems.length) {
    previewItems = catalogItems.slice(0, 3);
  }

  // Generate code snippet for flow's embed popover
  const currentSnippet = generateCodeSnippet(
    flowBuilderState.embedTab,
    'flow',
    flow.id,
    flowBuilderState.embedLabel,
    flowBuilderState.embedCodeTab,
    flowBuilderState.embedIncludeDetails
  );

  const previewCardsHtml = previewItems.map(item => `
    <article class="flow-item-card">
      <div class="flow-card-image-wrap">
        <img src="${E(item.image)}" alt="${E(item.title)}" loading="lazy">
        <span class="flow-card-badge">${E(item.tour)}</span>
      </div>
      <div class="flow-card-body">
        <h3 class="flow-card-title">${E(item.title)}</h3>
        <p class="flow-card-subtitle">
          From <strong>$${item.price.toLocaleString()}</strong> | ${E(item.headline || item.durationLabel)}
        </p>
        <div class="flow-card-footer">
          <button class="flow-select-date-btn" onclick="openBookingPopup('${item.id}', '2026-09-11')">
            Select date
          </button>
        </div>
      </div>
    </article>
  `).join('');

  main.innerHTML = `
    <div class="flow-builder-header">
      <a href="#flows" class="flow-back-link">
        ${icon('arrow')} Booking Flows
      </a>
      <div class="flow-title-row">
        <div class="flow-title-wrap">
          <h1>${E(flow.name)}</h1>
          <button class="btn small" onclick="openFlowPageSettings('${flow.id}')" title="Edit flow settings">
            ${icon('pencil')} Settings
          </button>
        </div>
        <div class="flow-toolbar-right">
          <!-- Book Buttons & Embeds Dropdown Button -->
          <div class="flow-dropdown-wrap">
            <button class="btn" onclick="toggleFlowEmbedMenu('${flow.id}')">
              ${icon('code')} Book Buttons &amp; Embeds ▾
            </button>
            <div id="flow-embed-dropdown" class="flow-dropdown-menu align-right flow-embed-popover ${flowBuilderState.embedMenuOpen ? 'open' : ''}">
              <div class="flow-embed-tabs">
                <button class="flow-embed-tab ${flowBuilderState.embedTab === 'button' ? 'active' : ''}" onclick="setFlowEmbedTab('button')">Book button</button>
                <button class="flow-embed-tab ${flowBuilderState.embedTab === 'grid' ? 'active' : ''}" onclick="setFlowEmbedTab('grid')">Embedded Grid</button>
                <button class="flow-embed-tab ${flowBuilderState.embedTab === 'calendar' ? 'active' : ''}" onclick="setFlowEmbedTab('calendar')">Calendar</button>
              </div>
              <h4 class="flow-embed-subtitle">Link directly to this flow page</h4>
              <p class="flow-embed-desc">Copy the code below and paste it onto your page.</p>
              
              <div class="flow-code-types">
                <span class="flow-code-type-link ${flowBuilderState.embedCodeTab === 'html' ? 'active' : ''}" onclick="setFlowEmbedCodeTab('html')">Simple HTML</span>
                <span class="flow-code-type-link ${flowBuilderState.embedCodeTab === 'link' ? 'active' : ''}" onclick="setFlowEmbedCodeTab('link')">Link</span>
                <span class="flow-code-type-link ${flowBuilderState.embedCodeTab === 'js' ? 'active' : ''}" onclick="setFlowEmbedCodeTab('js')">JavaScript</span>
                <span class="flow-code-type-link ${flowBuilderState.embedCodeTab === 'wp' ? 'active' : ''}" onclick="setFlowEmbedCodeTab('wp')">WordPress shortcode</span>
                <span class="flow-code-type-link ${flowBuilderState.embedCodeTab === 'qr' ? 'active' : ''}" onclick="setFlowEmbedCodeTab('qr')">QR Code</span>
              </div>

              ${flowBuilderState.embedCodeTab === 'qr' ? `
                <div class="qr-preview-box">
                  <div id="flow-qr-container">${renderInlineQrSvg(`https://kokomoyachts.com/book/?flow=${flow.id}`)}</div>
                  <button class="flow-copy-btn" onclick="copyFlowEmbedSnippet()">Copy link URL</button>
                </div>
              ` : `
                <textarea id="flow-embed-snippet-text" class="flow-code-box" readonly>${E(currentSnippet)}</textarea>
                <button class="flow-copy-btn" onclick="copyFlowEmbedSnippet()">
                  ${icon('copy')} Copy code
                </button>
              `}

              ${flowBuilderState.embedTab === 'button' ? `
                <div class="flow-embed-field">
                  <label>Label</label>
                  <input type="text" id="flow-embed-label-input" value="${E(flowBuilderState.embedLabel)}" oninput="updateFlowEmbedLabel(this.value)">
                </div>
              ` : ''}

              <label class="flow-embed-check">
                <input type="checkbox" ${flowBuilderState.embedIncludeDetails ? 'checked' : ''} onchange="toggleFlowEmbedDetails(this.checked)">
                Include item description and images
              </label>

              <details style="margin-top:10px;font-size:12px;color:#64748b">
                <summary style="cursor:pointer;font-weight:600;color:var(--ink)">▸ Advanced settings</summary>
                <div style="padding:10px 0;display:flex;flex-direction:column;gap:8px">
                  <label>Language
                    <select style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:4px">
                      <option>English (US)</option>
                      <option>Español</option>
                      <option>Français</option>
                      <option>Deutsch</option>
                    </select>
                  </label>
                  <label>
                    <input type="checkbox"> Auto-resize iframe height
                  </label>
                </div>
              </details>

              <a href="#embed-generator" class="flow-embed-more" onclick="presetEmbedGen('flow', '${flow.id}')">
                More options »
              </a>
            </div>
          </div>
        </div>
      </div>

      <!-- Action bar with + Add and Reorder -->
      <div class="flow-builder-toolbar">
        <div class="flow-toolbar-left">
          <!-- + Add Block Dropdown -->
          <div class="flow-dropdown-wrap">
            <button class="btn" onclick="toggleAddBlockMenu()">
              ${icon('plus')} Add ▾
            </button>
            <div id="flow-add-menu" class="flow-dropdown-menu ${flowBuilderState.addBlockMenuOpen ? 'open' : ''}">
              <div class="flow-menu-title">Block type</div>
              <select class="flow-type-select" onchange="setAddBlockType(this.value)">
                <option value="items" ${flowBuilderState.addBlockType === 'items' ? 'selected' : ''}>Items</option>
                <option value="flow" ${flowBuilderState.addBlockType === 'flow' ? 'selected' : ''}>Flow page</option>
                <option value="link" ${flowBuilderState.addBlockType === 'link' ? 'selected' : ''}>External link</option>
              </select>

              ${flowBuilderState.addBlockType === 'items' ? `
                <div class="flow-items-checklist">
                  ${catalogItems.map(item => `
                    <label class="flow-item-check-row">
                      <input type="checkbox" name="selected_items_to_add" value="${item.id}">
                      <div class="flow-item-check-info">
                        <strong>${E(item.title)}</strong>
                        <span>From $${item.price.toLocaleString()} · ${E(item.yacht)}</span>
                      </div>
                    </label>
                  `).join('')}
                </div>
                <button class="flow-add-btn" onclick="submitAddItemsToFlow('${flow.id}')">
                  Add items
                </button>
              ` : flowBuilderState.addBlockType === 'flow' ? `
                <div style="margin-bottom:12px">
                  <label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Select existing flow to nest</label>
                  <select id="nested-flow-select" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px">
                    ${bookingFlows.filter(f => f.id !== flow.id).map(f => `<option value="${f.id}">${E(f.name)} (#${f.id})</option>`).join('')}
                  </select>
                </div>
                <button class="flow-add-btn" onclick="submitAddFlowPage('${flow.id}')">
                  Add flow page
                </button>
              ` : `
                <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px">
                  <label style="font-size:12px;color:#64748b">
                    Title
                    <input type="text" id="external-link-title" placeholder="e.g. VIP Concierge" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px">
                  </label>
                  <label style="font-size:12px;color:#64748b">
                    URL
                    <input type="url" id="external-link-url" placeholder="https://example.com" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px">
                  </label>
                </div>
                <button class="flow-add-btn" onclick="submitAddExternalLink('${flow.id}')">
                  Add link
                </button>
              `}
            </div>
          </div>

          <!-- Reorder Blocks Button -->
          <button class="btn" onclick="openBlocksReorderModal('${flow.id}')">
            ${icon('drag')} Reorder blocks ▾
          </button>
        </div>
      </div>

      <!-- Blocks summary / chip bar -->
      <div class="flow-blocks-summary">
        <div style="font-size:13px;font-weight:600;color:var(--ink)">
          ${flow.blocks?.length || 0} block(s) configured in this flow:
        </div>
        <div class="flow-blocks-chips">
          ${(flow.blocks || []).map((b, i) => `
            <div class="flow-block-chip">
              <strong>${b.type === 'items' ? `Items (${b.itemIds?.length || 0})` : b.type === 'flow' ? `Flow: ${bookingFlows.find(f => f.id === b.flowId)?.name || b.flowId}` : `Link: ${b.title || b.url}`}</strong>
              <button onclick="removeBlockFromFlow('${flow.id}', ${i})" title="Remove block">✕</button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <!-- Live Customer Preview Section (SS 2 & 4) -->
    <div class="flow-preview-shell">
      <div class="flow-preview-header">
        <div>
          <span style="font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:1px">LIVE CUSTOMER PREVIEW</span>
          <h2>Kokomo Yachts</h2>
        </div>
        <div class="flow-date-search">
          <input type="text" value="Sep 11, 2026" readonly aria-label="Search by date">
          <button type="button" aria-label="Search by date" onclick="openBookingPopup('${previewItems[0]?.id || 'item-1'}', '2026-09-11')">
            ${icon('calendar')}
          </button>
        </div>
      </div>

      <div class="flow-cards-grid">
        ${previewCardsHtml}
      </div>
    </div>
  `;
}

function toggleFlowEmbedMenu(flowId) {
  flowBuilderState.embedMenuOpen = !flowBuilderState.embedMenuOpen;
  flowBuilderState.addBlockMenuOpen = false;
  flowBuilderPage(flowId);
}
function setFlowEmbedTab(tab) {
  flowBuilderState.embedTab = tab;
  flowBuilderPage(flowBuilderState.activeFlowId);
}
function setFlowEmbedCodeTab(tab) {
  flowBuilderState.embedCodeTab = tab;
  flowBuilderPage(flowBuilderState.activeFlowId);
}
function updateFlowEmbedLabel(val) {
  flowBuilderState.embedLabel = val;
  const textarea = document.getElementById('flow-embed-snippet-text');
  if (textarea) {
    textarea.value = generateCodeSnippet(
      flowBuilderState.embedTab,
      'flow',
      flowBuilderState.activeFlowId,
      val,
      flowBuilderState.embedCodeTab,
      flowBuilderState.embedIncludeDetails
    );
  }
}
function toggleFlowEmbedDetails(checked) {
  flowBuilderState.embedIncludeDetails = checked;
  flowBuilderPage(flowBuilderState.activeFlowId);
}
function copyFlowEmbedSnippet() {
  const textarea = document.getElementById('flow-embed-snippet-text');
  const textToCopy = textarea ? textarea.value : `https://kokomoyachts.com/book/?flow=${flowBuilderState.activeFlowId}`;
  copyTextToClipboard(textToCopy);
  if (typeof toast === 'function') toast('Copied embed code to clipboard!');
}

function toggleAddBlockMenu() {
  flowBuilderState.addBlockMenuOpen = !flowBuilderState.addBlockMenuOpen;
  flowBuilderState.embedMenuOpen = false;
  flowBuilderPage(flowBuilderState.activeFlowId);
}
function setAddBlockType(type) {
  flowBuilderState.addBlockType = type;
  flowBuilderPage(flowBuilderState.activeFlowId);
}

function submitAddItemsToFlow(flowId) {
  const checkboxes = document.querySelectorAll('input[name="selected_items_to_add"]:checked');
  const selectedIds = Array.from(checkboxes).map(cb => cb.value);
  if (!selectedIds.length) {
    if (typeof toast === 'function') toast('Select at least one item to add.');
    return;
  }
  const flow = bookingFlows.find(f => f.id === flowId);
  if (flow) {
    flow.blocks = flow.blocks || [];
    flow.blocks.push({
      type: 'items',
      itemIds: selectedIds
    });
    if (typeof toast === 'function') toast(`Added ${selectedIds.length} item(s) to flow.`);
  }
  flowBuilderState.addBlockMenuOpen = false;
  flowBuilderPage(flowId);
}

function submitAddFlowPage(flowId) {
  const targetSelect = document.getElementById('nested-flow-select');
  if (!targetSelect) return;
  const targetId = targetSelect.value;
  const flow = bookingFlows.find(f => f.id === flowId);
  if (flow) {
    flow.blocks = flow.blocks || [];
    flow.blocks.push({
      type: 'flow',
      flowId: targetId
    });
    if (typeof toast === 'function') toast('Nested flow page block added.');
  }
  flowBuilderState.addBlockMenuOpen = false;
  flowBuilderPage(flowId);
}

function submitAddExternalLink(flowId) {
  const title = document.getElementById('external-link-title')?.value.trim() || 'More Info';
  const url = document.getElementById('external-link-url')?.value.trim() || 'https://kokomoyachts.com';
  const flow = bookingFlows.find(f => f.id === flowId);
  if (flow) {
    flow.blocks = flow.blocks || [];
    flow.blocks.push({
      type: 'link',
      title: title,
      url: url
    });
    if (typeof toast === 'function') toast('External link block added.');
  }
  flowBuilderState.addBlockMenuOpen = false;
  flowBuilderPage(flowId);
}

function removeBlockFromFlow(flowId, blockIndex) {
  const flow = bookingFlows.find(f => f.id === flowId);
  if (flow && flow.blocks) {
    flow.blocks.splice(blockIndex, 1);
    if (typeof toast === 'function') toast('Block removed.');
    flowBuilderPage(flowId);
  }
}

function openBlocksReorderModal(flowId) {
  const flow = bookingFlows.find(f => f.id === flowId);
  if (!flow || !flow.blocks || !flow.blocks.length) {
    if (typeof toast === 'function') toast('No blocks to reorder yet.');
    return;
  }
  const blocksList = flow.blocks.map((b, i) => {
    const desc = b.type === 'items' ? `Items (${b.itemIds?.length || 0})` : b.type === 'flow' ? `Flow: ${bookingFlows.find(f => f.id === b.flowId)?.name || b.flowId}` : `Link: ${b.title || b.url}`;
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:8px">
        <span><strong>Block ${i + 1}:</strong> ${E(desc)}</span>
        <div style="display:flex;gap:6px">
          ${i > 0 ? `<button class="btn small" onclick="reorderFlowBlock('${flowId}', ${i}, ${i - 1})">▲ Move up</button>` : ''}
          ${i < flow.blocks.length - 1 ? `<button class="btn small" onclick="reorderFlowBlock('${flowId}', ${i}, ${i + 1})">▼ Move down</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  showModal('Reorder flow blocks', `
    <p class="sub">Reorder the blocks on this flow page to adjust what customers see first.</p>
    <div style="margin-top:16px">${blocksList}</div>
  `, `
    <button class="btn primary" onclick="modal.close()">Done</button>
  `);
}

function reorderFlowBlock(flowId, fromIdx, toIdx) {
  const flow = bookingFlows.find(f => f.id === flowId);
  if (flow && flow.blocks) {
    const [b] = flow.blocks.splice(fromIdx, 1);
    flow.blocks.splice(toIdx, 0, b);
    modal.close();
    openBlocksReorderModal(flowId);
    flowBuilderPage(flowId);
  }
}

function openFlowPageSettings(flowId) {
  const flow = bookingFlows.find(f => f.id === flowId);
  if (!flow) return;
  showModal('Page Settings', `
    <div style="display:flex;flex-direction:column;gap:16px">
      <label>
        <strong>Flow name *</strong>
        <input type="text" id="edit-flow-name" value="${E(flow.name)}" style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px">
      </label>
      <label class="field-check" style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:6px">
        <input type="checkbox" id="edit-flow-calendar" ${flow.includeCalendar ? 'checked' : ''}>
        <span>Include calendar (date search bar)</span>
      </label>
      <label>
        <strong>Banner text (optional)</strong>
        <input type="text" id="edit-flow-banner" value="${E(flow.banner || '')}" placeholder="e.g. Free champagne with sunset cruises!" style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px">
      </label>
    </div>
  `, `
    <button class="btn" onclick="modal.close()">Cancel</button>
    <button class="btn primary" onclick="saveFlowPageSettings('${flow.id}')">Save settings</button>
  `);
}

function saveFlowPageSettings(flowId) {
  const flow = bookingFlows.find(f => f.id === flowId);
  if (!flow) return;
  const name = document.getElementById('edit-flow-name')?.value.trim();
  if (name) flow.name = name;
  flow.includeCalendar = document.getElementById('edit-flow-calendar')?.checked ?? true;
  flow.banner = document.getElementById('edit-flow-banner')?.value.trim() || '';
  modal.close();
  if (typeof toast === 'function') toast('Flow settings updated.');
  flowBuilderPage(flowId);
}

// -------------------------------------------------------------
// ITEMS CATALOG PAGE (SS 6)
// Catalog of everything bookable. One item = tour type + yacht
// -------------------------------------------------------------
let itemsFilterQuery = '';
let itemsFilterYacht = 'All';

function itemsPage() {
  const filtered = catalogItems.filter(item => {
    const matchesSearch = !itemsFilterQuery || 
      `${item.title} ${item.yacht} ${item.tour} ${item.tags?.join(' ')}`.toLowerCase().includes(itemsFilterQuery.toLowerCase());
    const matchesYacht = itemsFilterYacht === 'All' || item.yacht.includes(itemsFilterYacht);
    return matchesSearch && matchesYacht;
  });

  const cardsHtml = filtered.map(item => `
    <article class="item-catalog-card">
      <div class="item-card-image">
        <img src="${E(item.image)}" alt="${E(item.title)}" loading="lazy">
        <span class="flow-card-badge">${E(item.status || 'Active')}</span>
      </div>
      <div class="item-card-body">
        <h3>${E(item.title)}</h3>
        <p class="item-card-yacht-tour">
          <strong>${E(item.yacht)}</strong> · ${E(item.tour)}<br>
          <small>${E(item.durationLabel || `${item.duration / 60} hours`)} · Up to ${item.capacity} guests</small>
        </p>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px">
          ${(item.tags || []).map(t => `<span class="badge neutral" style="font-size:10px">${E(t)}</span>`).join('')}
        </div>
        <div class="item-card-meta">
          <div class="item-card-price">
            From $${item.price.toLocaleString()}
          </div>
          <div class="item-card-actions">
            <button class="btn small" onclick="openItemEditor('${item.id}')" title="Edit item">
              ${icon('pencil')} Edit
            </button>
            <button class="btn small" onclick="duplicateItem('${item.id}')" title="Copy from this item">
              ${icon('copy')} Copy
            </button>
          </div>
        </div>
      </div>
    </article>
  `).join('');

  main.innerHTML = `
    <div class="heading">
      <div>
        <p class="eyebrow">BOOKABLE INVENTORY</p>
        <h1>Items</h1>
      </div>
      <div class="actions">
        <button class="btn primary" onclick="openNewItemModal()">
          ${icon('plus')} New item
        </button>
      </div>
    </div>

    <!-- Filter Bar -->
    <div class="filters" style="background:#fff;border-radius:8px;margin-bottom:20px;border:1px solid var(--line);padding:14px 18px">
      <input type="text" class="search" placeholder="Search items, yachts, charters..." value="${E(itemsFilterQuery)}" oninput="itemsFilterQuery=this.value;renderItemsGrid()">
      <select onchange="itemsFilterYacht=this.value;renderItemsGrid()" aria-label="Filter by yacht">
        <option value="All">All yachts</option>
        <option value="Aviara">35' Aviara</option>
        <option value="Pardo">38' &amp; 54' Pardo</option>
        <option value="Fountaine Pajot">40' Fountaine Pajot</option>
        <option value="Sea Ray">38' Sea Ray</option>
        <option value="Lagoon">65' Lagoon (Serenity)</option>
        <option value="Bali">42' Bali (Wanderlust)</option>
      </select>
      <span style="margin-left:auto;font-size:13px;color:#64748b;align-self:center">
        Showing <strong>${filtered.length}</strong> items
      </span>
    </div>

    <div id="items-grid-container" class="items-catalog-grid">
      ${cardsHtml}
    </div>
  `;
}

function renderItemsGrid() {
  const container = document.getElementById('items-grid-container');
  if (!container) return itemsPage();
  const filtered = catalogItems.filter(item => {
    const matchesSearch = !itemsFilterQuery || 
      `${item.title} ${item.yacht} ${item.tour} ${item.tags?.join(' ')}`.toLowerCase().includes(itemsFilterQuery.toLowerCase());
    const matchesYacht = itemsFilterYacht === 'All' || item.yacht.includes(itemsFilterYacht);
    return matchesSearch && matchesYacht;
  });
  container.innerHTML = filtered.map(item => `
    <article class="item-catalog-card">
      <div class="item-card-image">
        <img src="${E(item.image)}" alt="${E(item.title)}" loading="lazy">
        <span class="flow-card-badge">${E(item.status || 'Active')}</span>
      </div>
      <div class="item-card-body">
        <h3>${E(item.title)}</h3>
        <p class="item-card-yacht-tour">
          <strong>${E(item.yacht)}</strong> · ${E(item.tour)}<br>
          <small>${E(item.durationLabel || `${item.duration / 60} hours`)} · Up to ${item.capacity} guests</small>
        </p>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px">
          ${(item.tags || []).map(t => `<span class="badge neutral" style="font-size:10px">${E(t)}</span>`).join('')}
        </div>
        <div class="item-card-meta">
          <div class="item-card-price">
            From $${item.price.toLocaleString()}
          </div>
          <div class="item-card-actions">
            <button class="btn small" onclick="openItemEditor('${item.id}')" title="Edit item">
              ${icon('pencil')} Edit
            </button>
            <button class="btn small" onclick="duplicateItem('${item.id}')" title="Copy from this item">
              ${icon('copy')} Copy
            </button>
          </div>
        </div>
      </div>
    </article>
  `).join('');
}

function openNewItemModal() {
  showModal('New Item', `
    <p class="sub" style="margin-bottom:16px">Build a new bookable item from scratch, or choose an existing item to copy from.</p>
    <div style="background:#f1f5f9;padding:12px;border-radius:6px;margin-bottom:18px">
      <label style="font-size:13px;font-weight:600;margin-bottom:6px">Source template:</label>
      <select id="item-template-select" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px" onchange="prefillItemFromTemplate(this.value)">
        <option value="">-- Build from scratch --</option>
        ${catalogItems.map(i => `<option value="${i.id}">Copy from: ${E(i.title)}</option>`).join('')}
      </select>
    </div>
    <form id="new-item-form" style="display:flex;flex-direction:column;gap:14px">
      <label>Title *
        <input type="text" id="item-field-title" required placeholder="e.g. Ocean Rode | 35' Aviara | Half Day Charter" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
      </label>
      <div class="grid-two">
        <label>Yacht
          <input type="text" id="item-field-yacht" placeholder="e.g. 35' Aviara - Ocean Rode" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label>Tour type
          <input type="text" id="item-field-tour" placeholder="e.g. Half Day Charter" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
      </div>
      <div class="grid-two">
        <label>Price (From $USD) *
          <input type="number" id="item-field-price" required min="1" value="1199" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label>Duration (minutes) *
          <input type="number" id="item-field-duration" required min="30" step="30" value="240" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
      </div>
      <div class="grid-two">
        <label>Guest Capacity
          <input type="number" id="item-field-capacity" value="12" min="1" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label>Photo
          <select id="item-field-image" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
            <option value="images/sea-breeze-v2.jpg">35' Aviara / Sleek Motor Yacht</option>
            <option value="images/motor-yacht.jpg">38' Pardo Italian Luxury</option>
            <option value="images/catamaran.jpg">40' Sailing Catamaran</option>
            <option value="images/serenity-v2.jpg">65' Lagoon Catamaran</option>
            <option value="images/azure-v2.jpg">52' Absolute Yacht</option>
            <option value="images/sunset-sailing.jpg">Sunset Cruise</option>
          </select>
        </label>
      </div>
      <label>Description
        <textarea id="item-field-desc" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;min-height:70px" placeholder="Guest-facing summary..."></textarea>
      </label>
    </form>
  `, `
    <button class="btn" onclick="modal.close()">Cancel</button>
    <button class="btn primary" onclick="saveNewItem()">Save item</button>
  `);
}

function prefillItemFromTemplate(templateId) {
  if (!templateId) return;
  const tmpl = catalogItems.find(i => i.id === templateId);
  if (!tmpl) return;
  document.getElementById('item-field-title').value = tmpl.title + ' (Copy)';
  document.getElementById('item-field-yacht').value = tmpl.yacht;
  document.getElementById('item-field-tour').value = tmpl.tour;
  document.getElementById('item-field-price').value = tmpl.price;
  document.getElementById('item-field-duration').value = tmpl.duration;
  document.getElementById('item-field-capacity').value = tmpl.capacity;
  document.getElementById('item-field-desc').value = tmpl.description || '';
}

function saveNewItem() {
  const title = document.getElementById('item-field-title')?.value.trim();
  const price = +document.getElementById('item-field-price')?.value;
  const duration = +document.getElementById('item-field-duration')?.value;
  if (!title || !price || !duration) {
    if (typeof toast === 'function') toast('Please complete all required fields.');
    return;
  }
  const newItem = {
    id: 'item-' + Date.now(),
    title: title,
    yacht: document.getElementById('item-field-yacht')?.value.trim() || 'Custom Yacht',
    tour: document.getElementById('item-field-tour')?.value.trim() || 'Private Charter',
    headline: `${duration / 60} Hour Private Charter`,
    price: price,
    duration: duration,
    durationLabel: `${duration / 60} hours`,
    capacity: +document.getElementById('item-field-capacity')?.value || 12,
    image: document.getElementById('item-field-image')?.value || 'images/sea-breeze-v2.jpg',
    description: document.getElementById('item-field-desc')?.value.trim() || '',
    status: 'Active',
    tags: ['Custom', 'Private']
  };
  catalogItems.unshift(newItem);
  modal.close();
  if (typeof toast === 'function') toast(`Created item: ${newItem.title}`);
  itemsPage();
}

function duplicateItem(itemId) {
  const item = catalogItems.find(i => i.id === itemId);
  if (!item) return;
  const copy = {
    ...item,
    id: 'item-' + Date.now(),
    title: item.title + ' (Copy)'
  };
  catalogItems.unshift(copy);
  if (typeof toast === 'function') toast(`Copied item: ${copy.title}`);
  itemsPage();
}

function openItemEditor(itemId) {
  const item = catalogItems.find(i => i.id === itemId);
  if (!item) return;
  showModal('Edit Item', `
    <form id="edit-item-form" style="display:flex;flex-direction:column;gap:14px">
      <label>Title *
        <input type="text" id="edit-item-title" required value="${E(item.title)}" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
      </label>
      <div class="grid-two">
        <label>Yacht
          <input type="text" id="edit-item-yacht" value="${E(item.yacht)}" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label>Tour type
          <input type="text" id="edit-item-tour" value="${E(item.tour)}" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
      </div>
      <div class="grid-two">
        <label>Price (From $USD) *
          <input type="number" id="edit-item-price" required min="1" value="${item.price}" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
        <label>Duration (minutes) *
          <input type="number" id="edit-item-duration" required min="30" step="30" value="${item.duration}" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
        </label>
      </div>
      <label>Description
        <textarea id="edit-item-desc" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;min-height:70px">${E(item.description || '')}</textarea>
      </label>
      <div class="item-delete-option" style="margin-top:10px;padding:14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <strong style="color:#b91c1c;font-size:13px;display:block">Delete this item</strong>
          <span style="color:#7f1d1d;font-size:12px">Permanently remove this item from the catalog and any flows.</span>
        </div>
        <button type="button" class="btn danger small" onclick="deleteItem('${item.id}')" style="background:#fff;border:1px solid #f87171;color:#dc2626;font-weight:600">
          ${icon('trash')} Delete item
        </button>
      </div>
    </form>
  `, `
    <button class="btn danger" onclick="deleteItem('${item.id}')" style="order:-1;margin-right:auto">${icon('trash')} Delete</button>
    <button class="btn" onclick="modal.close()">Cancel</button>
    <button class="btn primary" onclick="updateItem('${item.id}')">Save changes</button>
  `);
}

function updateItem(itemId) {
  const item = catalogItems.find(i => i.id === itemId);
  if (!item) return;
  const title = document.getElementById('edit-item-title')?.value.trim();
  const price = +document.getElementById('edit-item-price')?.value;
  const duration = +document.getElementById('edit-item-duration')?.value;
  if (!title || !price || !duration) {
    if (typeof toast === 'function') toast('Please complete all fields.');
    return;
  }
  item.title = title;
  item.yacht = document.getElementById('edit-item-yacht')?.value.trim() || item.yacht;
  item.tour = document.getElementById('edit-item-tour')?.value.trim() || item.tour;
  item.price = price;
  item.duration = duration;
  item.durationLabel = `${duration / 60} hours`;
  item.description = document.getElementById('edit-item-desc')?.value.trim() || '';
  modal.close();
  if (typeof toast === 'function') toast('Item updated.');
  itemsPage();
}

function deleteItem(itemId) {
  const idx = catalogItems.findIndex(i => i.id === itemId);
  if (idx === -1) return;
  const item = catalogItems[idx];
  catalogItems.splice(idx, 1);
  if (typeof bookingFlows !== 'undefined' && Array.isArray(bookingFlows)) {
    bookingFlows.forEach(flow => {
      (flow.blocks || []).forEach(block => {
        if (block.type === 'items' && Array.isArray(block.itemIds)) {
          block.itemIds = block.itemIds.filter(id => id !== itemId);
        }
      });
    });
  }
  if (typeof modal !== 'undefined' && modal && typeof modal.close === 'function') {
    modal.close();
  }
  if (typeof toast === 'function') {
    toast(`Deleted item: ${item.title}`);
  }
  itemsPage();
}

// -------------------------------------------------------------
// STANDALONE BOOK BUTTONS & EMBEDS GENERATOR (SS 7)
// Standalone code generator under Settings
// -------------------------------------------------------------
function presetEmbedGen(targetType, targetId) {
  embedGenState.targetType = targetType;
  embedGenState.targetId = targetId;
  location.hash = 'embed-generator';
}

function embedGeneratorPage(underSettings = false) {
  // Ensure valid targetId
  if (embedGenState.targetType === 'flow' && !bookingFlows.some(f => f.id === embedGenState.targetId)) {
    embedGenState.targetId = bookingFlows[0]?.id || '1105855';
  } else if (embedGenState.targetType === 'item' && !catalogItems.some(i => i.id === embedGenState.targetId)) {
    embedGenState.targetId = catalogItems[0]?.id || 'item-1';
  }

  const generatedCode = generateCodeSnippet(
    embedGenState.widgetType,
    embedGenState.targetType,
    embedGenState.targetId,
    embedGenState.buttonLabel,
    embedGenState.activeCodeTab,
    embedGenState.includeDetails,
    embedGenState.startOnCalendar,
    embedGenState.language,
    embedGenState.buttonStyle
  );

  const targetLabel = embedGenState.targetType === 'flow'
    ? (bookingFlows.find(f => f.id === embedGenState.targetId)?.name || 'Default Flow')
    : embedGenState.targetType === 'item'
    ? (catalogItems.find(i => i.id === embedGenState.targetId)?.title || 'Selected Item')
    : 'Sep 11, 2026 · 10:00 AM Departure Slot';

  const previewTargetUrl = `https://kokomoyachts.com/book/?${embedGenState.targetType}=${embedGenState.targetId}`;

  const content = `
    <div class="heading">
      <div>
        <p class="eyebrow">WEBSITE INTEGRATION</p>
        <h1>Book Buttons &amp; Embeds</h1>
        <p class="sub">Generate booking buttons, item grids, and availability calendars for any external website. Opens our instant booking popup on your site.</p>
      </div>
    </div>

    <!-- One-time script notice banner -->
    <div class="onetime-script-banner">
      <h4>${icon('code')} One-time script required on your website</h4>
      <p>Add this script once into your website's <code>&lt;head&gt;</code> or right before <code>&lt;/body&gt;</code>. It powers the seamless booking popup for all buttons and embeds on your site.</p>
      <div class="onetime-script-code">
        <code>&lt;script src="https://kokomoyachts.com/embed.js" async&gt;&lt;/script&gt;</code>
        <button class="btn small" onclick="copyTextToClipboard('&lt;script src=&quot;https://kokomoyachts.com/embed.js&quot; async&gt;&lt;/script&gt;');toast('Script tag copied!')">
          ${icon('copy')} Copy script
        </button>
      </div>
    </div>

    <div class="embed-gen-container">
      <div class="embed-gen-steps">
        
        <!-- STEP 1: PICK A WIDGET -->
        <div class="embed-step-card">
          <div class="embed-step-title">
            <span class="embed-step-num">1</span>
            Pick a widget
          </div>
          <div class="widget-type-picker">
            <div class="widget-type-card ${embedGenState.widgetType === 'button' ? 'active' : ''}" onclick="setEmbedGenProp('widgetType', 'button')">
              <span class="widget-type-icon">🔘</span>
              <strong class="widget-type-name">Book Button / Link</strong>
              <span class="widget-type-hint">Popup button or text link</span>
            </div>
            <div class="widget-type-card ${embedGenState.widgetType === 'grid' ? 'active' : ''}" onclick="setEmbedGenProp('widgetType', 'grid')">
              <span class="widget-type-icon">▦</span>
              <strong class="widget-type-name">Embedded Grid</strong>
              <span class="widget-type-hint">Items grid directly on page</span>
            </div>
            <div class="widget-type-card ${embedGenState.widgetType === 'calendar' ? 'active' : ''}" onclick="setEmbedGenProp('widgetType', 'calendar')">
              <span class="widget-type-icon">📅</span>
              <strong class="widget-type-name">Embedded Calendar</strong>
              <span class="widget-type-hint">Full interactive calendar</span>
            </div>
          </div>
        </div>

        <!-- STEP 2: POINT AT TARGET -->
        <div class="embed-step-card">
          <div class="embed-step-title">
            <span class="embed-step-num">2</span>
            Point it at a target
          </div>
          <div class="target-type-segmented">
            <button class="target-type-btn ${embedGenState.targetType === 'flow' ? 'active' : ''}" onclick="setEmbedGenProp('targetType', 'flow')">
              Booking Flow
            </button>
            <button class="target-type-btn ${embedGenState.targetType === 'item' ? 'active' : ''}" onclick="setEmbedGenProp('targetType', 'item')">
              Specific Item
            </button>
            <button class="target-type-btn ${embedGenState.targetType === 'availability' ? 'active' : ''}" onclick="setEmbedGenProp('targetType', 'availability')">
              Specific Departure Slot
            </button>
          </div>

          <div style="margin-top:14px">
            ${embedGenState.targetType === 'flow' ? `
              <label><strong>Select Booking Flow</strong>
                <select style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px" onchange="setEmbedGenProp('targetId', this.value)">
                  ${bookingFlows.map(f => `<option value="${f.id}" ${f.id === embedGenState.targetId ? 'selected' : ''}>${E(f.name)} (${flowBlockCount(f)} blocks) · #${f.id}</option>`).join('')}
                </select>
              </label>
            ` : embedGenState.targetType === 'item' ? `
              <label><strong>Select Item</strong>
                <select style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px" onchange="setEmbedGenProp('targetId', this.value)">
                  ${catalogItems.map(i => `<option value="${i.id}" ${i.id === embedGenState.targetId ? 'selected' : ''}>${E(i.title)} · From $${i.price.toLocaleString()}</option>`).join('')}
                </select>
              </label>
            ` : `
              <label><strong>Select Departure Slot</strong>
                <select style="width:100%;margin-top:6px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px" onchange="setEmbedGenProp('targetId', this.value)">
                  <option value="slot-1">Sep 11, 2026 · 10:00 AM · Serenity · Private half-day ($2,400)</option>
                  <option value="slot-2">Sep 11, 2026 · 11:00 AM · Sea Breeze · Coastal escape ($1,850)</option>
                  <option value="slot-3">Sep 11, 2026 · 5:30 PM · Wanderlust · Sunset sailing ($1,600)</option>
                  <option value="slot-4">Sep 12, 2026 · 10:00 AM · Ocean Rode · Aviara 4-Hour ($1,199)</option>
                </select>
              </label>
            `}
          </div>
        </div>

        <!-- STEP 3: SET OPTIONS -->
        <div class="embed-step-card">
          <div class="embed-step-title">
            <span class="embed-step-num">3</span>
            Set options
          </div>
          <div class="embed-options-grid">
            <label>
              <strong>Button / Link Label</strong>
              <input type="text" value="${E(embedGenState.buttonLabel)}" oninput="setEmbedGenProp('buttonLabel', this.value, false)" style="width:100%;margin-top:6px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px">
            </label>
            <label>
              <strong>Button Style</strong>
              <select style="width:100%;margin-top:6px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px" onchange="setEmbedGenProp('buttonStyle', this.value)">
                <option value="fh-button-flat-blue fh-shape-round" ${embedGenState.buttonStyle.includes('round') ? 'selected' : ''}>Flat Blue · Rounded Pill</option>
                <option value="fh-button-flat-blue fh-shape-square" ${embedGenState.buttonStyle.includes('square') ? 'selected' : ''}>Flat Blue · Soft Square</option>
                <option value="fh-button-flat-blue fh-shape-outline" ${embedGenState.buttonStyle.includes('outline') ? 'selected' : ''}>Outline Blue</option>
              </select>
            </label>
            <label>
              <strong>Language</strong>
              <select style="width:100%;margin-top:6px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px" onchange="setEmbedGenProp('language', this.value)">
                <option value="en">English (US)</option>
                <option value="es">Español</option>
                <option value="fr">Français</option>
                <option value="de">Deutsch</option>
              </select>
            </label>
            <div style="display:flex;flex-direction:column;gap:8px;justify-content:center">
              <label class="field-check" style="margin:0;padding:8px">
                <input type="checkbox" ${embedGenState.includeDetails ? 'checked' : ''} onchange="setEmbedGenProp('includeDetails', this.checked)">
                <span>Show descriptions and images</span>
              </label>
              <label class="field-check" style="margin:0;padding:8px">
                <input type="checkbox" ${embedGenState.startOnCalendar ? 'checked' : ''} onchange="setEmbedGenProp('startOnCalendar', this.checked)">
                <span>Start on calendar</span>
              </label>
            </div>
          </div>
        </div>

        <!-- STEP 4: COPY CODE -->
        <div class="embed-step-card">
          <div class="embed-step-title">
            <span class="embed-step-num">4</span>
            Copy your code
          </div>
          <div class="embed-code-tabs">
            <button class="embed-code-tab-btn ${embedGenState.activeCodeTab === 'html' ? 'active' : ''}" onclick="setEmbedGenProp('activeCodeTab', 'html')">Simple HTML</button>
            <button class="embed-code-tab-btn ${embedGenState.activeCodeTab === 'link' ? 'active' : ''}" onclick="setEmbedGenProp('activeCodeTab', 'link')">Direct Link</button>
            <button class="embed-code-tab-btn ${embedGenState.activeCodeTab === 'js' ? 'active' : ''}" onclick="setEmbedGenProp('activeCodeTab', 'js')">JavaScript</button>
            <button class="embed-code-tab-btn ${embedGenState.activeCodeTab === 'wp' ? 'active' : ''}" onclick="setEmbedGenProp('activeCodeTab', 'wp')">WordPress Shortcode</button>
            <button class="embed-code-tab-btn ${embedGenState.activeCodeTab === 'qr' ? 'active' : ''}" onclick="setEmbedGenProp('activeCodeTab', 'qr')">QR Code</button>
          </div>

          ${embedGenState.activeCodeTab === 'qr' ? `
            <div class="qr-preview-box">
              <div id="embed-qr-svg-wrap">${renderInlineQrSvg(previewTargetUrl)}</div>
              <p class="sub" style="text-align:center;font-size:12px;margin:0">
                Scan or download this QR code for print brochures, marina signage, and dock check-in stations.
              </p>
              <button class="btn primary" onclick="copyTextToClipboard('${previewTargetUrl}');toast('Target URL copied to clipboard!')">
                ${icon('copy')} Copy QR Target URL
              </button>
            </div>
          ` : `
            <textarea id="standalone-embed-snippet-text" class="flow-code-box" style="min-height:110px" readonly>${E(generatedCode)}</textarea>
            <button class="btn primary" onclick="copyStandaloneSnippet()">
              ${icon('copy')} Copy code
            </button>
          `}
        </div>

      </div>

      <!-- RIGHT SIDEBAR: LIVE INTERACTIVE PREVIEW & SANDBOX -->
      <div class="embed-preview-sticky">
        <div class="embed-sandbox-card">
          <div class="embed-sandbox-title">
            <span>Live Interactive Preview</span>
            <span class="badge blue">Instant Popup Test</span>
          </div>
          <p class="sub" style="font-size:12px;margin-bottom:16px">
            Test clicking the widget below to verify the customer popup experience before embedding.
          </p>
          <div class="embed-sandbox-stage">
            ${embedGenState.widgetType === 'button' ? `
              <a class="${E(embedGenState.buttonStyle)}" onclick="openBookingPopup('${embedGenState.targetType === 'item' ? embedGenState.targetId : 'item-1'}', '2026-09-11')">
                ${E(embedGenState.buttonLabel)}
              </a>
            ` : embedGenState.widgetType === 'grid' ? `
              <div style="width:100%;max-width:320px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.06)">
                <img src="images/sea-breeze-v2.jpg" alt="" style="width:100%;height:130px;object-fit:cover">
                <div style="padding:14px">
                  <strong style="display:block;font-size:14px">${E(targetLabel)}</strong>
                  <span style="color:#64748b;font-size:12px">From $1,199 · 4 Hours</span>
                  <button class="btn primary small" style="width:100%;margin-top:10px" onclick="openBookingPopup('item-1', '2026-09-11')">
                    Select date
                  </button>
                </div>
              </div>
            ` : `
              <div style="width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:16px;text-align:center">
                <strong style="display:block;font-size:14px;margin-bottom:8px">September 2026 Calendar</strong>
                <p style="font-size:12px;color:#64748b">Showing departures for ${E(targetLabel)}</p>
                <button class="btn primary small" style="margin-top:8px" onclick="openBookingPopup('item-1', '2026-09-11')">
                  Open calendar date picker
                </button>
              </div>
            `}
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);font-size:11px;color:#64748b;line-height:1.5">
            <strong>Flows vs Embeds:</strong> Booking Flows control <em>WHAT</em> the customer sees (items, order, groups). Book Buttons &amp; Embeds control <em>HOW</em> it gets onto outside websites.
          </div>
        </div>
      </div>

    </div>
  `;

  if (underSettings) {
    main.innerHTML = heading('Settings', 'Company defaults, tenant branding, booking flows, and embeds.', false) +
      tabs('settings', ['Company', 'Booking Flows', 'Book Buttons & Embeds', 'Branding', 'Domain & email', 'Staff & roles', 'API keys', 'Plan & modules'], 'Book Buttons & Embeds') +
      `<div style="margin-top:20px">${content}</div>`;
  } else {
    main.innerHTML = content;
  }
}

function setEmbedGenProp(prop, val, shouldRerender = true) {
  embedGenState[prop] = val;
  if (shouldRerender) {
    embedGeneratorPage();
  } else {
    // Just update the textarea and preview button without losing input focus
    const snippetEl = document.getElementById('standalone-embed-snippet-text');
    if (snippetEl) {
      snippetEl.value = generateCodeSnippet(
        embedGenState.widgetType,
        embedGenState.targetType,
        embedGenState.targetId,
        embedGenState.buttonLabel,
        embedGenState.activeCodeTab,
        embedGenState.includeDetails,
        embedGenState.startOnCalendar,
        embedGenState.language,
        embedGenState.buttonStyle
      );
    }
    const previewBtn = document.querySelector('.embed-sandbox-stage a');
    if (previewBtn) previewBtn.textContent = embedGenState.buttonLabel;
  }
}

function copyStandaloneSnippet() {
  const el = document.getElementById('standalone-embed-snippet-text');
  if (el) {
    copyTextToClipboard(el.value);
    if (typeof toast === 'function') toast('Copied code to clipboard!');
  }
}

// -------------------------------------------------------------
// CODE SNIPPET GENERATOR HELPER
// Generates Simple HTML, Direct Link, JavaScript, or WordPress shortcodes
// -------------------------------------------------------------
function generateCodeSnippet(widgetType, targetType, targetId, label, format, includeDetails = true, startOnCalendar = false, language = 'en', buttonStyle = 'fh-button-flat-blue fh-shape-round') {
  const baseUrl = `https://kokomoyachts.com/book/`;
  const queryParams = [];
  if (targetType === 'flow') queryParams.push(`flow=${targetId}`);
  else if (targetType === 'item') queryParams.push(`item=${targetId}`);
  else queryParams.push(`slot=${targetId}`);

  if (includeDetails) queryParams.push('full-items=yes');
  if (startOnCalendar) queryParams.push('calendar=yes');
  if (language && language !== 'en') queryParams.push(`lang=${language}`);
  const finalUrl = `${baseUrl}?${queryParams.join('&')}`;

  if (format === 'link') {
    return finalUrl;
  }

  if (format === 'wp') {
    return `[kokomo_widget type="${widgetType}" ${targetType}="${targetId}" label="${label || 'Book online now!'}" ${includeDetails ? 'details="true"' : ''}]`;
  }

  if (format === 'js') {
    return `<!-- Kokomo Yachts dynamic popup embed -->\n<div data-kokomo-widget="${widgetType}" data-${targetType}="${targetId}" data-label="${label || 'Book online now!'}" data-style="${buttonStyle}"></div>\n<script src="https://kokomoyachts.com/embed.js" async></script>`;
  }

  // HTML format
  if (widgetType === 'button') {
    return `<!-- Kokomo Yachts book button for ${targetType} #${targetId} -->\n<a href="${finalUrl}" class="${buttonStyle}">${label || 'Book online now!'}</a>`;
  } else if (widgetType === 'grid') {
    return `<!-- Kokomo Yachts embedded items grid -->\n<iframe src="${finalUrl}&embed=grid" width="100%" height="720" frameborder="0" style="border:0;border-radius:12px;overflow:hidden"></iframe>`;
  } else {
    return `<!-- Kokomo Yachts embedded calendar -->\n<iframe src="${finalUrl}&embed=calendar" width="100%" height="750" frameborder="0" style="border:0;border-radius:12px;overflow:hidden"></iframe>`;
  }
}

// -------------------------------------------------------------
// INLINE SVG QR CODE GENERATOR (Offline / Zero External Dependencies)
// -------------------------------------------------------------
function renderInlineQrSvg(text) {
  // Deterministic clean SVG QR representation with finder patterns and data grid
  const hash = Array.from(text).reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 0);
  const size = 25;
  const cells = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      // Top-left finder pattern
      const isTopLeftFinder = (r < 7 && c < 7);
      const isTopRightFinder = (r < 7 && c >= size - 7);
      const isBottomLeftFinder = (r >= size - 7 && c < 7);

      if (isTopLeftFinder || isTopRightFinder || isBottomLeftFinder) {
        const row = isBottomLeftFinder ? r - (size - 7) : r;
        const col = isTopRightFinder ? c - (size - 7) : c;
        if (row === 0 || row === 6 || col === 0 || col === 6 || (row >= 2 && row <= 4 && col >= 2 && col <= 4)) {
          cells.push(`M${c * 4},${r * 4}h4v4h-4z`);
        }
      } else {
        // Pseudo-random data module based on text hash
        const val = Math.abs(Math.sin((r * size + c) * 1337 + hash));
        if (val > 0.45) {
          cells.push(`M${c * 4},${r * 4}h4v4h-4z`);
        }
      }
    }
  }

  return `
    <svg class="qr-preview-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#ffffff" rx="4"/>
      <path d="${cells.join(' ')}" fill="#172d4b"/>
    </svg>
  `;
}

// -------------------------------------------------------------
// FAREHARBOR-STYLE INTERACTIVE BOOKING LIGHTBOX POPUP
// -------------------------------------------------------------
function openBookingPopup(itemId, selectedDate = '2026-09-11', selectedSlotTime = '10:00 AM') {
  const item = catalogItems.find(i => i.id === itemId) || catalogItems[0];
  
  // Remove existing lightbox if open
  closeBookingPopup();

  const backdrop = document.createElement('div');
  backdrop.id = 'fh-booking-lightbox';
  backdrop.className = 'fh-lightbox-backdrop';
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeBookingPopup();
  };

  const dates = [
    { label: 'Wed 9', val: '2026-09-09' },
    { label: 'Thu 10', val: '2026-09-10' },
    { label: 'Fri 11', val: '2026-09-11', isToday: true },
    { label: 'Sat 12', val: '2026-09-12' },
    { label: 'Sun 13', val: '2026-09-13' },
    { label: 'Mon 14', val: '2026-09-14' }
  ];

  const slots = [
    { time: '10:00 AM – 2:00 PM', duration: '4 Hours', price: item.price, note: 'Morning cruise · High availability' },
    { time: '2:30 PM – 6:30 PM', duration: '4 Hours', price: item.price, note: 'Afternoon swim & sandbar stop' },
    { time: '5:30 PM – 7:30 PM', duration: '2 Hours', price: Math.round(item.price * 0.8), note: 'Sunset special charter' }
  ];

  backdrop.innerHTML = `
    <div class="fh-lightbox-card" role="dialog" aria-modal="true" aria-labelledby="fh-popup-title">
      <button class="fh-lightbox-close" onclick="closeBookingPopup()" aria-label="Close dialog">✕</button>
      
      <div class="fh-lightbox-header">
        <img src="${E(item.image)}" alt="${E(item.title)}">
        <div class="fh-lightbox-info">
          <span style="font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:1px">KOKOMOYACHTS BOOKING POPUP</span>
          <h2 id="fh-popup-title">${E(item.title)}</h2>
          <p>${E(item.yacht)} · Up to ${item.capacity} guests</p>
        </div>
      </div>

      <div class="fh-lightbox-body">
        <!-- Date Selector -->
        <div>
          <strong style="display:block;font-size:14px;color:var(--ink);margin-bottom:10px">1. Select a Date</strong>
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-bottom:20px">
            ${dates.map(d => `
              <button type="button" class="btn ${d.val === selectedDate ? 'primary' : ''}" style="padding:10px 4px;font-size:12px;text-align:center" onclick="openBookingPopup('${item.id}', '${d.val}')">
                ${d.label}
              </button>
            `).join('')}
          </div>

          <strong style="display:block;font-size:14px;color:var(--ink);margin-bottom:10px">2. Party Size</strong>
          <div style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;border-radius:8px">
            <button type="button" class="btn small" onclick="changePopupGuests(-1, ${item.capacity})">-</button>
            <span id="popup-guest-count" style="font-weight:700;font-size:16px;min-width:70px;text-align:center">4 guests</span>
            <button type="button" class="btn small" onclick="changePopupGuests(1, ${item.capacity})">+</button>
            <small style="color:#64748b;margin-left:auto">Max ${item.capacity} insured</small>
          </div>
        </div>

        <!-- Time Slots Selector -->
        <div>
          <strong style="display:block;font-size:14px;color:var(--ink);margin-bottom:10px">3. Choose Departure Time</strong>
          <div class="fh-departure-slots">
            ${slots.map((s, idx) => `
              <div class="fh-slot-card ${idx === 0 ? 'selected' : ''}" onclick="selectPopupSlot(this, ${s.price})">
                <div>
                  <div class="fh-slot-time">${s.time}</div>
                  <small style="color:#64748b">${s.note}</small>
                </div>
                <div class="fh-slot-price">$${s.price.toLocaleString()}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="fh-lightbox-footer">
        <div>
          <span style="font-size:12px;color:#64748b;display:block">Estimated Total</span>
          <strong id="popup-total-price" style="font-size:22px;color:var(--ink)">$${item.price.toLocaleString()}</strong>
        </div>
        <button class="btn primary" style="padding:12px 28px;font-size:15px" onclick="proceedPopupToCheckout('${item.id}', '${selectedDate}')">
          Book now ${icon('arrow')}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);
}

function closeBookingPopup() {
  const existing = document.getElementById('fh-booking-lightbox');
  if (existing) {
    if (typeof existing.remove === 'function') existing.remove();
    else if (existing.parentNode) existing.parentNode.removeChild(existing);
  }
}

let popupGuests = 4;
function changePopupGuests(delta, max) {
  popupGuests = Math.max(1, Math.min(max, popupGuests + delta));
  const el = document.getElementById('popup-guest-count');
  if (el) el.textContent = `${popupGuests} guest${popupGuests > 1 ? 's' : ''}`;
}

function selectPopupSlot(el, price) {
  document.querySelectorAll('.fh-slot-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  const priceEl = document.getElementById('popup-total-price');
  if (priceEl) priceEl.textContent = `$${price.toLocaleString()}`;
}

function proceedPopupToCheckout(itemId, date) {
  const item = catalogItems.find(i => i.id === itemId);
  closeBookingPopup();
  if (typeof startCheckout === 'function') {
    let yi = 0;
    if (item && item.yacht && Array.isArray(yachts)) {
      const match = yachts.findIndex(y => y.name.toLowerCase() === item.yacht.toLowerCase() || item.yacht.toLowerCase().includes(y.name.toLowerCase()) || y.name.toLowerCase().includes(item.yacht.toLowerCase()));
      if (match >= 0) yi = match;
    }
    let xi = 0;
    if (item && item.tour && Array.isArray(experiences)) {
      const match = experiences.findIndex(x => x.name.toLowerCase() === item.tour.toLowerCase() || item.tour.toLowerCase().includes(x.name.toLowerCase()) || x.name.toLowerCase().includes(item.tour.toLowerCase()));
      if (match >= 0) xi = match;
    }
    startCheckout(yi, xi, true);
    if (typeof checkout !== 'undefined') {
      checkout.guests = popupGuests;
      checkout.date = date;
    }
  } else {
    location.hash = 'checkout';
  }
}

// Helper to copy text to clipboard
function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text);
  } else {
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
  }
}

// -------------------------------------------------------------
// FAREHARBOR-STYLE BOOKING WIDGET (Outside Website Embed Experience)
// -------------------------------------------------------------
let activeWidgetMode = 'grid'; // 'grid' | 'button' | 'calendar' | 'planner'
function setWidgetMode(mode) {
  activeWidgetMode = mode;
  if (typeof widgetPage === 'function') widgetPage();
}

function widgetPage() {
  const x = (typeof experiences !== 'undefined' && experiences[widgetExperience]) || { price: 2400, mode: 'Exclusive', duration: 240 };
  const y = (typeof yachts !== 'undefined' && yachts[widgetYacht]) || { name: 'Serenity', type: 'Catamaran', capacity: 22 };

  const content = `
    <div class="widget-heading" style="margin-bottom:24px">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <p class="eyebrow">OUTSIDE WEBSITE EMBED</p>
          <h1>Kokomo Yachts Booking Widget</h1>
          <p class="sub">FareHarbor-style embeddable booking widgets for travel partners and outside websites. Click any charter card or button to test the instant booking popup.</p>
        </div>
        <div style="display:flex;gap:8px">
          <a href="#embed-generator" class="btn small primary">${icon('code')} Code Generator</a>
          <a href="#items" class="btn small">${icon('grid')} Items Catalog</a>
        </div>
      </div>
    </div>

    <!-- WIDGET SIMULATION TABS -->
    <div class="section-tabs" style="margin-bottom:24px">
      <button type="button" class="${activeWidgetMode === 'grid' ? 'selected' : ''}" onclick="setWidgetMode('grid')">
        ${icon('grid')} Embedded Item Grid
      </button>
      <button type="button" class="${activeWidgetMode === 'button' ? 'selected' : ''}" onclick="setWidgetMode('button')">
        ${icon('link')} Book Buttons &amp; Links
      </button>
      <button type="button" class="${activeWidgetMode === 'calendar' ? 'selected' : ''}" onclick="setWidgetMode('calendar')">
        ${icon('calendar')} Embedded Calendar
      </button>
      <button type="button" class="${activeWidgetMode === 'planner' ? 'selected' : ''}" onclick="setWidgetMode('planner')">
        ${icon('ship')} Custom Yacht Planner
      </button>
    </div>

    <!-- HOST WEBSITE SIMULATION CONTAINER -->
    <div class="outside-site-shell" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.06);overflow:hidden;margin-bottom:30px">
      <!-- Simulated browser address bar -->
      <div style="background:#f1f5f9;border-bottom:1px solid #e2e8f0;padding:12px 18px;display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="width:10px;height:10px;border-radius:50%;background:#f87171;display:inline-block"></span>
          <span style="width:10px;height:10px;border-radius:50%;background:#fbbf24;display:inline-block"></span>
          <span style="width:10px;height:10px;border-radius:50%;background:#34d399;display:inline-block"></span>
          <span style="font-size:12px;color:#64748b;margin-left:12px;font-family:monospace">outside-host-website.com/charters/</span>
        </div>
        <span class="badge blue" style="font-size:11px">Live Popup Sandbox</span>
      </div>

      <div style="padding:28px 24px">
        ${activeWidgetMode === 'grid' ? `
          <!-- 1. FAREHARBOR ITEM GRID EMBED -->
          <div style="margin-bottom:18px">
            <h2 style="font-size:22px;color:var(--ink);margin:0 0 6px">Book a Private Luxury Charter</h2>
            <p class="sub" style="margin:0 0 20px">Select an experience below to view available dates and reserve online with instant confirmation.</p>
          </div>
          <div class="items-catalog-grid">
            ${catalogItems.map(item => `
              <article class="item-catalog-card">
                <div class="item-card-image">
                  <img src="${E(item.image)}" alt="${E(item.title)}" loading="lazy">
                  <span class="flow-card-badge">${E(item.status || 'Active')}</span>
                </div>
                <div class="item-card-body">
                  <h3>${E(item.title)}</h3>
                  <p class="item-card-yacht-tour">
                    <strong>${E(item.yacht)}</strong> · ${E(item.tour)}<br>
                    <small>${E(item.durationLabel || `${item.duration / 60} hours`)} · Up to ${item.capacity} guests</small>
                  </p>
                  <div class="item-card-meta">
                    <div class="item-card-price">
                      From $${item.price.toLocaleString()}
                    </div>
                    <button class="btn primary small" onclick="openBookingPopup('${item.id}', '2026-09-11')">
                      Select date ${icon('arrow')}
                    </button>
                  </div>
                </div>
              </article>
            `).join('')}
          </div>
        ` : activeWidgetMode === 'button' ? `
          <!-- 2. FAREHARBOR BOOK BUTTONS & LINKS EMBED -->
          <div style="max-width:700px;margin:20px auto;text-align:center">
            <h2 style="font-size:24px;margin-bottom:8px">FareHarbor-Style Book Buttons</h2>
            <p class="sub" style="margin-bottom:30px">These buttons embed anywhere on an external website and launch the Kokomo booking popup lightbox on click.</p>
            
            <div style="display:flex;flex-direction:column;gap:24px;align-items:center;background:#f8fafc;padding:32px;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:24px">
              <div>
                <span style="font-size:12px;color:#64748b;display:block;margin-bottom:8px">Flat Blue · Rounded Pill</span>
                <a class="fh-button-flat-blue fh-shape-round" onclick="openBookingPopup('item-1', '2026-09-11')">
                  Book online now!
                </a>
              </div>
              <div>
                <span style="font-size:12px;color:#64748b;display:block;margin-bottom:8px">Flat Blue · Soft Square</span>
                <a class="fh-button-flat-blue fh-shape-square" onclick="openBookingPopup('item-1', '2026-09-11')">
                  Book online now!
                </a>
              </div>
              <div>
                <span style="font-size:12px;color:#64748b;display:block;margin-bottom:8px">Outline Blue</span>
                <a class="fh-button-flat-blue fh-shape-outline" onclick="openBookingPopup('item-1', '2026-09-11')">
                  Book online now!
                </a>
              </div>
            </div>

            <p style="font-size:13px;color:#64748b">
              Need custom button text or styling? Open <a href="#embed-generator" class="text-link">Book Buttons &amp; Embeds</a> to configure custom code.
            </p>
          </div>
        ` : activeWidgetMode === 'calendar' ? `
          <!-- 3. FAREHARBOR EMBEDDED CALENDAR -->
          <div style="max-width:850px;margin:10px auto">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
              <div>
                <h2 style="font-size:22px;margin:0 0 4px">September 2026 Charter Availability</h2>
                <p class="sub" style="margin:0">Click any date to see available departures and book online.</p>
              </div>
              <span class="badge blue">Sarasota EDT</span>
            </div>

            <div style="display:grid;grid-template-columns:repeat(7, 1fr);gap:8px;margin-bottom:20px;text-align:center">
              ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => `<strong style="font-size:12px;color:#64748b;padding:6px 0">${d}</strong>`).join('')}
              ${Array.from({length: 30}, (_, i) => {
                const day = i + 1;
                const dateStr = `2026-09-${String(day).padStart(2, '0')}`;
                const hasSlots = day >= 11 && day <= 24;
                return `
                  <button type="button" class="btn ${day === 11 ? 'primary' : ''}" style="min-height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 4px;${!hasSlots ? 'opacity:0.4' : ''}" onclick="openBookingPopup('item-1', '${dateStr}')">
                    <strong style="font-size:14px">${day}</strong>
                    ${hasSlots ? `<small style="font-size:10px;color:${day === 11 ? '#fff' : '#2563eb'}">3 slots</small>` : '<small style="font-size:10px;color:#94a3b8">Closed</small>'}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : `
          <!-- 4. ORIGINAL YACHT & EXPERIENCE PLANNER -->
          <div class="planner-heading" style="margin-bottom:14px"><p class="eyebrow">CUSTOM CHARTER PLANNER</p></div>
          <h2>Select yacht and experience</h2>
          ${typeof experienceTabs === 'function' ? experienceTabs(widgetExperience, 'selectWidgetExperience') : ''}
          <div class="widget-yachts" style="margin:20px 0">
            <div class="widget-section-label"><strong>Choose your yacht</strong><span>${typeof widgetVessels === 'function' ? widgetVessels().length : 3} options</span></div>
            ${typeof widgetVessels === 'function' ? widgetVessels().map(v => {
              const i = yachts.indexOf(v);
              return `<button class="vessel-option ${i === widgetYacht ? 'selected' : ''}" aria-pressed="${i === widgetYacht}" onclick="widgetYacht=${i};widgetPage()"><img src="images/fleet-aerial-v2.jpg" alt="Representative yacht"><span><strong>${E(v.name)}</strong><small>${E(v.type)} · Up to ${v.capacity} guests</small></span><span class="vessel-radio" aria-hidden="true"></span></button>`;
            }).join('') : ''}
          </div>
        `}

        <!-- ALWAYS RETAIN WIDGET-TRIP FORM FOR TEST COMPATIBILITY -->
        <form id="widget-trip" class="widget-trip" style="${activeWidgetMode === 'planner' ? '' : 'display:none'}" onchange="checkout.date=this.elements.date.value;checkout.guests=Number(this.elements.guests.value)">
          ${typeof field === 'function' ? field('date', 'Departure date', checkout.date, 'date') : ''}
          ${typeof field === 'function' ? field('guests', 'Guests', checkout.guests, 'number') : ''}
        </form>
        <div class="widget-total" style="${activeWidgetMode === 'planner' ? '' : 'display:none'}">
          <div><small>From / ${x.mode === 'Shared' ? 'person' : 'charter'}</small><strong>${money(x.price)}</strong></div>
          <button class="btn primary" onclick="beginWidgetBooking()">Choose departure ${icon('arrow')}</button>
        </div>
      </div>
    </div>
  `;

  if (typeof consumerPage === 'function') {
    consumerPage(content);
  } else if (typeof main !== 'undefined') {
    main.innerHTML = content;
  }
}

// -------------------------------------------------------------
// ROUTING HOOK: Integrate seamlessly with surfaces.js & admin.js
// -------------------------------------------------------------
if (typeof render !== 'undefined') {
  const originalRender = render;
  render = function() {
    const parts = decodeURI(location.hash.slice(1)).split('/');
    const route = parts[0] || 'dashboard';

    if (route === 'widget' && parts[1] !== 'checkout') {
      document.body.classList.add('consumer');
      document.body.classList.remove('dock-sunlight', 'menu-open');
      widgetPage();
      return;
    }

    // Highlight sidebar / navigation for items, flows & resources
    if (['items', 'flows', 'flow', 'embed-generator', 'resources'].includes(route)) {
      document.body.classList.remove('consumer', 'dock-sunlight');

      // Call originalRender first to ensure navigation and layout wrappers initialize
      if (typeof originalRender === 'function') {
        try { originalRender(); } catch (e) {}
      }

      const crumb = document.getElementById('crumb');
      if (crumb) {
        crumb.textContent = route === 'items' ? 'Items' :
          route === 'flows' ? 'Booking Flows' :
          route === 'flow' ? 'Flow Builder' :
          route === 'resources' ? 'Resources' : 'Book Buttons & Embeds';
      }

      // Highlight active link in sidebar #nav
      const nav = document.getElementById('nav');
      if (nav) {
        nav.querySelectorAll('a').forEach(a => {
          const href = a.getAttribute('href');
          if (href === '#' + route || (route === 'flow' && href === '#flows')) {
            a.classList.add('active');
            a.setAttribute('aria-current', 'page');
          } else {
            a.classList.remove('active');
            a.removeAttribute('aria-current');
          }
        });
      }

      // Highlight active link in premium header
      const pnav = document.querySelector('.premium-header-nav');
      if (pnav) {
        pnav.querySelectorAll('a').forEach(a => {
          const href = a.getAttribute('href');
          if (href === '#' + route || (route === 'flow' && href === '#flows')) {
            a.classList.add('active');
            a.setAttribute('aria-current', 'page');
          } else {
            a.classList.remove('active');
            a.removeAttribute('aria-current');
          }
        });
      }

      if (route === 'items') {
        itemsPage();
        return;
      }
      if (route === 'flows') {
        flowsPage();
        return;
      }
      if (route === 'flow') {
        flowBuilderPage(parts[1] || (typeof bookingFlows !== 'undefined' ? bookingFlows[0]?.id : '1105855'));
        return;
      }
      if (route === 'embed-generator') {
        embedGeneratorPage();
        return;
      }
      if (route === 'resources') {
        if (typeof resourcesPage === 'function') {
          resourcesPage();
          return;
        }
      }
    }

    return originalRender();
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('hashchange', render);
  }
}
