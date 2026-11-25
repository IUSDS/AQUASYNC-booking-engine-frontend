const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');

class Element {
  constructor() {
    this._html = '';
    this.value = '';
    this.style = { setProperty() {} };
    this.classList = {
      _classes: new Set(),
      toggle(c, v) { if (v === undefined) v = !this._classes.has(c); if (v) this._classes.add(c); else this._classes.delete(c); },
      add(c) { this._classes.add(c); },
      remove(c) { this._classes.delete(c); },
      contains(c) { return this._classes.has(c); }
    };
    this.elements = { namedItem() { return new Element(); } };
    this.open = false;
    this.checked = true;
    this.files = [];
    this._id = '';
  }
  set id(v) { this._id = v; els.set(v, this); }
  get id() { return this._id; }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  insertAdjacentHTML(pos, v) { this._html += v; }
  querySelector(sel) {
    if (this._html && (sel.startsWith('.') || sel.startsWith('#'))) {
      const cls = sel.slice(1);
      if (this._html.includes(cls)) {
        const el = new Element();
        el.textContent = 'Preview';
        return el;
      }
    }
    return new Element();
  }
  querySelectorAll(sel) { return []; }
  reportValidity() { return true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() {
    this._removed = true;
    if (this._id) els.delete(this._id);
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  removeChild(c) {
    this._children = (this._children || []).filter(x => x !== c);
    this._html = this._children.map(x => x.outerHTML).join('');
  }
  get outerHTML() {
    return `<div id="${this._id}" class="${Array.from(this.classList._classes).join(' ')}">${this._html}</div>`;
  }
  appendChild(c) {
    this._children = this._children || [];
    c.parentNode = this;
    this._children.push(c);
    this._html += c.outerHTML;
  }
  click() {}
}

const els = new Map();
const get = k => {
  if (!els.has(k)) els.set(k, new Element());
  return els.get(k);
};

const document = {
  getElementById: get,
  querySelector: get,
  querySelectorAll: () => [],
  createElement: () => new Element(),
  body: new Element(),
  documentElement: new Element()
};

const context = {
  console,
  document,
  location: { hash: '' },
  setTimeout: () => 1,
  clearTimeout() {},
  setInterval: () => 1,
  URL,
  Blob,
  FormData: class { constructor() { return new Map(); } },
  Intl,
  Date,
  AbortController,
  window: { addEventListener() {}, removeEventListener() {}, print() {} },
  navigator: { clipboard: { writeText: () => Promise.resolve() } }
};

vm.createContext(context);

// Load all application scripts including flows.js
for (const name of [
  'app.js', 'admin.js', 'surfaces.js', 'premium.js', 'unified.js',
  'experiential.js', 'workspace.js', 'domain.js', 'builders.js',
  'media.js', 'launch-readiness.js', 'saved-workspace.js', 'reports.js',
  'operator.js', 'yachts.js', 'report-center.js', 'widget-details.js',
  'visual-workspace.js', 'flows.js', 'agent.js'
]) {
  const filePath = path.join(__dirname, '../dist', name);
  if (fs.existsSync(filePath)) {
    vm.runInContext(fs.readFileSync(filePath, 'utf8'), context, { filename: name });
  }
}

const run = s => vm.runInContext(s, context);

console.log('Testing FareHarbor-Style Booking Flows, Items & Embeds...');

// 1. Items Catalog Tests
run(`location.hash='#items';render()`);
assert(get('main').innerHTML.includes('Items'), 'Items page should render with title');
assert(get('main').innerHTML.includes('Ocean Rode'), 'Items catalog should include Ocean Rode');
assert(get('main').innerHTML.includes('Miraculous'), 'Items catalog should include Miraculous');
assert(get('main').innerHTML.includes('Boundless'), 'Items catalog should include Boundless');
assert(run('catalogItems.length') >= 12, 'Catalog should contain at least 12 items');

// Test Duplicate Item
const initialItemsCount = run('catalogItems.length');
run(`duplicateItem('item-1')`);
assert.equal(run('catalogItems.length'), initialItemsCount + 1, 'Duplicating item should increase catalog count');
assert(run('catalogItems[0].title').includes('(Copy)'), 'Duplicated item should have (Copy) in title');

// Verify Embed button is removed from item cards
run(`location.hash='#items';render()`);
assert(!get('main').innerHTML.includes('presetEmbedGen(\'item\''), 'Item cards should not have an Embed button');

// Test Open Item Editor has Delete Option
const copyItemId = run('catalogItems[0].id');
run(`openItemEditor('${copyItemId}')`);
assert(els.get('modal').innerHTML.includes('Delete this item') || els.get('modal').innerHTML.includes('deleteItem'), 'Edit item modal should include Delete option');

// Test Delete Item
const countBeforeDelete = run('catalogItems.length');
run(`deleteItem('${copyItemId}')`);
assert.equal(run('catalogItems.length'), countBeforeDelete - 1, 'Deleting item should reduce catalog count');
assert(!run(`catalogItems.some(i => i.id === '${copyItemId}')`), 'Deleted item should no longer exist in catalogItems');

// 2. Booking Flows List Tests (SS 1)
run(`location.hash='#flows';render()`);
assert(get('main').innerHTML.includes('Booking Flows'), 'Flows page should render with title');
assert(get('main').innerHTML.includes('Default'), 'Default flow badge should appear on top row');
assert(get('main').innerHTML.includes('Default Booking Flow'), 'Default Booking Flow should be in the list');
assert(get('main').innerHTML.includes('Memory Maker Only'), 'Memory Maker Only flow should be in the list');
assert(get('main').innerHTML.includes('Top Shelf Only'), 'Top Shelf Only flow should be in the list');
assert.equal(run('bookingFlows[0].name'), 'Default Booking Flow', 'First flow should be Default Booking Flow initially');

// Test Reordering Flows (Drag or Move to top becomes Default)
run(`reorderFlow(3, 0)`); // Move 'Half Day' to index 0
assert.equal(run('bookingFlows[0].name'), 'Half Day', 'Moving Half Day to top makes it the default flow');
run(`location.hash='#flows';render()`);
assert(get('main').innerHTML.includes('Default: <strong>Half Day</strong>'), 'Default notification should show Half Day');

// Reorder back
run(`reorderFlow(0, 3)`);
assert.equal(run('bookingFlows[0].name'), 'Default Booking Flow', 'First flow restored');

// 3. Flow Builder Tests (SS 2, 4, 5)
run(`location.hash='#flow/1105855';render()`);
assert(get('main').innerHTML.includes('Default Booking Flow'), 'Flow builder should render active flow name');
assert(get('main').innerHTML.includes('LIVE CUSTOMER PREVIEW'), 'Live customer preview should be rendered');
assert(get('main').innerHTML.includes('Book Buttons &amp; Embeds'), 'Flow builder should have Book Buttons & Embeds action');
assert(get('main').innerHTML.includes('Select date'), 'Live preview cards should have Select date buttons');

// Test adding a block to a flow
const flowBlockCountInitial = run(`bookingFlows.find(f => f.id === '1105855').blocks.length`);
run(`
  const flow = bookingFlows.find(f => f.id === '1105855');
  flow.blocks.push({ type: 'items', itemIds: ['item-1', 'item-2'] });
`);
assert.equal(run(`bookingFlows.find(f => f.id === '1105855').blocks.length`), flowBlockCountInitial + 1, 'Block should be added to flow');

// 4. Standalone Code Generator Tests (SS 7)
run(`location.hash='#embed-generator';render()`);
assert(get('main').innerHTML.includes('Book Buttons &amp; Embeds'), 'Embed generator should render title');
assert(get('main').innerHTML.includes('Pick a widget'), 'Step 1: Pick a widget should render');
assert(get('main').innerHTML.includes('Point it at a target'), 'Step 2: Point it at a target should render');
assert(get('main').innerHTML.includes('Set options'), 'Step 3: Set options should render');
assert(get('main').innerHTML.includes('Copy your code'), 'Step 4: Copy code should render');
assert(get('main').innerHTML.includes('One-time script required on your website'), 'One-time script banner should render');
assert(get('main').innerHTML.includes('Live Interactive Preview'), 'Live interactive sandbox preview should render');

// Test Code Generation across all formats
const htmlCode = run(`generateCodeSnippet('button', 'flow', '1105855', 'Book online now!', 'html', true)`);
assert(htmlCode.includes('<a href="https://kokomoyachts.com/book/?flow=1105855'), 'HTML snippet should generate correct link');
assert(htmlCode.includes('Book online now!'), 'HTML snippet should include custom label');

const linkCode = run(`generateCodeSnippet('button', 'item', 'item-4', 'Book now', 'link')`);
assert.equal(linkCode, 'https://kokomoyachts.com/book/?item=item-4&full-items=yes', 'Direct link format should match');

const wpCode = run(`generateCodeSnippet('button', 'flow', '1105855', 'Reserve charter', 'wp')`);
assert(wpCode.includes('[kokomo_widget type="button" flow="1105855" label="Reserve charter"'), 'WordPress shortcode should format properly');

const jsCode = run(`generateCodeSnippet('grid', 'flow', '1105855', 'Book', 'js')`);
assert(jsCode.includes('data-kokomo-widget="grid"'), 'JS snippet should include data-kokomo-widget attribute');

// Test QR Code Generator
const qrSvg = run(`renderInlineQrSvg('https://kokomoyachts.com/book/?flow=1105855')`);
assert(qrSvg.includes('<svg class="qr-preview-svg"'), 'QR Code generator should return SVG element');

// 5. Settings Integration Tests
run(`demo.tab.settings = 'Booking Flows'; location.hash = '#settings'; render()`);
assert(get('main').innerHTML.includes('Booking Flows'), 'Settings tab Booking Flows should render flows list');

run(`demo.tab.settings = 'Book Buttons & Embeds'; location.hash = '#settings'; render()`);
assert(get('main').innerHTML.includes('Book Buttons &amp; Embeds'), 'Settings tab Book Buttons & Embeds should render generator');

// 6. Interactive Popup Lightbox Tests
run(`openBookingPopup('item-1', '2026-09-11')`);
assert(document.body.innerHTML.includes('fh-booking-lightbox'), 'Popup lightbox should be appended to document');
assert(document.body.innerHTML.includes('Ocean Rode'), 'Popup should display Ocean Rode item');
assert(document.body.innerHTML.includes('Choose Departure Time'), 'Popup should display departure times');

run(`changePopupGuests(2, 12)`);
assert.equal(run('popupGuests'), 6, 'Guest counter should increase to 6');

run(`closeBookingPopup()`);
assert(!document.body.innerHTML.includes('fh-booking-lightbox'), 'Popup should close properly');

// 7. Navigation & Header Integration Tests
run(`location.hash='#dashboard';render()`);
assert(get('nav').innerHTML.includes('href="#items"'), 'Nav should include Items link');
assert(get('nav').innerHTML.includes('href="#flows"'), 'Nav should include Booking flows link');

run(`location.hash='#items';render()`);
assert(get('crumb').textContent.includes('Items'), 'Breadcrumb should show Items');

// Verify workspace groups contain items and flows
assert(run("workspaceGroups.some(g => g[1].includes('items'))"), 'workspaceGroups should include items');
assert(run("workspaceGroups.some(g => g[1].includes('flows'))"), 'workspaceGroups should include flows');

// 8. Crew & Resources Separation Tests
assert(run("navs.some(n => n[0] === 'crew')"), 'Navs should contain crew');
assert(run("navs.some(n => n[0] === 'resources')"), 'Navs should contain separate resources');

run(`location.hash='#crew';render()`);
assert(get('main').innerHTML.includes('Crew'), 'Crew page should render with title');
assert(get('main').innerHTML.includes('Crew roster') || get('main').innerHTML.includes('Assignment board'), 'Crew page should render crew roster/board');

run(`location.hash='#resources';render()`);
assert(get('main').innerHTML.includes('Resources'), 'Resources page should render with title');
assert(get('main').innerHTML.includes('Equipment inventory'), 'Resources page should render equipment inventory');
assert(get('crumb').textContent.includes('Resources'), 'Breadcrumb should show Resources for #resources');

run(`demo.tab.resources = 'Booking allocations'; location.hash='#resources'; render()`);
assert(get('main').innerHTML.includes('Booking allocations'), 'Resources page should render booking allocations tab');

// 9. Booking Widget Tests
run(`location.hash='#widget';render()`);
assert(get('main').innerHTML.includes('Kokomo Yachts Booking Widget'), 'Widget page should render Kokomo Yachts Booking Widget title');
assert(get('main').innerHTML.includes('Embedded Item Grid'), 'Widget page should render Embedded Item Grid tab');
assert(get('main').innerHTML.includes('Book Buttons &amp; Links') || get('main').innerHTML.includes('Book Buttons & Links'), 'Widget page should render Book Buttons & Links tab');
assert(get('main').innerHTML.includes('Select date'), 'Widget page should have Select date buttons on charter items');
assert(get('main').innerHTML.includes('widget-trip'), 'Widget page should retain widget-trip form for compatibility');
assert(get('main').innerHTML.includes('Choose departure'), 'Widget page should retain Choose departure button for compatibility');

// Test switching widget modes
run(`setWidgetMode('button')`);
assert(get('main').innerHTML.includes('fh-button-flat-blue'), 'Widget page in button mode should render FareHarbor flat blue buttons');

run(`setWidgetMode('calendar')`);
assert(get('main').innerHTML.includes('September 2026 Charter Availability'), 'Widget page in calendar mode should render calendar');

run(`setWidgetMode('grid')`);
assert(get('main').innerHTML.includes('Book a Private Luxury Charter'), 'Widget page in grid mode should render charter items');

console.log('PASS: All FareHarbor Booking Flows, Items Catalog, Code Generator, Popup, Crew/Resources, and Booking Widget tests passed successfully!');
