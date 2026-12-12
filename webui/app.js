/* JumperSmith V1.1 Web Simulator — Topology B (8+2 Full Double-Line Mesh)
 * 60 颗逐排 RGB LED、8+2 Mesh 模拟布线、逐排 MOS 供电和本地 Agent 识别。
 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  const AGENT_API = 'http://127.0.0.1:8125';
  const NODE_COLORS = ['#1FA99A', '#3F84D1', '#E2A93B', '#8262CE', '#4FA362', '#E86A33', '#D94F4B'];
  const MANUAL_HINTS = {
    place: '选一个元件，再点击上排（C1–30）或下排（C31–60）放置。',
    connect: '依次点两个引脚、孔位或电源轨。连接列表会标明 MOS、Mesh 或跳线。',
    measure: '点击任意排，探针回读该排所属 CH446Q 芯片、电压与等效内阻。',
    disconnect: '点击任意排，将其从所属 net 中断开。',
  };
  const { RAILS, POWER_OPTIONS, isRail } = window.MeshTopology;
  const endpointLabel = (node) => typeof node === 'number' ? `C${node}` : node;
  const pinNamesFor = (part, def) => part.pinNames || def.pinNames || Array.from({ length: def.pins }, (_, index) => `脚 ${index + 1}`);
  const reading = (value, unit, precision = 1) => value == null ? '—' : `${value.toFixed(precision)} ${unit}`;
  const railColor = (rail) => rail === 'GND' ? NET_COLORS.ground : rail === '5V_USER' ? NET_COLORS.power : NET_COLORS.power3v3;

  const els = {
    device: $('#device'),
    board: $('#board'),
    holeLayer: $('#holeLayer'),
    componentLayer: $('#componentLayer'),
    placementLayer: $('#placementLayer'),
    ledUpper: $('#ledUpper'),
    ledLower: $('#ledLower'),
    railTop: $('#railTop'),
    railTopMeta: $('#railTopMeta'),
    railBottomMeta: $('#railBottomMeta'),
    railTopReadout: $('#railTopReadout'),
    railBottomReadout: $('#railBottomReadout'),
    oledCc: $('#oledCc'),
    oledLine1: $('#oledLine1'),
    oledLine2: $('#oledLine2'),
    oledLine3: $('#oledLine3'),
    oledFoot: $('#oledFoot'),
    knob: $('#knob'),
    knobIndicator: $('.knob-indicator'),
    powerToggle: $('#powerToggle'),
    biasIndicator: $('#biasIndicator'),
    auxIndicator: $('#auxIndicator'),
    ccSwitcher: $('#ccSwitcher'),
    btnAux: $('#btnAux'),
    statusPill: $('#statusPill'),
    routeBar: $('#routeBar'),
    deviceHint: $('#deviceHint'),
    statChannels: $('#statChannels'),
    statSwitches: $('#statSwitches'),
    statCurrent: $('#statCurrent'),
    pillCurrent: $('#pillCurrent'),
    meshSvg: $('#meshSvg'),
    meshSummary: $('#meshSummary'),
    sensorReadout: $('#sensorReadout'),
    measureBody: $('#measureBody'),
    aiLog: $('#aiLog'),
    prompt: $('#prompt'),
    btnRunAI: $('#btnRunAI'),
    examples: $('#examples'),
    netlist: $('#netlist'),
    manualNetlist: $('#manualNetlist'),
    netlistCount: $('#netlistCount'),
    componentTray: $('#componentTray'),
    manualHint: $('#manualHint'),
    manualPowerOptions: $('#manualPowerOptions'),
    powerOption: $('#powerOption'),
    powerOptionNote: $('#powerOptionNote'),
    partsList: $('#partsList'),
    partsCount: $('#partsCount'),
    courseList: $('#courseList'),
    courseDetail: $('#courseDetail'),
    footerMode: $('#footerMode'),
    toast: $('#toast'),
  };

  const state = {
    power: true,
    userRailTripped: false,
    usbTier: 'usb_c',
    auxPower: false,
    powerOption: 'C',
    mode: 'ai',
    inspectorTab: 'mesh',
    interaction: 'place',
    pendingComponent: null,
    placementTarget: null,
    selectedPartId: null,
    selectedRow: null,
    connectFirstNode: null,
    components: [],
    nets: [],
    meshResult: null,
    sensor: [],
    focusNet: -1,
    faultIndex: 0,
    busy: false,
    course: null,
    courseDone: {},
    oledText: null,
    log: [],
    progress: 0,
    online: false,
  };

  let componentSeq = 1;

  /* ------------------------------------------------------------------ */
  /* power budget helpers                                               */
  /* ------------------------------------------------------------------ */
  function activePowerProfile() {
    const tier = USB_TIERS[state.usbTier] || USB_TIERS.usb_c;
    const limitMa = state.auxPower ? 1000 : tier.limitMa;
    const ledCap = state.auxPower ? 1.0 : tier.ledCap;
    const ledPct = state.auxPower ? 100 : tier.ledPct;
    return { ...tier, limitMa, ledCap, ledPct };
  }

  function totalUserCurrentMa() {
    const { knownCurrentMa, unknownCurrent, powerAvailable } = state.meshResult.power;
    if (!powerAvailable) return 0;
    return unknownCurrent ? null : knownCurrentMa;
  }

  function currentReading(ma, estimated, unit = ' mA', precision = 1) {
    if (ma == null) return '—';
    return `${estimated && ma > 0 ? '≈' : ''}${ma.toFixed(estimated && ma > 0 ? 1 : precision)}${unit}`;
  }

  function netReadings(net, route, voltagePrecision = 1) {
    const valid = route && route.mode !== 'error';
    const connected = valid && !route.jumperRows.length && state.meshResult.power.powerAvailable;
    const current = !valid ? null : !state.meshResult.power.powerAvailable ? 0
      : !route.jumperRows.length || net.manual ? route.current : null;
    return {
      voltage: reading(connected ? net.voltage : null, 'V', voltagePrecision),
      current: currentReading(current, route?.estimatedCurrent),
    };
  }

  function routeStatus() {
    if (state.meshResult.routedNets.some((net) => net.mode === 'error')) return 'ROUTE ERROR';
    if (state.power && state.meshResult.power.overLimit) return 'CC LIMIT';
    if (state.meshResult.stats.jumperCount) return 'JUMPERS REQUIRED';
    return state.meshResult.stats.mosCount ? 'MOS + MESH' : 'MESH PREVIEW';
  }

  function simulateRoutes(nets) {
    return window.MeshTopology.routeAll(nets, {
      powerOption: state.powerOption,
      powerEnabled: state.power && !state.userRailTripped,
      limitMa: activePowerProfile().limitMa,
      parts: state.components.map((part) => {
        const def = ensureComponentDef(part.type, part.label);
        const start = part.col + (part.half === 'lower' ? 30 : 0);
        return {
          rows: pinNamesFor(part, def).map((_, index) => start + index),
          resistanceOhm: part.resistanceOhm,
          forwardVoltage: part.forwardVoltage,
        };
      }),
    });
  }

  function powerRouteDetails(route) {
    const groups = [];
    if (route.mosRows.length) {
      const action = route.rail === 'GND' ? 'MOS 接地' : 'MOS 直出';
      const status = state.meshResult.power.powerAvailable ? '' : '（断开）';
      groups.push(`${action}${status} ${route.mosRows.map(endpointLabel).join('、')}`);
    }
    if (route.jumperRows.length) groups.push(`需跳线 ${route.jumperRows.map(endpointLabel).join('、')}`);
    return groups.join(' · ');
  }

  /* ------------------------------------------------------------------ */
  /* boot & DOM builders                                                */
  /* ------------------------------------------------------------------ */
  function init() {
    buildBoard();
    buildLedStrips();
    buildExamples();
    buildTray();
    buildCourses();
    bindEvents();
    probeAgent();

    const params = new URLSearchParams(window.location.search);
    if (params.get('demo')) {
      applyQueryDemo(params);
    } else {
      loadCircuitInstant('weatherOled');
      log('JumperSmith V1.1（8+2 全双线 Mesh）模拟器已就绪。', 'ok');
      log('已载入 AHT20 + OLED 示例。默认演示 C 档逐排 MOS，I2C 信号走 Mesh。', 'ok');
    }
  }

  async function probeAgent() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 700);
    try {
      const res = await fetch(`${AGENT_API}/api/health`, { signal: controller.signal });
      state.online = res.ok;
    } catch {
      state.online = false;
    } finally {
      clearTimeout(timer);
    }
    if (!state.busy && !state.faultIndex) {
      setStatus(routeStatus());
    }
  }

  function applyQueryDemo(params) {
    const mode = params.get('mode');
    if (mode && ['ai', 'manual', 'course'].includes(mode)) setMode(mode);
    const demo = params.get('demo');
    if (demo && CIRCUITS[demo]) {
      els.prompt.value = CIRCUITS[demo].title;
      const fault = Number(params.get('fault') || 0);
      if (Number.isFinite(fault) && fault > 0) state.faultIndex = clamp(fault, 0, FAULTS.length - 1);
      setTimeout(() => runAI(), 300);
    }
  }

  function buildBoard() {
    els.holeLayer.innerHTML = '';

    // Upper half: C1..C30
    els.holeLayer.appendChild(createHalfGrid('upper', 0));

    // Center trench with column ruler
    const trench = document.createElement('div');
    trench.className = 'board-trench';
    for (let col = 1; col <= 30; col += 1) {
      const tick = document.createElement('span');
      tick.className = 'trench-tick';
      tick.textContent = (col === 1 || col % 5 === 0 || col === 29) ? String(col) : '';
      trench.appendChild(tick);
    }
    els.holeLayer.appendChild(trench);

    // Lower half: C31..C60
    els.holeLayer.appendChild(createHalfGrid('lower', 30));
  }

  function createHalfGrid(half, offset) {
    const halfEl = document.createElement('div');
    halfEl.className = 'half';
    halfEl.dataset.half = half;
    for (let pinRow = 1; pinRow <= 5; pinRow += 1) {
      for (let col = 1; col <= 30; col += 1) {
        const node = offset + col;
        const chip = window.MeshTopology.chipForRow(node);
        const hole = document.createElement('button');
        hole.type = 'button';
        hole.className = 'hole';
        hole.dataset.col = String(col);
        hole.dataset.half = half;
        hole.dataset.row = String(node);
        if (pinRow === (half === 'upper' ? 5 : 1)) hole.dataset.pinPosition = '';
        hole.title = `C${node}（${half === 'upper' ? '上排' : '下排'} 列 ${col} · CH446Q-${chip}）`;
        hole.setAttribute('aria-label', hole.title);
        halfEl.appendChild(hole);
      }
    }
    return halfEl;
  }

  function buildLedStrips() {
    [
      { el: els.ledUpper, offset: 0 },
      { el: els.ledLower, offset: 30 },
    ].forEach(({ el, offset }) => {
      el.innerHTML = '';
      for (let col = 1; col <= 30; col += 1) {
        const row = offset + col;
        const pixel = document.createElement('span');
        pixel.className = 'led-pixel';
        pixel.dataset.row = String(row);
        pixel.title = `RGB LED #${row} (C${row})`;
        el.appendChild(pixel);
      }
    });
  }

  function buildExamples() {
    els.examples.innerHTML = EXAMPLES.map((ex) => (
      `<button class="example-chip" type="button" data-prompt="${escapeHtml(ex.prompt)}">${escapeHtml(ex.label)}</button>`
    )).join('');
  }

  function buildTray() {
    els.componentTray.innerHTML = Object.entries(COMPONENT_DEFS).map(([type, def]) => {
      const high = def.currentMa > 15;
      const maText = def.currentMa > 0 ? `${def.currentMa}mA` : `${def.pins}P`;
      return `<button class="tray-btn" type="button" data-part="${type}" title="${escapeHtml(def.desc)} · ${def.protocol}">
        <span class="part-icon" style="color:${def.color}">${def.icon}</span>
        <span class="part-name">${escapeHtml(def.name)}</span>
        <span class="part-meta${high ? ' high-ma' : ''}">${maText}${high ? ' 低阻供电' : ''}</span>
      </button>`;
    }).join('');
  }

  function buildCourses() {
    els.courseList.innerHTML = COURSES.map((c) => (
      `<button class="course-card" type="button" data-course="${c.id}">
        <div><h3>${c.no} · ${escapeHtml(c.title)}</h3><p>${escapeHtml(c.subtitle)}</p></div>
        <span class="lesson-no">→</span>
      </button>`
    )).join('');
    els.courseDetail.innerHTML = '<div class="empty-state">选择一节课程，查看 8+2 Mesh 与电源分流要点并一键载入。</div>';
  }

  /* ------------------------------------------------------------------ */
  /* UI helpers                                                         */
  /* ------------------------------------------------------------------ */
  function setStatus(text, kind = '') {
    els.statusPill.textContent = text;
    els.statusPill.className = `status-pill ${kind}`.trim();
  }

  function setProgress(pct) {
    state.progress = clamp(Number(pct) || 0, 0, 100);
    els.routeBar.style.width = `${state.progress}%`;
    const wrap = els.routeBar.parentElement;
    if (wrap) wrap.classList.toggle('is-active', state.progress > 0 && state.progress < 100);
  }

  function setOled(line1, line2, line3, foot) {
    state.oledText = { line1, line2, line3, foot };
    renderOled();
  }

  function clearOled() {
    state.oledText = null;
    renderOled();
  }

  function toast(message, kind = '') {
    els.toast.textContent = message;
    els.toast.className = `toast show ${kind}`.trim();
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { els.toast.className = 'toast'; }, 2800);
  }

  function log(message, kind = '') {
    const now = new Date();
    const t = [now.getHours(), now.getMinutes(), now.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
    state.log.push({ t, message, kind });
    if (state.log.length > 60) state.log.shift();
    els.aiLog.innerHTML = state.log.map((item) => (
      `<div class="log-line ${item.kind}"><span class="t">${item.t}</span>${escapeHtml(item.message)}</div>`
    )).join('');
    els.aiLog.scrollTop = els.aiLog.scrollHeight;
  }

  /* ------------------------------------------------------------------ */
  /* master render                                                      */
  /* ------------------------------------------------------------------ */
  function renderAll({ updateParts = true } = {}) {
    state.meshResult = simulateRoutes(state.nets);
    renderPowerChrome();
    renderComponents();
    renderBoardAndLeds();
    const placementPart = activePlacementPart();
    $$('.tray-btn', els.componentTray).forEach((button) => {
      const selected = button.dataset.part === placementPart;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    renderPlacementPreview();
    renderNetlist();
    renderMeshSvg();
    renderTelemetry();
    renderOled();
    if (updateParts) renderPartsList();
    updateKnob();

    els.device.classList.toggle('is-off', !state.power);
    if (!state.busy && !state.faultIndex) {
      const status = state.power ? routeStatus() : 'POWER OFF';
      setStatus(status, ['ROUTE ERROR', 'CC LIMIT'].includes(status) ? 'is-error' : '');
    }
    els.footerMode.textContent = state.busy
      ? 'ROUTING'
      : (!state.power ? 'POWER OFF' : (state.faultIndex ? FAULTS[state.faultIndex].status : (state.online ? 'LOCAL AGENT · MESH PREVIEW' : 'DEMO READY')));
  }

  function renderPowerChrome() {
    const profile = activePowerProfile();
    const totalMa = totalUserCurrentMa();
    const { overLimit: exceedsBudget, knownCurrentMa, powerAvailable, estimatedCurrent } = state.meshResult.power;
    const overLimit = state.power && !state.userRailTripped && exceedsBudget;
    const option = state.powerOption;
    const mosRows = POWER_OPTIONS[option].mosRows;
    const optionNotes = {
      A: '电源长轨跳线。轻载接入矩阵的硬件入口待定。',
      B: `暂用 MOS 示例排 ${mosRows.map(endpointLabel).join('、')}。其余排按实体跳线演示。`,
      C: '默认演示 60 排 MOS。模拟假设每排可独立选择 3.3 V、5 V 或 GND。',
    };
    els.powerOption.value = option;
    els.powerOption.disabled = state.busy;
    els.powerOptionNote.textContent = optionNotes[option];
    els.railBottomMeta.textContent = option === 'A' ? 'A 档 · 物理轨' : `${option} 档 · ${mosRows.length} 排 MOS`;

    els.oledCc.textContent = state.auxPower ? 'AUX 1A' : profile.short;
    els.railBottomReadout.textContent = `LED CAP ${profile.ledPct}% · CC ${profile.ccV}`;
    els.biasIndicator.classList.toggle('on', state.power);
    els.auxIndicator.classList.toggle('on', state.auxPower);
    els.btnAux.classList.toggle('active', state.auxPower);

    $$('.cc-btn', els.ccSwitcher).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tier === state.usbTier);
    });
    const canPickRail = state.mode === 'manual' && !state.busy && ['place', 'connect'].includes(state.interaction);
    $$('[data-rail]').forEach((button) => {
      button.disabled = !canPickRail;
      button.setAttribute('aria-pressed', String(state.connectFirstNode === button.dataset.rail));
    });

    els.railTop.classList.toggle('is-tripped', state.userRailTripped || overLimit);
    if (!state.power) {
      els.railTopReadout.textContent = 'V_USER OFF';
      els.railTopMeta.textContent = 'POWER SWITCH OFF';
    } else if (state.userRailTripped) {
      els.railTopReadout.textContent = 'V_USER OFF · 短路演示';
      els.railTopMeta.textContent = '3V3_SYS ALIVE · SHORT ISOLATED';
    } else if (overLimit) {
      els.railTopReadout.textContent = `V_USER OFF · ${knownCurrentMa.toFixed(0)} / ${profile.limitMa} mA`;
      els.railTopMeta.textContent = '超预算 · MOS 关断';
    } else {
      els.railTopReadout.textContent = `3.30V / 5.00V · ${totalMa == null ? '电流未知' : currentReading(totalMa, estimatedCurrent)}`;
      els.railTopMeta.textContent = state.faultIndex === 2 ? 'TRUE RCB 演示' : '用户电源 · 模拟';
    }

    const stats = state.meshResult ? state.meshResult.stats : { channelsUsed: 0, channelsTotal: 72, totalSwitches: 0 };
    els.statChannels.textContent = `${stats.channelsUsed}/${stats.channelsTotal}`;
    els.statSwitches.textContent = String(stats.totalSwitches);
    els.statCurrent.textContent = `${currentReading(totalMa, estimatedCurrent, '', 0)} / ${profile.limitMa} mA`;
    els.pillCurrent.classList.toggle('is-warn', overLimit || (state.power && !powerAvailable));
  }

  function renderComponents() {
    els.componentLayer.innerHTML = state.components.map((part) => componentCard(part)).join('');
  }

  function componentCard(part, preview = null) {
    const def = ensureComponentDef(part.type, part.label);
    const half = part.half === 'lower' ? 'lower' : 'upper';
    const span = pinNamesFor(part, def).length;
    const visibleSpan = Math.min(span, 31 - part.col);
    const center = (part.col - 1 + visibleSpan / 2) / 30;
    const start = part.col + (half === 'lower' ? 30 : 0);
    const label = part.label || def.name;
    const classes = ['component', `half-${half}`];
    let detail = state.mode === 'manual' ? `C${start}–C${start + span - 1}` : part.value || def.protocol || '';
    let badge = '';
    if (preview) {
      classes.push('is-preview');
      if (preview.blocked) classes.push('is-blocked');
      detail = preview.range;
      badge = `<span class="c-placement-status">${preview.label}</span>`;
    } else {
      if (state.selectedPartId === part.id) classes.push('is-selected');
      if (def.currentMa > 0 && part.forwardVoltage == null) {
        badge = `<span class="c-ma${def.currentMa > 15 ? ' is-high' : ''}">${def.currentMa}mA</span>`;
      }
    }
    const attributes = preview ? '' : `data-part-id="${part.id}" title="${escapeHtml(`${label} · ${detail}`)}"`;
    return `<div class="${classes.join(' ')}" ${attributes} style="--component-center:${center};--component-span:${visibleSpan}">
      <div class="c-main">
        <span class="c-label">${escapeHtml(label)}</span>
        <span class="c-sub">${escapeHtml(detail)}</span>
      </div>
      ${badge}
    </div>`;
  }

  function renderBoardAndLeds() {
    const profile = activePowerProfile();
    const focused = state.focusNet >= 0 ? state.nets[state.focusNet] : null;
    const rowToNet = new Map();
    const failed = new Set(state.meshResult.routedNets.filter((net) => net.mode === 'error').map((net) => net.id));
    const jumperRows = new Set(state.meshResult.routedNets.flatMap((net) => net.jumperRows));
    const { activeMos, powerAvailable } = state.meshResult.power;
    const placedPins = new Map();
    if (state.mode === 'manual') {
      state.components.forEach((part) => {
        const start = part.col + (part.half === 'lower' ? 30 : 0);
        pinNamesFor(part, COMPONENT_DEFS[part.type]).forEach((pin, index) => {
          placedPins.set(start + index, { label: `${part.label} ${pin}`, mark: part.type === 'led' ? (index === 0 ? '+' : '−') : index + 1 });
        });
      });
    }
    state.nets.filter((net) => !failed.has(net.id)).forEach((net) => {
      net.nodes.forEach((row) => {
        if (!rowToNet.has(row)) rowToNet.set(row, net);
      });
    });

    // Update 60 rows of holes
    $$('.hole', els.holeLayer).forEach((hole) => {
      const row = Number(hole.dataset.row);
      const net = rowToNet.get(row);
      const isFocus = Boolean(focused && focused.nodes.includes(row));
      hole.classList.toggle('is-net', Boolean(net));
      hole.classList.toggle('needs-jumper', jumperRows.has(row));
      hole.classList.toggle('has-mos', Object.hasOwn(activeMos, row));
      hole.classList.toggle('is-focus', isFocus);
      hole.classList.toggle('is-selected', state.connectFirstNode === row);
      hole.classList.toggle('is-measured', state.selectedRow === row);
      if (net) hole.style.setProperty('--net-color', net.color);
      else hole.style.removeProperty('--net-color');
      if (hole.hasAttribute('data-pin-position')) {
        const pin = placedPins.get(row);
        if (pin) hole.dataset.pinMark = pin.mark;
        else delete hole.dataset.pinMark;
        hole.setAttribute('aria-label', pin ? `${hole.title} · ${pin.label}` : hole.title);
      }
    });

    // Update 60 per-row RGB LEDs (30 upper + 30 lower)
    $$('.led-pixel', els.device).forEach((pixel) => {
      const row = Number(pixel.dataset.row);
      const net = rowToNet.get(row);
      const isFocus = Boolean(focused && focused.nodes.includes(row));
      const lit = Boolean(net && state.power && (!net.nodes.some(isRail)
        || (powerAvailable && Object.hasOwn(activeMos, row))));
      pixel.classList.toggle('is-on', lit);
      pixel.classList.toggle('is-focus', lit && isFocus);
      if (lit) {
        pixel.style.setProperty('--led-color', net.color);
        pixel.style.setProperty('--led-cap', String(profile.ledCap));
      } else {
        pixel.style.removeProperty('--led-color');
        pixel.style.removeProperty('--led-cap');
      }
    });
  }

  function renderNetlist() {
    els.netlistCount.textContent = `${state.nets.length} net${state.nets.length === 1 ? '' : 's'}`;
    if (!state.nets.length) {
      els.netlist.innerHTML = '<div class="empty-state">暂无连接。点击上方示例或输入一句电路描述。</div>';
      els.manualNetlist.innerHTML = '<div class="empty-state">切到「连接」，依次点两个引脚、孔位或电源轨。</div>';
      return;
    }
    const routedMap = new Map((state.meshResult?.routedNets || []).map((r) => [r.id, r]));
    const markup = state.nets.map((net, index) => {
      const r = routedMap.get(net.id);
      const badgeCls = r ? `badge-${r.mode}` : 'badge-mesh';
      const badgeTxt = r ? r.modeLabel : 'Mesh';
      const ohmTxt = r?.ohm == null ? '' : `~${r.ohm} Ω`;
      const isFocus = state.focusNet === index ? ' is-focus' : '';
      const nodesLabel = net.nodes.map(endpointLabel).join(' · ');
      const readings = netReadings(net, r);
      return `<button type="button" class="net-row${isFocus}" data-net-index="${index}" aria-pressed="${state.focusNet === index}">
        <span class="net-dot" style="--net-color:${net.color}"></span>
        <span class="net-main">
          <span class="net-top">
            <span class="net-name">${escapeHtml(net.name)}</span>
            <span class="mode-badge ${badgeCls}">${escapeHtml(badgeTxt)}</span>
          </span>
          <span class="net-nodes">${escapeHtml(nodesLabel)}</span>
          ${r?.rail ? `<span class="power-detail">${escapeHtml(powerRouteDetails(r))}</span>` : ''}
          ${r?.warning ? `<span class="net-warning">${escapeHtml(r.warning)}</span>` : ''}
        </span>
        <span class="net-right">
          <span>${readings.voltage} · ${readings.current}</span>
          <span class="net-ohm">${ohmTxt}</span>
        </span>
      </button>`;
    }).join('');
    els.netlist.innerHTML = markup;
    els.manualNetlist.innerHTML = markup;
  }

  function meshEdgePath(a, b, parallelOffset = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const x1 = a.x + nx * parallelOffset;
    const y1 = a.y + ny * parallelOffset;
    const x2 = b.x + nx * parallelOffset;
    const y2 = b.y + ny * parallelOffset;

    // Curve non-adjacent same-row or long horizontal core-to-hub edges into the center corridor
    const sameRow = Math.abs(a.y - b.y) < 24;
    const span = Math.abs(a.x - b.x);
    if (sameRow && span > 180) {
      const isUpper = (a.y + b.y) / 2 < 130;
      const bow = (isUpper ? 1 : -1) * Math.min(46, 18 + (span - 180) * 0.085);
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2 + bow + parallelOffset * 0.9;
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  function renderMeshSvg() {
    const { CHIPS, ALL_CHIPS, CHIP_MAX_MA } = window.MeshTopology;
    const mesh = state.meshResult;
    const focusedNet = state.focusNet >= 0 ? state.nets[state.focusNet] : null;
    const parts = [];

    // 1. Subtle background edges (all 28 core-core pairs + 16 hub links)
    Object.values(mesh.edges).forEach((edge) => {
      const a = CHIPS[edge.a];
      const b = CHIPS[edge.b];
      const stroke = edge.kind === 'hub' ? '#d4eae7' : '#e5e0d6';
      const d = meshEdgePath(a, b, 0);
      parts.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${edge.kind === 'hub' ? 1.1 : 0.95}" opacity="0.65" />`);
    });

    // 2. Active routed net segments (with clean parallel offset for stacked paths)
    const pairCount = {};
    mesh.routedNets.forEach((rn) => {
      const dimmed = focusedNet && focusedNet.id !== rn.id;
      const opacity = dimmed ? 0.16 : 0.94;
      rn.segments.forEach((seg) => {
        const a = CHIPS[seg.from];
        const b = CHIPS[seg.to];
        const idx = pairCount[seg.key] || 0;
        pairCount[seg.key] = idx + 1;

        const offsets = [0, -3.6, 3.6, -7.2, 7.2];
        const off = offsets[idx % offsets.length];
        const d = meshEdgePath(a, b, off);
        const dash = seg.isRelay ? ' stroke-dasharray="5 3"' : '';
        const width = dimmed ? 1.5 : (rn.stack >= 2 ? 2.7 : 2.2);
        parts.push(`<path d="${d}" fill="none" stroke="${seg.color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"${dash} />`);
      });
    });

    const { mosCount, jumperCount } = mesh.stats;
    if (mosCount || jumperCount) {
      const mosText = mosCount ? `逐排 MOS ${Object.keys(mesh.power.activeMos).length}/${mosCount} 已接通` : '';
      const jumperText = jumperCount ? `${jumperCount} 个孔位需接实体跳线` : '';
      parts.push(`
        <g transform="translate(56, 8)">
          <rect x="0" y="0" width="656" height="22" rx="6" fill="#fdf0e8" stroke="#f2c9b2" />
          <text x="10" y="14.5" font-family="var(--mono)" font-size="9.5" font-weight="700" fill="#a84218">${[mosText, jumperText].filter(Boolean).join(' · ')}</text>
        </g>
      `);
    }

    // 4. 10 × CH446Q Chip Nodes (A–H Core + I/J Hub)
    ALL_CHIPS.forEach((id) => {
      const c = CHIPS[id];
      const isHub = c.role === 'hub';
      const sw = mesh.chipSwitches[id] || 0;
      const load = mesh.chipLoad[id] || 0;
      const uBusy = mesh.uUsed[id];
      const active = sw > 0 || uBusy;
      const w = isHub ? 108 : 96;
      const h = 50;
      const x = c.x - w / 2;
      const y = c.y - h / 2;
      const fill = isHub ? (active ? '#eef9f7' : '#f4faf9') : (active ? '#ffffff' : '#faf8f4');
      const stroke = uBusy ? '#8262ce' : (active ? (isHub ? '#1fa99a' : '#24282c') : '#d5cfc3');
      const loadRatio = clamp(load / CHIP_MAX_MA, 0, 1);
      const loadColor = load > 80 ? '#d94f4b' : (load > 40 ? '#e86a33' : '#1fa99a');

      parts.push(`
        <g class="mesh-chip" data-chip="${id}" style="cursor:pointer">
          <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="${active ? 1.8 : 1.1}" />
          <text x="${x + 10}" y="${y + 17}" font-family="var(--mono)" font-size="12" font-weight="800" fill="${isHub ? '#0e7268' : '#1b1e21'}">${id}</text>
          <text x="${x + 26}" y="${y + 16.5}" font-family="var(--mono)" font-size="9" fill="#6f757c">${c.label}</text>
          <text x="${x + 10}" y="${y + 31}" font-family="var(--mono)" font-size="8.5" fill="#767b82">SW:${sw} · ${load > 0 ? load.toFixed(1) : '0'}mA</text>
          <rect x="${x + 10}" y="${y + 38}" width="${w - 20}" height="4" rx="2" fill="#eae5dc" />
          <rect x="${x + 10}" y="${y + 38}" width="${((w - 20) * loadRatio).toFixed(1)}" height="4" rx="2" fill="${loadColor}" />
          ${!isHub ? `<circle cx="${x + w - 12}" cy="${y + 13}" r="6" fill="${uBusy ? '#8262ce' : '#ece7de'}" /><text x="${x + w - 12}" y="${y + 16}" text-anchor="middle" font-family="var(--mono)" font-size="8" font-weight="700" fill="${uBusy ? '#fff' : '#827c71'}">u</text>` : ''}
        </g>
      `);
    });

    // Subtle divider caption
    parts.push(`<text x="104" y="228" text-anchor="middle" font-family="var(--mono)" font-size="8.5" fill="#8b8f96">CORE A–D (UPPER) · E–H (LOWER)</text>`);
    parts.push(`<text x="660" y="228" text-anchor="middle" font-family="var(--mono)" font-size="8.5" fill="#1b8378">HUB I / J (ESP32 IO)</text>`);

    els.meshSvg.innerHTML = parts.join('');

    const s = mesh.stats;
    els.meshSummary.textContent = `片间双线 ${s.coreUsed}/${s.coreTotal} · 枢纽 ${s.hubUsed}/${s.hubTotal} · 并联 ${s.stackedNets} · u 借道 ${s.uRelays} · MOS ${s.mosCount} · 跳线 ${s.jumperCount}`;
  }

  function renderTelemetry() {
    if (!state.sensor.length || !state.meshResult.power.powerAvailable) {
      els.sensorReadout.innerHTML = '';
    } else {
      els.sensorReadout.innerHTML = state.sensor.map((s) => (
        `<div class="sensor-chip"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong><small>${escapeHtml(s.unit || '')}</small></div>`
      )).join('');
    }

    if (!state.nets.length) {
      els.measureBody.innerHTML = '<tr><td colspan="6" class="empty">还没有连接。在右侧运行 AI 布线或手动连接。</td></tr>';
      return;
    }

    const routedMap = new Map((state.meshResult?.routedNets || []).map((r) => [r.id, r]));
    els.measureBody.innerHTML = state.nets.map((net) => {
      const r = routedMap.get(net.id);
      const chips = r && !r.rail ? r.chips.join('→') : '';
      const nodes = net.nodes.slice(0, 4).map(endpointLabel).join(', ') + (net.nodes.length > 4 ? '…' : '');
      const badgeCls = r ? `badge-${r.mode}` : 'badge-mesh';
      const badgeTxt = r ? r.modeLabel : 'Mesh';
      const ohmTxt = r?.ohm == null ? '—' : `~${r.ohm} Ω`;
      const readings = netReadings(net, r, 2);
      return `<tr>
        <td><span style="display:inline-flex;align-items:center;gap:6px;font-weight:700"><i class="dot" style="background:${net.color}"></i>${escapeHtml(net.name)}</span></td>
        <td class="mono">${escapeHtml(nodes)} ${chips ? `<span style="color:var(--muted)">(${escapeHtml(chips)})</span>` : ''}</td>
        <td><span class="mode-badge ${badgeCls}">${escapeHtml(badgeTxt)}</span></td>
        <td class="mono">${ohmTxt}</td>
        <td class="mono">${readings.voltage}</td>
        <td class="mono">${readings.current}</td>
      </tr>`;
    }).join('');
  }

  function renderOled() {
    if (!state.power) {
      els.oledLine1.textContent = 'POWER OFF';
      els.oledLine2.textContent = 'V_USER DISABLED';
      els.oledLine3.textContent = '3V3_SYS STANDBY';
      els.oledFoot.textContent = 'OFF';
      return;
    }
    if (state.oledText) {
      els.oledLine1.textContent = state.oledText.line1;
      els.oledLine2.textContent = state.oledText.line2;
      els.oledLine3.textContent = state.oledText.line3;
      els.oledFoot.textContent = state.oledText.foot;
      return;
    }
    if (state.userRailTripped) {
      els.oledLine1.textContent = 'V_USER TRIP';
      els.oledLine2.textContent = 'SHORT ISOLATED';
      els.oledLine3.textContent = 'ESP32 ALIVE';
      els.oledFoot.textContent = 'PROTECTED';
      return;
    }
    if (state.meshResult.power.overLimit) {
      els.oledLine1.textContent = 'CC LIMIT';
      els.oledLine2.textContent = 'V_USER DISABLED';
      els.oledLine3.textContent = '3V3_SYS ALIVE';
      els.oledFoot.textContent = 'POWER BUDGET';
      return;
    }
    const focus = state.focusNet >= 0 ? state.nets[state.focusNet] : null;
    if (focus) {
      const r = state.meshResult?.routedNets.find((x) => x.id === focus.id);
      const readings = netReadings(focus, r, 2);
      els.oledLine1.textContent = `NET ${focus.name}`;
      els.oledLine2.textContent = r?.ohm == null ? focus.nodes.map(endpointLabel).join(',') : `${r.chips.join('-')} ~${r.ohm}R`;
      els.oledLine3.textContent = `${readings.voltage}  ${readings.current}`;
      els.oledFoot.textContent = r ? r.modeLabel.toUpperCase() : 'FOCUSED';
      return;
    }
    const profile = activePowerProfile();
    const totalMa = totalUserCurrentMa();
    els.oledLine1.textContent = '8+2 MESH';
    els.oledLine2.textContent = `${state.nets.length} NETS · ${state.meshResult?.stats.channelsUsed || 0}/72 CH`;
    els.oledLine3.textContent = `I ${currentReading(totalMa, state.meshResult.power.estimatedCurrent, '', 0)}/${profile.limitMa}mA`;
    els.oledFoot.textContent = totalMa > profile.limitMa ? 'CC LIMIT!' : 'BIAS +5/-7V';
  }

  function renderPartsList() {
    els.partsCount.textContent = `${state.components.length} part${state.components.length === 1 ? '' : 's'}`;
    if (!state.components.length) {
      els.partsList.innerHTML = '<div class="empty-state">还没有放置元件。</div>';
      return;
    }
    els.partsList.innerHTML = state.components.map((part) => {
      const def = ensureComponentDef(part.type, part.label);
      const rowStart = part.half === 'lower' ? part.col + 30 : part.col;
      const pins = pinNamesFor(part, def).map((name, index) => {
        const row = rowStart + index;
        return `<button type="button" class="part-pin" data-pin-row="${row}" aria-pressed="${state.connectFirstNode === row}" aria-label="${escapeHtml(`${part.label} ${name} C${row}`)}">${escapeHtml(name)} · C${row}</button>`;
      }).join('');
      const model = part.resistanceOhm != null
        ? `<label class="part-parameter">阻值 <input type="number" min="0.01" step="any" value="${part.resistanceOhm}" data-resistance-part="${part.id}"${state.busy ? ' disabled' : ''}> Ω</label>`
        : part.forwardVoltage != null ? `<span class="part-parameter">正向压降 ≈${part.forwardVoltage.toFixed(1)} V</span>` : '';
      return `<div class="part-row">
        <div>
          <strong>${escapeHtml(part.label || def.name)}</strong>
          <div class="part-pins">${pins}</div>
          ${model}
        </div>
        <button type="button" data-remove-part="${part.id}">移除</button>
      </div>`;
    }).join('');
  }

  function updateKnob() {
    const n = Math.max(state.nets.length, 1);
    const idx = state.focusNet >= 0 ? state.focusNet : 0;
    const angle = (idx / n) * 280 - 140;
    els.knobIndicator.style.transform = `rotate(${angle}deg)`;
  }

  /* ------------------------------------------------------------------ */
  /* circuits & AI routing                                              */
  /* ------------------------------------------------------------------ */
  function ensureComponentDef(moduleId, moduleName) {
    if (!COMPONENT_DEFS[moduleId]) {
      COMPONENT_DEFS[moduleId] = {
        name: moduleName || moduleId,
        pins: 4,
        icon: 'MOD',
        color: '#8262CE',
        protocol: '—',
        currentMa: 10,
        desc: '模块',
      };
    }
    return COMPONENT_DEFS[moduleId];
  }

  function detectCircuit(prompt) {
    const p = String(prompt || '').toLowerCase();
    if (/rfid|rc522|刷卡|门禁|nfc/.test(p)) return 'rfidRelay';
    if (/温湿度|aht20|sht30|天气|humid/.test(p)) return 'weatherOled';
    if (/距离|测距|vl53|tof|避障/.test(p)) return 'distanceAlarm';
    if (/姿态|摇晃|加速度|mpu6050|imu|倾斜/.test(p)) return 'motionAlarm';
    if (/gps|定位|neo6m|nmea|经纬度/.test(p)) return 'gpsOled';
    if (/舵机|servo|sg90|pca9685|扫动/.test(p)) return 'servoSweep';
    if (/灯带|ws2812/.test(p)) return 'ledNightlight';
    if (/夜灯|天黑|光敏|ldr/.test(p)) return 'nightLight';
    if (/按键|按钮|button|switch/.test(p)) return 'buttonLed';
    return 'blink';
  }

  function loadCircuitInstant(circuitKey) {
    const c = CIRCUITS[circuitKey] || CIRCUITS.weatherOled;
    state.components = c.components.map((item) => ({ ...item, id: `c${componentSeq++}` }));
    state.nets = c.nets.map((net) => ({ ...net, nodes: [...net.nodes] }));
    state.sensor = (c.sensor || []).map((s) => ({ ...s }));
    state.focusNet = -1;
    state.selectedRow = null;
    state.oledText = null;
    renderAll();
  }

  function agentEndpoint(node) {
    const column = /^C(\d+)$/.exec(node);
    if (column) return Number(column[1]);
    if (node === '5V' || node === '3V3') return `${node}_USER`;
    return node;
  }

  async function runAIRemote(prompt) {
    state.busy = true;
    els.btnRunAI.disabled = true;
    setStatus('ROUTING', 'is-busy');
    setProgress(12);
    log(`请求本地引擎：${prompt}`);
    setOled('LOCAL AGENT', 'PARSING…', 'MESH PREVIEW', 'BUSY');

    let plan;
    try {
      const res = await fetch(`${AGENT_API}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        state.busy = false;
        els.btnRunAI.disabled = false;
        setProgress(0);
        setStatus('REJECTED', 'is-error');
        setOled('UNSUPPORTED', 'NO MATCH', 'TRY EXAMPLE', 'REJECTED');
        log(`拒绝：${data.error || '无法识别该需求'}`, 'err');
        toast(String(data.error || '引擎拒绝了该需求').split('。')[0], 'err');
        return true;
      }
      plan = data.plan;
    } catch {
      state.online = false;
      state.busy = false;
      els.btnRunAI.disabled = false;
      setProgress(0);
      setStatus('DEMO MODE');
      log('本地 agent 不可达，已切回 V1.1 演示模式。', 'warn');
      return false;
    }

    const route = plan.route || {};
    const placement = (route.placement && route.placement.components) || [];
    const modByUid = {};
    (plan.modules || []).forEach((m) => { modByUid[m.uid] = m; });

    state.components = placement.map((c) => {
      const meta = modByUid[c.ref] || {};
      ensureComponentDef(c.module, meta.name);
      return {
        id: `c${componentSeq++}`,
        type: c.module,
        col: c.start,
        half: c.half || 'upper',
        pinNames: c.pins,
        label: (meta.name || c.module).split(/\s+/)[0].slice(0, 10),
        value: meta.address || meta.bus || '',
      };
    });

    state.nets = (route.nets || []).map((net, i) => {
      const name = net.name || `NET${i + 1}`;
      const nodes = Array.from(new Set((net.nodes || []).map(agentEndpoint)));
      const rail = nodes.find(isRail);
      return {
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + i,
        name,
        color: rail ? railColor(rail) : NODE_COLORS[i % NODE_COLORS.length],
        nodes,
        voltage: rail ? RAILS[rail] : null,
        current: null,
      };
    });

    state.sensor = Object.entries(plan.measurements || {}).map(([k, v]) => ({
      label: k.toUpperCase(),
      value: String(v.value),
      unit: v.unit || '',
    }));

    setProgress(100);
    state.busy = false;
    els.btnRunAI.disabled = false;
    state.focusNet = -1;
    state.oledText = null;
    state.connectFirstNode = null;
    state.faultIndex = 0;
    state.userRailTripped = false;
    renderAll();
    log('已载入本地 Agent 的端点，路径由网页模拟器计算。', 'ok');
    (plan.warnings || []).forEach((warning) => log(warning, 'warn'));
    showRouteResult();
    setTimeout(() => { if (!state.busy) setProgress(0); }, 900);
    return true;
  }

  async function runAI() {
    if (state.busy) return;
    if (!state.power) {
      toast('请先打开硬件电源开关。', 'err');
      return;
    }
    const prompt = els.prompt.value.trim();
    if (!prompt) {
      toast('请先输入电路描述，或点击上方示例。', 'err');
      els.prompt.focus();
      return;
    }
    if (state.online && (await runAIRemote(prompt))) return;

    const circuit = CIRCUITS[detectCircuit(prompt)];
    state.busy = true;
    state.faultIndex = 0;
    state.userRailTripped = false;
    els.btnRunAI.disabled = true;
    setStatus('ROUTING', 'is-busy');
    state.components = [];
    state.nets = [];
    state.sensor = [];
    state.focusNet = -1;
    state.connectFirstNode = null;
    setProgress(10);
    setOled('AI PARSE', '8+2 MESH', 'ANALYZING…', 'BUSY');
    log(`解析意图：${prompt}`);
    renderAll();
    await sleep(220);

    setProgress(35);
    state.components = circuit.components.map((c) => ({ ...c, id: `c${componentSeq++}` }));
    renderAll();
    log(`放置 ${state.components.length} 个模块，按电源 ${state.powerOption} 档和 Mesh 分配路径。`);
    await sleep(200);

    setOled('CH446Q', '10 CHIPS', 'MESH ROUTING…', 'BUSY');
    for (let i = 0; i < circuit.nets.length; i += 1) {
      state.nets.push({ ...circuit.nets[i], nodes: [...circuit.nets[i].nodes] });
      setProgress(40 + ((i + 1) / circuit.nets.length) * 50);
      renderAll();
      await sleep(110);
    }

    state.sensor = (circuit.sensor || []).map((s) => ({ ...s }));
    state.busy = false;
    state.oledText = null;
    els.btnRunAI.disabled = false;
    setProgress(100);
    renderAll();

    showRouteResult();
    setTimeout(() => { if (!state.busy) setProgress(0); }, 900);
  }

  /* ------------------------------------------------------------------ */
  /* manual interaction & probing                                       */
  /* ------------------------------------------------------------------ */
  function showRouteResult() {
    const status = routeStatus();
    const failed = state.meshResult.routedNets.filter((net) => net.mode === 'error');
    setStatus(status, failed.length || status === 'CC LIMIT' ? 'is-error' : '');
    failed.forEach((net) => log(`${net.name}：${net.warning}`, 'err'));
    if (failed.length) toast(`${failed.length} 条 net 未连接，见连接列表。`, 'err');
    else if (status === 'CC LIMIT') toast('已知负载超过当前 USB 档位预算，模拟用户电源已关断。', 'err');
    else if (state.meshResult.stats.jumperCount) toast(`${state.meshResult.stats.jumperCount} 个孔位需要实体跳线。`);
    else if (state.meshResult.stats.mosCount) toast('电源和地由逐排 MOS 接通。', 'ok');
    else toast('Mesh 路径已规划。', 'ok');
  }

  function handleHoleClick(col, half, row) {
    if (state.busy) return;
    if (state.mode === 'manual') {
      if (state.interaction === 'place') {
        placeManualComponent(col, half);
        return;
      }
      if (state.interaction === 'connect') {
        chooseEndpoint(row);
        return;
      }
      if (state.interaction === 'disconnect') {
        disconnectRow(row);
        return;
      }
    }
    probeRow(row);
  }

  function activePlacementPart() {
    return !state.busy && state.mode === 'manual' && state.interaction === 'place' ? state.pendingComponent : null;
  }

  function placementBlock(col, half, span) {
    if (col + span - 1 > 30) return '越界';
    const overlap = state.components.some((part) => {
      if ((part.half || 'upper') !== half) return false;
      const partSpan = pinNamesFor(part, COMPONENT_DEFS[part.type]).length;
      return col < part.col + partSpan && col + span > part.col;
    });
    return overlap ? '已占用' : '';
  }

  function placementAtPointer(event) {
    const half = event.target.closest('.half');
    if (!half) return null;
    const { left, width } = half.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(half).columnGap);
    const col = clamp(1 + Math.floor((event.clientX - left + gap / 2) / ((width + gap) / 30)), 1, 30);
    return { col, half: half.dataset.half };
  }

  function setPlacementTarget(target) {
    const previous = state.placementTarget;
    if (target?.col === previous?.col && target?.half === previous?.half) return;
    state.placementTarget = target;
    renderPlacementPreview();
  }

  function renderPlacementPreview() {
    const type = activePlacementPart();
    const target = type ? state.placementTarget : null;
    $('.half[data-placement]', els.holeLayer)?.removeAttribute('data-placement');
    els.board.classList.toggle('is-placing', Boolean(type));
    els.placementLayer.hidden = !target;
    if (!target) {
      els.board.classList.remove('is-placement-blocked');
      if (type) els.manualHint.textContent = `已选 ${COMPONENT_DEFS[type].name}。移到板上预览，点击或按 Enter 放置，Esc 取消。`;
      return;
    }

    const def = COMPONENT_DEFS[type];
    const { col, half } = target;
    const blocked = placementBlock(col, half, def.pins);
    const start = col + (half === 'lower' ? 30 : 0);
    const range = blocked === '越界' ? `从 C${start} 起 · ${def.pins} 脚` : `C${start}–C${start + def.pins - 1}`;
    const label = blocked || '可放置';
    const targetHalf = $(`.half[data-half="${half}"]`, els.holeLayer);
    targetHalf.style.setProperty('--placement-start', col - 1);
    targetHalf.style.setProperty('--placement-span', Math.min(def.pins, 31 - col));
    targetHalf.dataset.placement = blocked ? 'blocked' : 'valid';
    els.board.classList.toggle('is-placement-blocked', Boolean(blocked));
    els.placementLayer.innerHTML = componentCard({ type, col, half }, { blocked, label, range });
    els.manualHint.textContent = `${def.name} · ${range} · ${label}`;
  }

  function placeManualComponent(col, half) {
    const type = state.pendingComponent;
    if (!type) {
      toast('先在右侧元件盘选择一个元件。', 'err');
      return;
    }
    const def = COMPONENT_DEFS[type];
    const span = def.pins;
    const blocked = placementBlock(col, half, span);
    if (blocked) {
      setPlacementTarget({ col, half });
      toast(blocked === '越界' ? '剩余孔位不足，元件会超出本排边界。' : '这个位置与已放置的元件重叠。', 'err');
      return;
    }
    const part = {
      id: `c${componentSeq++}`,
      type,
      col,
      half,
      label: def.name,
      value: def.protocol,
      resistanceOhm: def.resistanceOhm,
      forwardVoltage: def.forwardVoltage,
    };
    state.components.push(part);
    state.selectedPartId = part.id;
    state.oledText = null;
    state.pendingComponent = null;
    state.placementTarget = null;
    const rowStart = half === 'lower' ? col + 30 : col;
    const range = `C${rowStart}–C${rowStart + span - 1}`;
    log(`手动放置 ${def.name} @ ${range}`);
    els.manualHint.textContent = `已放置 ${def.name}（${range}）。点右侧引脚开始接线，或选择下一个元件。`;
    renderAll();
  }

  function chooseEndpoint(node) {
    const first = state.connectFirstNode;
    let connected = false;
    if (first === node) {
      state.connectFirstNode = null;
      els.manualHint.textContent = '已取消选择。点引脚、孔位或电源轨重新开始。';
    } else if (first === null) {
      state.connectFirstNode = node;
      els.manualHint.textContent = isRail(node)
        ? `已选 ${endpointLabel(node)}。现在点一个元件引脚或孔位。`
        : `已选 ${endpointLabel(node)}。再点引脚、孔位或电源轨。`;
    } else if ((connected = addManualNet(first, node))) {
      state.connectFirstNode = null;
    }
    renderAll();
    if (connected && !state.faultIndex) setStatus(routeStatus());
  }

  function addManualNet(first, second) {
    const endpointNets = state.nets.filter((net) => [first, second].some((node) => !isRail(node) && net.nodes.includes(node)));
    const nodes = [...new Set([first, second, ...endpointNets.flatMap((net) => net.nodes)])];
    const rail = nodes.find(isRail);
    const index = state.nets.length + 1;
    const existing = endpointNets[0];
    if (endpointNets.length === 1 && nodes.length === existing.nodes.length) {
      els.manualHint.textContent = `${endpointLabel(first)} 与 ${endpointLabel(second)} 已在同一条 net 中。`;
      return true;
    }
    const net = {
      id: existing?.id ?? `manual_${componentSeq++}`,
      name: rail ?? existing?.name ?? `NET${index}`,
      color: rail ? railColor(rail) : (existing?.color ?? NODE_COLORS[(index - 1) % NODE_COLORS.length]),
      nodes,
      voltage: rail ? RAILS[rail] : null,
      current: null,
      manual: true,
    };
    const candidate = state.nets.filter((item) => !endpointNets.includes(item)).concat(net);
    const trial = simulateRoutes(candidate);
    const added = trial.routedNets.at(-1);
    const priorErrors = new Set(state.meshResult.routedNets.filter((route) => route.mode === 'error').map((route) => route.id));
    const newError = trial.routedNets.find((route) => route.mode === 'error' && !priorErrors.has(route.id));
    if (added.mode === 'error' || newError) {
      const reason = added.warning || `${newError.name}：${newError.warning}`;
      els.manualHint.textContent = reason;
      toast(reason, 'err');
      return false;
    }
    state.nets = candidate;
    state.meshResult = trial;
    state.focusNet = candidate.length - 1;
    state.oledText = null;
    const message = rail
      ? `${rail} · ${powerRouteDetails(added)}。`
      : `Mesh 已连接 ${endpointLabel(first)} ↔ ${endpointLabel(second)}。`;
    log(message, added.jumperRows.length ? 'warn' : 'ok');
    toast(message);
    els.manualHint.textContent = message;
    return true;
  }

  function disconnectRow(row) {
    let changed = false;
    state.nets.forEach((n) => {
      if (n.nodes.includes(row)) {
        n.nodes = n.nodes.filter((x) => x !== row);
        changed = true;
      }
    });
    state.nets = state.nets.filter((n) => n.nodes.length >= 2);
    if (changed) {
      state.focusNet = -1;
      state.oledText = null;
      log(`已断开 C${row}`, 'warn');
      toast(`已断开 C${row}`);
      renderAll();
      if (!state.faultIndex) setStatus(routeStatus());
    } else {
      toast(`C${row} 当前未连接。`, 'err');
    }
  }

  function probeRow(row) {
    state.selectedRow = row;
    const chip = window.MeshTopology.chipForRow(row);
    const idx = state.nets.findIndex((n) => n.nodes.includes(row));
    if (idx >= 0) {
      state.focusNet = idx;
      const net = state.nets[idx];
      const r = state.meshResult?.routedNets.find((x) => x.id === net.id);
      const readings = netReadings(net, r, 2);
      const ohmTxt = r?.ohm == null ? '' : `~${r.ohm} Ω`;
      setOled(`C${row} · ${net.name}`, `CHIP ${chip} · ${ohmTxt}`, `${readings.voltage}  ${readings.current}`, r?.modeLabel ?? 'PROBE');
      els.deviceHint.textContent = `探针 C${row}（CH446Q-${chip}）：${net.name} · ${r ? r.modeLabel : ''} · ${ohmTxt}`;
      log(`探针 C${row} (CH446Q-${chip}) → ${net.name} ${readings.voltage} / ${readings.current}`);
    } else {
      state.focusNet = -1;
      setOled(`PROBE C${row}`, `CH446Q-${chip}`, 'FLOATING / 0.00V', 'IDLE');
      els.deviceHint.textContent = `探针 C${row}（CH446Q-${chip}）：悬空未连接。`;
    }
    renderAll();
  }

  function measureAll() {
    if (!state.nets.length) {
      toast('还没有连接，请先 AI 布线或手动连接。', 'err');
      return;
    }
    setInspectorTab('telemetry');
    const totalMa = totalUserCurrentMa();
    setOled('SIM PREVIEW', `${state.nets.length} NETS`, `I_USER ${currentReading(totalMa, state.meshResult.power.estimatedCurrent)}`, routeStatus());
    toast('已显示模拟测量与传感器数据。');
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* faults, modes, tabs, courses                                       */
  /* ------------------------------------------------------------------ */
  function cycleFault() {
    if (state.busy) return;
    state.faultIndex = (state.faultIndex + 1) % FAULTS.length;
    const fault = FAULTS[state.faultIndex];
    state.userRailTripped = Boolean(fault.tripUserRail);

    if (fault.id === 'none') {
      state.oledText = null;
      setStatus(routeStatus());
      toast('故障演示已清除。');
      log('故障已清除，三域电源恢复正常。', 'ok');
    } else {
      setStatus(fault.status, 'is-error');
      setOled(fault.status, fault.oled, fault.tripUserRail ? '3V3_SYS ALIVE' : 'PROTECTED', 'FAULT');
      toast(`${fault.label}：${fault.message}`, 'err');
      log(`故障演示 [${fault.label}]：${fault.message}`, 'err');
    }
    renderAll();
  }

  function setMode(mode) {
    if (state.busy) return;
    if (mode !== state.mode) {
      if (state.pendingComponent) els.manualHint.textContent = MANUAL_HINTS[state.interaction];
      state.pendingComponent = null;
      state.placementTarget = null;
    }
    state.mode = mode;
    state.connectFirstNode = null;
    $$('.tab').forEach((t) => {
      const active = t.dataset.tab === mode;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${mode}`));
    renderAll();
  }

  function setInspectorTab(tab) {
    state.inspectorTab = tab;
    $$('.sub-tab').forEach((b) => {
      const active = b.dataset.inspector === tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    $$('.inspector-pane').forEach((p) => p.classList.toggle('active', p.id === `pane-${tab}`));
  }

  function setManualMode(interaction) {
    state.interaction = interaction;
    state.connectFirstNode = null;
    if (interaction !== 'place') state.pendingComponent = null;
    state.placementTarget = null;
    $$('.mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === interaction));
    els.manualHint.textContent = MANUAL_HINTS[interaction];
    renderAll();
  }

  function selectCourse(courseId) {
    const course = COURSES.find((c) => c.id === courseId);
    if (!course) return;
    state.course = course;
    $$('.course-card').forEach((el) => el.classList.toggle('active', el.dataset.course === courseId));
    const done = state.courseDone[courseId] || [];
    els.courseDetail.innerHTML = `
      <h3>${course.no} · ${escapeHtml(course.title)}</h3>
      <div class="course-steps">
        ${course.steps.map((step, i) => `
          <label class="course-step${done.includes(i) ? ' done' : ''}">
            <input type="checkbox" data-step="${i}" ${done.includes(i) ? 'checked' : ''}>
            <span>${escapeHtml(step)}</span>
          </label>`).join('')}
      </div>
      <div class="row-actions" style="margin-top:10px">
        <button class="primary" type="button" data-load-course="${course.id}">载入并布线</button>
      </div>`;
  }

  function resetAll() {
    componentSeq = 1;
    state.power = true;
    state.userRailTripped = false;
    state.faultIndex = 0;
    state.components = [];
    state.nets = [];
    state.sensor = [];
    state.focusNet = -1;
    state.selectedRow = null;
    state.selectedPartId = null;
    state.connectFirstNode = null;
    state.pendingComponent = null;
    state.placementTarget = null;
    state.oledText = null;
    els.manualHint.textContent = MANUAL_HINTS[state.interaction];
    els.prompt.value = '';
    els.powerToggle.checked = true;
    setProgress(0);
    setStatus('MESH PREVIEW');
    renderAll();
    log('画布、Mesh 路径和逐排 MOS 状态已重置。');
    toast('已重置。');
  }

  /* ------------------------------------------------------------------ */
  /* events                                                             */
  /* ------------------------------------------------------------------ */
  function bindEvents() {
    els.powerOption.addEventListener('change', () => {
      const option = els.powerOption.value;
      if (!Object.hasOwn(POWER_OPTIONS, option) || state.busy) return;
      state.powerOption = option;
      state.oledText = null;
      renderAll();
      log(`切换到电源 ${option} 档，已重新计算供电路径。`);
    });
    [els.device, els.manualPowerOptions].forEach((container) => container.addEventListener('click', (e) => {
      const button = e.target.closest('[data-rail]');
      if (!button || button.disabled || state.busy) return;
      if (state.interaction !== 'connect') setManualMode('connect');
      chooseEndpoint(button.dataset.rail);
    }));
    // Breadboard holes
    ['pointermove', 'pointerdown'].forEach((eventName) => {
      els.board.addEventListener(eventName, (event) => {
        if (activePlacementPart()) setPlacementTarget(placementAtPointer(event));
      });
    });
    ['pointerleave', 'pointercancel'].forEach((eventName) => {
      els.board.addEventListener(eventName, () => setPlacementTarget(null));
    });
    els.board.addEventListener('focusin', (event) => {
      const hole = event.target.closest('.hole');
      if (hole && hole.matches(':focus-visible') && activePlacementPart()) {
        setPlacementTarget({ col: Number(hole.dataset.col), half: hole.dataset.half });
      }
    });
    els.board.addEventListener('focusout', (event) => {
      if (!els.board.contains(event.relatedTarget)) setPlacementTarget(null);
    });
    els.board.addEventListener('click', (e) => {
      const hole = e.target.closest('.hole');
      if (activePlacementPart()) {
        const target = e.detail === 0 && hole
          ? { col: Number(hole.dataset.col), half: hole.dataset.half }
          : placementAtPointer(e);
        if (target) placeManualComponent(target.col, target.half);
        return;
      }
      if (!hole) return;
      if (!state.busy && state.mode === 'manual' && state.interaction === 'place'
        && !state.pendingComponent && hole.hasAttribute('data-pin-mark')) {
        setManualMode('connect');
      }
      handleHoleClick(Number(hole.dataset.col), hole.dataset.half, Number(hole.dataset.row));
    });

    // Component badges on board
    els.componentLayer.addEventListener('click', (e) => {
      const compEl = e.target.closest('.component');
      if (!compEl) return;
      state.selectedPartId = compEl.dataset.partId;
      const part = state.components.find((p) => p.id === state.selectedPartId);
      if (part) {
        const def = ensureComponentDef(part.type, part.label);
        const row = part.half === 'lower' ? part.col + 30 : part.col;
        const pins = pinNamesFor(part, def).map((pin, index) => `${pin} · C${row + index}`);
        toast(`${part.label}：${pins.join(' / ')}`);
      }
      renderAll();
    });

    // USB-C CC power tier switcher
    els.ccSwitcher.addEventListener('click', (e) => {
      const btn = e.target.closest('.cc-btn');
      if (!btn) return;
      state.usbTier = btn.dataset.tier;
      const profile = activePowerProfile();
      state.oledText = null;
      log(`切换供电档位：${profile.note}`, 'ok');
      toast(profile.note);
      renderAll();
    });

    // AUX ideal-diode toggle
    els.btnAux.addEventListener('click', () => {
      state.auxPower = !state.auxPower;
      state.oledText = null;
      const msg = state.auxPower ? 'AUX 辅助供电已接入：理想二极管无缝切换，用户侧解锁 1A，LED 全亮度。' : '已断开 AUX，恢复按 USB-C CC 档位动态限功。';
      log(msg, state.auxPower ? 'ok' : 'warn');
      toast(msg, state.auxPower ? 'ok' : '');
      renderAll();
    });

    // Right control tabs
    $$('.tab').forEach((t) => t.addEventListener('click', () => setMode(t.dataset.tab)));

    // Inspector sub-tabs
    $$('.sub-tab').forEach((b) => b.addEventListener('click', () => setInspectorTab(b.dataset.inspector)));

    // Mesh SVG chip click
    els.meshSvg.addEventListener('click', (e) => {
      const chipG = e.target.closest('.mesh-chip');
      if (!chipG) return;
      const id = chipG.dataset.chip;
      const c = window.MeshTopology.CHIPS[id];
      const sw = state.meshResult?.chipSwitches[id] || 0;
      const load = state.meshResult?.chipLoad[id] || 0;
      const uTxt = c.role === 'core' ? (state.meshResult?.uUsed[id] ? 'u列:借道中' : 'u列:空闲') : '外设枢纽';
      setOled(`CH446Q-${id}`, `${c.label}`, `SW:${sw}  ${load.toFixed(0)}/100mA`, uTxt);
      els.deviceHint.textContent = `CH446Q-${id}（${c.label}）：闭合 ${sw} 个开关，估计总电流 ${load.toFixed(1)} mA / 100 mA，${uTxt}。`;
    });

    // AI actions & examples
    $('#btnRunAI').addEventListener('click', runAI);
    $('#btnMeasure').addEventListener('click', measureAll);
    $('#btnManualMeasure').addEventListener('click', measureAll);
    $('#btnFault').addEventListener('click', cycleFault);
    $('#btnReset').addEventListener('click', resetAll);
    $('#btnClearManual').addEventListener('click', resetAll);

    els.examples.addEventListener('click', (e) => {
      const chip = e.target.closest('.example-chip');
      if (!chip) return;
      els.prompt.value = chip.dataset.prompt;
      runAI();
    });

    // Netlist click -> focus net across breadboard, 60 LEDs, OLED & 8+2 Mesh SVG!
    [els.netlist, els.manualNetlist].forEach((list) => list.addEventListener('click', (e) => {
      const row = e.target.closest('[data-net-index]');
      if (!row) return;
      const idx = Number(row.dataset.netIndex);
      state.focusNet = state.focusNet === idx ? -1 : idx;
      state.oledText = null;
      renderAll();
    }));

    // Manual tray & modes
    els.componentTray.addEventListener('click', (e) => {
      const btn = e.target.closest('.tray-btn');
      if (!btn || state.busy) return;
      state.pendingComponent = btn.dataset.part;
      setManualMode('place');
    });

    $('#manualModes').addEventListener('click', (e) => {
      const btn = e.target.closest('.mode');
      if (btn) setManualMode(btn.dataset.mode);
    });

    els.partsList.addEventListener('click', (e) => {
      if (state.busy) return;
      const pin = e.target.closest('[data-pin-row]');
      if (pin) {
        const row = Number(pin.dataset.pinRow);
        if (state.interaction === 'disconnect') disconnectRow(row);
        else if (state.interaction === 'measure') probeRow(row);
        else {
          if (state.interaction !== 'connect') setManualMode('connect');
          chooseEndpoint(row);
        }
        return;
      }
      const btn = e.target.closest('[data-remove-part]');
      if (!btn) return;
      state.components = state.components.filter((p) => p.id !== btn.dataset.removePart);
      state.oledText = null;
      renderAll();
      toast('已移除元件。');
    });

    els.partsList.addEventListener('change', (e) => {
      const input = e.target.closest('[data-resistance-part]');
      if (!input || state.busy) return;
      const part = state.components.find((p) => p.id === input.dataset.resistancePart);
      if (!part) return;
      if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
        input.value = part.resistanceOhm;
        toast('请输入至少 0.01 Ω 的阻值。', 'err');
        return;
      }
      part.resistanceOhm = input.valueAsNumber;
      state.oledText = null;
      renderAll({ updateParts: false });
    });

    // Courses
    els.courseList.addEventListener('click', (e) => {
      const card = e.target.closest('[data-course]');
      if (card) selectCourse(card.dataset.course);
    });
    els.courseDetail.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-load-course]');
      if (!btn) return;
      const course = COURSES.find((c) => c.id === btn.dataset.loadCourse);
      if (!course) return;
      els.prompt.value = course.prompt;
      setMode('ai');
      runAI();
    });
    els.courseDetail.addEventListener('change', (e) => {
      const input = e.target.closest('input[data-step]');
      if (!input || !state.course) return;
      const id = state.course.id;
      const set = new Set(state.courseDone[id] || []);
      if (input.checked) set.add(Number(input.dataset.step));
      else set.delete(Number(input.dataset.step));
      state.courseDone[id] = Array.from(set);
      input.closest('.course-step')?.classList.toggle('done', input.checked);
    });

    // Hardware Encoder Knob
    const stepFocus = (dir) => {
      if (!state.nets.length) {
        toast('还没有 net。先运行 AI 布线。', 'err');
        return;
      }
      state.oledText = null;
      state.focusNet = (state.focusNet + dir + state.nets.length) % state.nets.length;
      renderAll();
    };
    els.knob.addEventListener('click', () => stepFocus(1));
    els.knob.addEventListener('wheel', (e) => {
      e.preventDefault();
      stepFocus(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // Hardware Power Toggle
    els.powerToggle.addEventListener('change', () => {
      state.power = els.powerToggle.checked;
      state.oledText = null;
      if (state.power && state.userRailTripped) {
        state.userRailTripped = false;
        state.faultIndex = 0;
        setStatus(routeStatus());
        toast('V_USER 限流开关已复位。', 'ok');
      }
      log(state.power ? '用户电源开启，LED_5V 延迟上电完成。' : '用户电源关闭。', state.power ? 'ok' : 'warn');
      renderAll();
    });

    // Keyboard shortcuts (ignore when typing in textarea)
    document.addEventListener('keydown', (e) => {
      if (e.target && ['TEXTAREA', 'INPUT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape' && activePlacementPart()) {
        state.pendingComponent = null;
        setManualMode('place');
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); stepFocus(1); }
      if (e.key === 'ArrowUp') { e.preventDefault(); stepFocus(-1); }
      if (e.key.toLowerCase() === 'm') measureAll();
    });
  }

  init();
})();
