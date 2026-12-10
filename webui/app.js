/* JumperSmith V1 Web Simulator
 * 目标：用浏览器模拟真机的核心操作：上电、AI 布线、30 段光带、OLED、
 * 旋钮切换 net、探针测量、手动放置/连接、课程与故障诊断。
 * 注意：这是交互/体验模拟，不是 SPICE 电气仿真。
 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const els = {
    device: $('#device'),
    board: $('#board'),
    holeLayer: $('#holeLayer'),
    componentLayer: $('#componentLayer'),
    netLabelLayer: $('#netLabelLayer'),
    lightLeft: $('#lightLeft'),
    lightRight: $('#lightRight'),
    oledLine1: $('#oledLine1'),
    oledLine2: $('#oledLine2'),
    oledLine3: $('#oledLine3'),
    oledFoot: $('#oledFoot'),
    statusPill: $('#statusPill'),
    prompt: $('#prompt'),
    btnRunAI: $('#btnRunAI'),
    examples: $('#examples'),
    aiLog: $('#aiLog'),
    netlist: $('#netlist'),
    netlistCount: $('#netlistCount'),
    measureBody: $('#measureBody'),
    measureStatus: $('#measureStatus'),
    componentTray: $('#componentTray'),
    manualHint: $('#manualHint'),
    partsList: $('#partsList'),
    partsCount: $('#partsCount'),
    courseList: $('#courseList'),
    courseDetail: $('#courseDetail'),
    knob: $('#knob'),
    knobIndicator: $('.knob-indicator'),
    powerToggle: $('#powerToggle'),
    statNets: $('#statNets'),
    statParts: $('#statParts'),
    statVoltage: $('#statVoltage'),
    statCurrent: $('#statCurrent'),
    footerMode: $('#footerMode'),
    toast: $('#toast'),
    deviceHint: $('#deviceHint'),
    routeBar: $('#routeBar'),
    sensorReadout: $('#sensorReadout'),
  };

  const state = {
    power: true,
    mode: 'ai',
    interaction: 'place',
    pendingComponent: null,
    selectedPartId: null,
    selectedColumn: null,
    connectFirst: null,
    components: [],
    nets: [],
    measurements: {},
    faultIndex: 0,
    busy: false,
    focusNet: 0,
    course: null,
    courseDone: {},
    oledText: null,
    log: [],
    measuredNode: null,
    sensor: [],
    progress: 0,
    online: false,
  };

  let componentSeq = 1;

  // Local agent (python -m agent serve). When reachable, "生成并布线" runs the
  // real recognizer + router instead of replaying a demo template.
  const AGENT_API = 'http://127.0.0.1:8125';

  /* ------------------------------------------------------------------ */
  /* boot                                                               */
  /* ------------------------------------------------------------------ */
  function init() {
    buildBoard();
    buildLightGuide();
    buildExamples();
    buildTray();
    buildCourses();
    bindEvents();
    resetAll();
    log('JumperSmith V1 模拟器已就绪。', 'ok');
    setOled('AI ROUTE', 'READY', '点击右侧开始', 'V1 DEMO');
    applyDemoFromQuery();
    probeAgent();
  }

  async function probeAgent() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    try {
      const res = await fetch(`${AGENT_API}/api/health`, { signal: controller.signal });
      state.online = res.ok;
    } catch (error) {
      state.online = false;
    } finally {
      clearTimeout(timer);
    }
    if (!state.busy && !state.faultIndex) setStatus(state.online ? 'REAL ROUTER' : 'DEMO MODE');
  }

  function applyDemoFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode && ['ai', 'manual', 'course'].includes(mode)) setTimeout(() => setMode(mode), 120);
    const demo = params.get('demo');
    if (!demo || !CIRCUITS[demo]) return;
    const prompts = {
      blink: '点亮一颗 LED，用 220Ω 电阻限流',
      nightLight: '做一个天黑自动亮的小夜灯，5V 供电',
      buttonLed: '按键按下时点亮一颗 LED',
      breathing: '让 LED 像呼吸一样渐变亮灭',
      tempAlarm: '温度过高时蜂鸣器报警，同时亮红灯',
      weatherOled: '读取 AHT20 温湿度并显示到 OLED',
      distanceAlarm: 'VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED',
      motionAlarm: 'MPU6050 检测到摇晃时蜂鸣器报警',
      colorOled: 'TCS34725 读取颜色并显示 RGB 到 OLED',
      rfidRelay: 'RC522 读到白名单卡后继电器吸合 2 秒',
      gpsOled: 'NEO-6M 读取 NMEA 并显示经纬度到 OLED',
      ds18b20Oled: 'DS18B20 读取温度并显示到 OLED',
      servoSweep: 'PCA9685 驱动 SG90 舵机来回扫动',
      ledNightlight: 'LDR 检测到天黑后 WS2812B 灯带亮起',
    };
    els.prompt.value = prompts[demo] || CIRCUITS[demo].title;
    const fault = Number(params.get('fault') || 0);
    if (Number.isFinite(fault) && fault > 0) state.faultIndex = clamp(fault, 0, FAULTS.length - 1);
    setTimeout(() => runAI(), 450);
  }

  function buildBoard() {
    els.holeLayer.innerHTML = '';
    ['upper', 'lower'].forEach((half) => {
      const halfEl = document.createElement('div');
      halfEl.className = 'half';
      for (let row = 1; row <= 5; row += 1) {
        for (let col = 1; col <= 30; col += 1) {
          const hole = document.createElement('button');
          hole.type = 'button';
          hole.className = 'hole';
          hole.dataset.col = String(col);
          hole.dataset.half = half;
          hole.dataset.node = half === 'upper' ? String(col) : String(col + 30);
          hole.title = `列 ${col} · ${half === 'upper' ? '上排' : '下排'} · node ${hole.dataset.node}`;
          hole.setAttribute('aria-label', hole.title);
          halfEl.appendChild(hole);
        }
      }
      els.holeLayer.appendChild(halfEl);
    });
  }

  function buildLightGuide() {
    [els.lightLeft, els.lightRight].forEach((el, side) => {
      el.innerHTML = '';
      for (let i = 0; i < 15; i += 1) {
        const seg = document.createElement('span');
        seg.className = 'light-seg';
        seg.dataset.col = String(side === 0 ? i + 1 : i + 16);
        seg.style.setProperty('--i', String(i));
        el.appendChild(seg);
      }
    });
  }

  function buildExamples() {
    els.examples.innerHTML = EXAMPLES.map((ex) => (
      `<button class="example-chip" type="button" data-prompt="${escapeHtml(ex.prompt)}">${escapeHtml(ex.label)}</button>`
    )).join('');
  }

  function buildTray() {
    els.componentTray.innerHTML = Object.entries(COMPONENT_DEFS).map(([type, def]) => (
      `<button class="tray-btn" type="button" data-part="${type}">
        <span class="part-icon" style="color:${def.color}">${def.icon}</span>
        <span class="part-name">${escapeHtml(def.name)}</span>
        <span class="part-proto">${escapeHtml(def.protocol || '—')}</span>
        <span class="part-pins">${def.pins} PIN</span>
      </button>`
    )).join('');
  }

  function buildCourses() {
    els.courseList.innerHTML = COURSES.map((c) => (
      `<button class="course-card" type="button" data-course="${c.id}">
        <div><h3>${c.no} · ${escapeHtml(c.title)}</h3><p>${escapeHtml(c.subtitle)}</p></div>
        <span class="lesson-no">→</span>
      </button>`
    )).join('');
    els.courseDetail.innerHTML = '<p style="color:var(--muted);font-size:10px;line-height:1.5;margin:0">选一节课，载入示例后跟着步骤做。</p>';
  }

  /* ------------------------------------------------------------------ */
  /* generic UI                                                         */
  /* ------------------------------------------------------------------ */
  function setStatus(text, kind = '') {
    els.statusPill.textContent = text;
    els.statusPill.className = `status-pill ${kind}`.trim();
  }

  function setProgress(pct) {
    state.progress = clamp(Number(pct) || 0, 0, 100);
    if (!els.routeBar) return;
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
    toast._timer = setTimeout(() => {
      els.toast.className = 'toast';
    }, 2600);
  }

  function log(message, kind = '') {
    const now = new Date();
    const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    state.log.push({ t, message, kind });
    if (state.log.length > 40) state.log.shift();
    els.aiLog.innerHTML = state.log.map((item) => (
      `<div class="log-line ${item.kind}"><span class="t">${item.t}</span>${escapeHtml(item.message)}</div>`
    )).join('');
    els.aiLog.scrollTop = els.aiLog.scrollHeight;
  }

  /* ------------------------------------------------------------------ */
  /* rendering                                                          */
  /* ------------------------------------------------------------------ */
  function renderAll() {
    renderComponents();
    renderNets();
    renderLightGuide();
    renderNetLabels();
    renderMeasurements();
    renderSensor();
    renderStats();
    renderOled();
    renderPartsList();
    els.device.classList.toggle('is-off', !state.power);
    els.device.classList.toggle('is-busy', state.busy);
    els.footerMode.textContent = state.busy ? 'ROUTING' : (!state.power ? 'POWER OFF' : (state.faultIndex ? 'DIAGNOSIS' : 'AI READY'));
  }

  function renderComponents() {
    const defs = COMPONENT_DEFS;
    els.componentLayer.innerHTML = state.components.map((part) => {
      const def = defs[part.type] || defs.resistor;
      const pins = def.pins;
      const left = ((part.col - 1) / 30) * 100;
      const width = clamp((pins / 30) * 100 - 1.0, 5.6, 16);
      const selected = state.selectedPartId === part.id ? ' is-selected' : '';
      const fault = state.faultIndex === 1 && part.type === 'led' ? ' style="border-color:#D9534F"' : '';
      return `<div class="component${selected}" data-part-id="${part.id}"${fault} style="left:${left}%;width:${width}%;top:8px">
        <span class="c-icon" style="color:${def.color}">${def.icon}</span>
        <span class="c-label">${escapeHtml(part.label || def.name)}</span>
        <span class="c-proto">${escapeHtml(def.protocol || '—')}</span>
        <span class="c-value">${escapeHtml(part.value || def.desc)}</span>
        <span class="c-pins">${Array.from({ length: pins }, () => '<i class="c-pin"></i>').join('')}</span>
      </div>`;
    }).join('');
  }

  function renderNets() {
    const holeEls = $$('.hole', els.holeLayer);
    holeEls.forEach((hole) => {
      const col = Number(hole.dataset.col);
      const net = state.nets.find((n) => n.nodes.includes(col));
      hole.classList.toggle('is-net', Boolean(net));
      hole.classList.toggle('is-selected', state.selectedColumn === col);
      hole.classList.toggle('is-measured', state.measuredNode === Number(hole.dataset.node));
      if (net) hole.style.setProperty('--net-color', net.color);
      else hole.style.removeProperty('--net-color');
    });
    els.netlistCount.textContent = `${state.nets.length} net${state.nets.length === 1 ? '' : 's'}`;
    if (!state.nets.length) {
      els.netlist.innerHTML = '<div class="net-row" style="color:var(--muted);display:block">还没有 net。运行 AI 或手动连接。</div>';
      return;
    }
    els.netlist.innerHTML = state.nets.map((net) => (
      `<div class="net-row" data-net-id="${net.id}">
        <span class="net-dot" style="--net-color:${net.color}"></span>
        <div><div class="net-name">${escapeHtml(net.name)}</div><div class="net-nodes">${net.nodes.join(' · ')}</div></div>
        <div class="net-value">${formatVoltage(net)} / ${formatCurrent(net)}</div>
      </div>`
    )).join('');
  }

  function renderLightGuide() {
    $$('.light-seg', els.device).forEach((seg) => {
      const col = Number(seg.dataset.col);
      const net = state.nets.find((n) => n.nodes.includes(col));
      if (!net || !state.power) {
        seg.classList.remove('is-on');
        seg.style.background = '';
        seg.style.removeProperty('--seg-color');
        return;
      }
      seg.classList.add('is-on');
      seg.style.setProperty('--seg-color', net.color);
      seg.style.background = net.color;
    });
  }

  function renderNetLabels() {
    els.netLabelLayer.innerHTML = '';
    if (!state.nets.length || state.busy) return;
    const total = state.nets.length;
    state.nets.forEach((net, i) => {
      const col = net.nodes[net.nodes.length - 1] || net.nodes[0];
      const tag = document.createElement('span');
      tag.className = 'net-tag';
      tag.textContent = net.name.replace(/^IO_U\d+_/, '');
      tag.style.left = `${((col - 0.5) / 30) * 100}%`;
      tag.style.top = `calc(50% + ${(i - (total - 1) / 2) * 15}px)`;
      tag.style.setProperty('--tag-color', net.color);
      els.netLabelLayer.appendChild(tag);
    });
  }

  function renderMeasurements() {
    if (!state.nets.length) {
      els.measureBody.innerHTML = '<tr><td colspan="4" class="empty">还没有 net。运行 AI 或手动连接。</td></tr>';
      els.measureStatus.textContent = '等待布线';
      return;
    }
    els.measureBody.innerHTML = state.nets.map((net) => {
      const m = measurementFor(net);
      return `<tr>
        <td><span class="measure-net"><i class="measure-dot" style="--net-color:${net.color}"></i>${escapeHtml(net.name)}</span></td>
        <td style="font-family:var(--mono);font-size:9px;color:var(--muted)">${net.nodes.slice(0, 4).join(' · ')}${net.nodes.length > 4 ? ' …' : ''}</td>
        <td>${m.voltage.toFixed(2)} V</td>
        <td>${m.current.toFixed(1)} mA</td>
      </tr>`;
    }).join('');
    els.measureStatus.textContent = state.faultIndex ? FAULTS[state.faultIndex].label : '测量完成';
  }

  function renderSensor() {
    if (!els.sensorReadout) return;
    if (!state.sensor.length) {
      els.sensorReadout.innerHTML = '<span class="sensor-empty">还没有传感器读数。运行 AI 或载入课程。</span>';
      return;
    }
    els.sensorReadout.innerHTML = state.sensor.map((s) => (
      `<div class="sensor-item"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong><small>${escapeHtml(s.unit || '')}</small></div>`
    )).join('');
  }

  function renderStats() {
    const five = state.nets.find((n) => ['5v', 'p3v3', '3v3'].includes(n.id) || ['5V', '3V3'].includes(n.name));
    const m = five ? measurementFor(five) : null;
    const totalCurrent = state.nets.reduce((sum, n) => {
      if (n.name === 'GND' || n.name === '5V') return sum;
      return sum + measurementFor(n).current;
    }, 0);
    els.statNets.textContent = String(state.nets.length);
    els.statParts.textContent = String(state.components.length);
    els.statVoltage.textContent = state.power ? `${(m ? m.voltage : 5).toFixed(2)} V` : 'OFF';
    els.statCurrent.textContent = state.power ? `${(m ? m.current : totalCurrent).toFixed(1)} mA` : '0 mA';
  }

  function renderOled() {
    if (!state.power) {
      els.oledLine1.textContent = 'POWER OFF';
      els.oledLine2.textContent = 'FLIP SWITCH';
      els.oledLine3.textContent = '—';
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
    if (state.busy) {
      els.oledLine1.textContent = 'AI ROUTING';
      els.oledLine2.textContent = 'BUS ALLOCATION';
      els.oledLine3.textContent = '—';
      els.oledFoot.textContent = 'BUSY';
      return;
    }
    const focus = state.nets[state.focusNet];
    if (focus) {
      const m = measurementFor(focus);
      els.oledLine1.textContent = 'NET ' + focus.name;
      els.oledLine2.textContent = 'NODES ' + focus.nodes.slice(0, 5).join(',');
      els.oledLine3.textContent = `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`;
      els.oledFoot.textContent = state.faultIndex ? 'DIAGNOSIS' : 'KNOB / MEASURE';
      return;
    }
    if (state.selectedColumn) {
      els.oledLine1.textContent = 'PROBE';
      els.oledLine2.textContent = `COL ${state.selectedColumn}`;
      els.oledLine3.textContent = state.measuredNode ? `NODE ${state.measuredNode}` : 'CLICK A COLUMN';
      els.oledFoot.textContent = 'MEASURE';
      return;
    }
    els.oledLine1.textContent = 'AI ROUTE';
    els.oledLine2.textContent = state.components.length ? 'READY TO MEASURE' : 'DESCRIBE A CIRCUIT';
    els.oledLine3.textContent = state.components.length ? 'PRESS MEASURE' : '5.0V / 500mA MAX';
    els.oledFoot.textContent = 'V1 DEMO';
  }

  function renderPartsList() {
    els.partsCount.textContent = `${state.components.length} part${state.components.length === 1 ? '' : 's'}`;
    if (!state.components.length) {
      els.partsList.innerHTML = '<div class="part-row" style="color:var(--muted);display:block">还没有元件。</div>';
      return;
    }
    els.partsList.innerHTML = state.components.map((part) => {
      const def = ensureComponentDef(part.type, part.label);
      return `<div class="part-row" data-part-row="${part.id}">
        <div><strong>${escapeHtml(part.label || def.name)}</strong><div class="meta">${escapeHtml(def.name)} · ${escapeHtml(def.protocol || '—')} · col ${part.col}${part.value ? ' · ' + escapeHtml(part.value) : ''}</div></div>
        <button type="button" data-remove-part="${part.id}" aria-label="删除">删除</button>
      </div>`;
    }).join('');
  }

  function measurementFor(net) {
    const m = state.measurements[net.id] || {};
    return {
      voltage: Number.isFinite(m.voltage) ? m.voltage : net.voltage,
      current: Number.isFinite(m.current) ? m.current : net.current,
    };
  }

  function formatVoltage(net) {
    return `${measurementFor(net).voltage.toFixed(2)}V`;
  }

  function formatCurrent(net) {
    return `${measurementFor(net).current.toFixed(1)}mA`;
  }

  /* ------------------------------------------------------------------ */
  /* AI                                                                 */
  /* ------------------------------------------------------------------ */
  function detectCircuit(prompt) {
    const p = String(prompt || '').toLowerCase();
    if (/rfid|rc522|刷卡|门禁|nfc/.test(p)) return 'rfidRelay';
    if (/温湿度|aht20|sht30|天气|humid/.test(p)) return 'weatherOled';
    if (/距离|测距|vl53|tof|避障/.test(p)) return 'distanceAlarm';
    if (/姿态|摇晃|加速度|mpu6050|imu|倾斜/.test(p)) return 'motionAlarm';
    if (/颜色|rgb|tcs34725|color|色彩/.test(p)) return 'colorOled';
    if (/gps|定位|neo6m|nmea|经纬度/.test(p)) return 'gpsOled';
    if (/ds18b20|防水|水温|1wire|单总线/.test(p)) return 'ds18b20Oled';
    if (/舵机|servo|sg90|pca9685|扫动/.test(p)) return 'servoSweep';
    if (/灯带|ws2812/.test(p)) return 'ledNightlight';
    if (/夜灯|天黑|光敏|ldr/.test(p)) return 'nightLight';
    if (/按键|按钮|button|switch/.test(p)) return 'buttonLed';
    if (/呼吸|渐变|breath/.test(p)) return 'breathing';
    if (/温度过高|报警|蜂鸣|thermo|temp|buzzer/.test(p)) return 'tempAlarm';
    return 'blink';
  }

  /* ------------------------------------------------------------------ */
  /* real router (local agent)                                          */
  /* ------------------------------------------------------------------ */
  const NODE_COLORS = ['#26B5A8', '#4A90D9', '#E8B848', '#8E6BD6', '#5FAF6A', '#E86A33', '#D9534F'];

  function ensureComponentDef(moduleId, moduleName) {
    if (!COMPONENT_DEFS[moduleId]) {
      COMPONENT_DEFS[moduleId] = {
        name: moduleName || moduleId,
        pins: 4,
        icon: 'MOD',
        color: '#8E6BD6',
        protocol: '—',
        desc: '模块',
      };
    }
    return COMPONENT_DEFS[moduleId];
  }

  function nodeToColumn(node) {
    const column = /^C(\d+)$/.exec(node);
    if (column) {
      const n = Number(column[1]);
      return n > 30 ? n - 30 : n;
    }
    if (node === 'GND') return 30;
    return 1;
  }

  function shortLabel(name) {
    const parts = String(name || '').split(/\s+/);
    const first = parts.find((p) => p.length > 1 && !/^[\d.]+V$/i.test(p)) || parts[0] || name;
    return String(first).slice(0, 12);
  }

  function netId(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_');
  }

  async function runAIRemote(prompt) {
    state.busy = true;
    els.btnRunAI.disabled = true;
    setStatus('ROUTING', 'is-busy');
    els.device.classList.add('is-busy');
    clearCircuit();
    state.busy = true;
    setProgress(8);
    log(`提交给本地布线引擎：${prompt}`);
    setOled('AI PARSE', 'LOCAL AGENT', '…', 'BUSY');
    renderAll();

    let plan;
    try {
      const res = await fetch(`${AGENT_API}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        showRefusal(data.error || '引擎拒绝了这个需求');
        return true;
      }
      plan = data.plan;
    } catch (error) {
      state.online = false;
      state.busy = false;
      els.btnRunAI.disabled = false;
      els.device.classList.remove('is-busy');
      log('本地 agent 连接中断，切回演示模式。', 'err');
      setStatus('DEMO MODE');
      return false;
    }
    await renderRemotePlan(plan);
    return true;
  }

  function showRefusal(message) {
    state.busy = false;
    els.btnRunAI.disabled = false;
    els.device.classList.remove('is-busy');
    setProgress(0);
    setStatus('UNSUPPORTED', 'is-error');
    setOled('CANNOT ROUTE', 'NO MATCH', 'TRY AN EXAMPLE', 'REJECTED');
    log(`拒绝：${message}`, 'err');
    toast(String(message).split('。')[0], 'err');
    renderAll();
  }

  async function renderRemotePlan(plan) {
    const route = plan.route || {};
    const placement = (route.placement && route.placement.components) || [];
    const moduleById = {};
    (plan.modules || []).forEach((m) => { moduleById[m.uid] = m; });

    placement.forEach((c) => {
      const meta = moduleById[c.ref] || {};
      ensureComponentDef(c.module, meta.name);
      state.components.push({ type: c.module, col: c.start, label: shortLabel(meta.name || c.module), value: '', id: `c${componentSeq++}` });
    });

    const nets = (route.nets || []).map((net, index) => ({
      id: netId(net.name),
      name: net.name,
      color: net.name.includes('GND')
        ? NET_COLORS.ground
        : net.name.includes('5V')
          ? NET_COLORS.power
          : NODE_COLORS[index % NODE_COLORS.length],
      nodes: Array.from(new Set(net.nodes.map(nodeToColumn))),
      voltage: net.name.includes('5V') ? 5.0 : net.name.includes('GND') ? 0.0 : 3.3,
      current: 0,
      hardwired: Boolean(net.hardwired),
    }));

    const measurements = {};
    nets.forEach((net) => { measurements[net.id] = { voltage: net.voltage, current: net.current }; });

    state.nets = nets;
    state.measurements = measurements;
    state.sensor = Object.entries(plan.measurements || {}).map(([key, value]) => ({
      label: key.toUpperCase(),
      value: String(value.value),
      unit: value.unit || '',
    }));

    for (let i = 0; i < nets.length; i += 1) {
      renderComponents();
      renderNets();
      renderLightGuide();
      setProgress(20 + ((i + 1) / Math.max(nets.length, 1)) * 60);
      await sleep(120);
    }

    const stats = route.stats || {};
    const confidence = (plan.recognition && plan.recognition.confidence) || 0;
    log(`识别完成：置信度 ${confidence}，${(plan.modules || []).length} 个模块`, 'ok');
    log(`布线完成：${stats.signal_nets || 0} 条信号 net，${stats.switches || 0} 个 CH446Q 开关`, 'ok');
    (plan.warnings || []).slice(0, 3).forEach((warning) => log(warning, 'err'));

    setProgress(100);
    const oled = plan.oled || [];
    setOled(oled[0] || 'ROUTED', oled[1] || `${stats.switches || 0} SWITCHES`, oled[2] || '', 'ROUTED');
    state.busy = false;
    els.btnRunAI.disabled = false;
    els.device.classList.remove('is-busy');
    setStatus('ROUTED');
    renderAll();
    toast('已用本地引擎完成真实布线。', 'ok');
    setTimeout(() => { if (!state.busy) setProgress(0); }, 1200);
  }

  async function runAI() {
    if (state.busy) return;
    if (!state.power) {
      toast('先打开电源，再让 AI 布线。', 'err');
      return;
    }
    const prompt = els.prompt.value.trim();
    if (!prompt) {
      toast('先写一句你想做的电路，或点一个示例。', 'err');
      els.prompt.focus();
      return;
    }
    if (state.online && (await runAIRemote(prompt))) return;
    const circuit = CIRCUITS[detectCircuit(prompt)];
    state.busy = true;
    els.btnRunAI.disabled = true;
    setStatus('ROUTING', 'is-busy');
    els.device.classList.add('is-busy');
    clearCircuit();
    setProgress(6);
    log(`解析需求：${prompt}`);
    setOled('AI PARSE', 'INTENT', '…', 'BUSY');
    await sleep(320);
    log(`匹配模板：${circuit.title}`, 'ok');
    setProgress(20);
    setOled('NETLIST', `${circuit.nets.length} NETS`, 'GENERATING…', 'BUSY');
    await sleep(380);

    for (let i = 0; i < circuit.components.length; i += 1) {
      const comp = circuit.components[i];
      state.components.push({ ...comp, id: `c${componentSeq++}` });
      renderComponents();
      setProgress(22 + ((i + 1) / circuit.components.length) * 12);
      log(`放置 ${COMPONENT_DEFS[comp.type].name} @ col ${comp.col}`);
      await sleep(90);
    }

    setOled('CH446Q', '10 CHIPS', 'CLOSING SWITCHES…', 'BUSY');
    for (let i = 0; i < circuit.nets.length; i += 1) {
      const net = circuit.nets[i];
      state.nets.push({ ...net, nodes: [...net.nodes] });
      renderNets();
      renderLightGuide();
      setProgress(36 + ((i + 1) / circuit.nets.length) * 44);
      log(`闭合 ${net.name}：node ${net.nodes.join(', ')}`, 'ok');
      await sleep(140);
    }
    state.measurements = {};
    circuit.nets.forEach((net) => {
      state.measurements[net.id] = { voltage: net.voltage, current: net.current };
    });
    state.sensor = circuit.sensor ? circuit.sensor.map((s) => ({ ...s })) : [];
    setProgress(86);
    applyFault();
    renderAll();
    setProgress(100);
    log('测量完成：电压 / 电流 / 连通性已回读。', 'ok');
    if (state.sensor.length) {
      log(`传感器：${state.sensor.map((s) => `${s.label}=${s.value}${s.unit || ''}`).join(' / ')}`, 'ok');
    }
    if (state.faultIndex) {
      const fault = FAULTS[state.faultIndex];
      log(fault.message, 'err');
      setStatus(fault.status, 'is-error');
      setOled('DIAGNOSIS', fault.oled, 'SEE LOG', 'FAULT');
      toast(fault.message, 'err');
    } else {
      setStatus('AI READY');
      const first = state.nets[0];
      if (first) {
        state.focusNet = 0;
        const m = measurementFor(first);
        setOled('NET ' + first.name, `NODES ${first.nodes.slice(0, 4).join(',')}`, `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`, 'ROUTED');
      }
      toast('布线完成：可以点测量，或旋转旋钮查看 net。', 'ok');
    }
    state.busy = false;
    els.btnRunAI.disabled = false;
    renderAll();
    if (!state.faultIndex) setStatus('AI READY');
    setTimeout(() => {
      if (!state.busy) setProgress(0);
    }, 1200);
  }

  function clearCircuit() {
    state.components = [];
    state.nets = [];
    state.measurements = {};
    state.sensor = [];
    state.selectedPartId = null;
    state.selectedColumn = null;
    state.measuredNode = null;
    state.focusNet = 0;
    state.oledText = null;
    setProgress(0);
    renderAll();
  }

  function applyFault() {
    const fault = FAULTS[state.faultIndex];
    if (!fault || fault.id === 'none') return;
    if (fault.patch) {
      Object.entries(fault.patch).forEach(([netId, patch]) => {
        if (state.measurements[netId]) state.measurements[netId] = { ...state.measurements[netId], ...patch };
      });
    }
    if (fault.powerOff) {
      state.power = false;
      els.powerToggle.checked = false;
      els.device.classList.add('is-off');
    }
  }

  function cycleFault() {
    if (state.busy) return;
    state.faultIndex = (state.faultIndex + 1) % FAULTS.length;
    const fault = FAULTS[state.faultIndex];
    if (fault.powerOff) {
      state.power = false;
      els.powerToggle.checked = false;
      els.device.classList.add('is-off');
    } else {
      state.power = true;
      els.powerToggle.checked = true;
      els.device.classList.remove('is-off');
    }
    if (state.nets.length) {
      state.measurements = {};
      state.nets.forEach((net) => {
        state.measurements[net.id] = { voltage: net.voltage, current: net.current };
      });
      applyFault();
      renderAll();
    }
    if (fault.id === 'none') {
      setStatus('DEVICE READY');
      toast('故障已清除。');
    } else {
      setStatus(fault.status, 'is-error');
      setOled('DIAGNOSIS', fault.oled, 'SEE LOG', 'FAULT');
      toast(`${fault.label}：${fault.message}`, 'err');
      log(`故障演示：${fault.label}`, 'err');
    }
  }

  /* ------------------------------------------------------------------ */
  /* manual                                                             */
  /* ------------------------------------------------------------------ */
  function setMode(mode) {
    if (state.busy) return;
    state.mode = mode;
    $$('.tab').forEach((tab) => {
      tab.classList.remove('active');
      tab.setAttribute('aria-selected', 'false');
    });
    const activeTab = $(`.tab[data-tab="${mode}"]`);
    if (activeTab) {
      activeTab.classList.add('active');
      activeTab.setAttribute('aria-selected', 'true');
    }
    $$('.panel').forEach((panel) => panel.classList.remove('active'));
    const panel = $(`#panel-${mode}`);
    if (panel) panel.classList.add('active');
    els.footerMode.textContent = mode === 'ai' ? 'AI MODE' : mode === 'manual' ? 'MANUAL MODE' : 'COURSE MODE';
    if (mode === 'manual') setManualHint('选择元件放置；或切到“连接”点两列建立 net。');
    if (mode === 'ai') setOled('AI ROUTE', 'READY', 'DESCRIBE', 'AI MODE');
    if (mode === 'course') setOled('COURSE', 'SELECT A LESSON', 'SEE RIGHT PANEL', 'COURSE');
  }

  function setManualMode(mode) {
    state.interaction = mode;
    state.connectFirst = null;
    state.selectedColumn = null;
    $$('.mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    const hints = {
      place: '选择元件放置；或切到“连接”点两列建立 net。',
      connect: '点第一列，再点第二列，建立一条 net。',
      measure: '点击任意列，探针读取该 net 的电压/电流。',
      disconnect: '点击任意列，把它从 net 中断开。',
    };
    setManualHint(hints[mode] || hints.place);
    renderAll();
  }

  function setManualHint(text) {
    els.manualHint.textContent = text;
  }

  function placeComponent(col) {
    const type = state.pendingComponent;
    if (!type) {
      toast('先在元件盘里选一个元件。', 'err');
      return;
    }
    const def = COMPONENT_DEFS[type];
    const span = def.pins;
    const occupied = state.components.some((p) => {
      const pins = COMPONENT_DEFS[p.type].pins;
      return col < p.col + pins && col + span > p.col;
    });
    if (occupied || col + span - 1 > 30) {
      toast('这里放不下：和已有元件重叠，或超出 30 列。', 'err');
      return;
    }
    const part = {
      id: `c${componentSeq++}`,
      type,
      col,
      label: def.name,
      value: def.desc,
    };
    state.components.push(part);
    state.selectedPartId = part.id;
    state.pendingComponent = null;
    $$('.tray-btn').forEach((b) => b.classList.remove('active'));
    renderAll();
    log(`手动放置 ${def.name} @ col ${col}`);
    setManualHint(`已放置 ${def.name}（col ${col}）。继续放置，或切到“连接”。`);
  }

  function handleBoardClick(col, node) {
    if (state.busy) return;
    if (state.mode === 'manual') {
      if (state.interaction === 'place') {
        placeComponent(col);
        return;
      }
      if (state.interaction === 'connect') {
        if (!state.connectFirst) {
          state.connectFirst = col;
          state.selectedColumn = col;
          renderAll();
          setManualHint(`第一列：${col}。再点一列完成连接。`);
          return;
        }
        if (state.connectFirst === col) {
          toast('请选择另一列。', 'err');
          return;
        }
        createManualNet([state.connectFirst, col]);
        state.connectFirst = null;
        state.selectedColumn = null;
        renderAll();
        return;
      }
      if (state.interaction === 'measure') {
        measureColumn(col, node);
        return;
      }
      if (state.interaction === 'disconnect') {
        disconnectColumn(col);
        return;
      }
    }
    measureColumn(col, node);
  }

  function createManualNet(nodes) {
    const existing = state.nets.find((n) => nodes.every((node) => n.nodes.includes(node)));
    if (existing) {
      toast('这两列已经在同一个 net 里。', 'err');
      return;
    }
    const palette = [NET_COLORS.teal, NET_COLORS.blue, NET_COLORS.purple, NET_COLORS.yellow, NET_COLORS.green, NET_COLORS.red];
    const color = palette[state.nets.length % palette.length];
    const id = `net${state.nets.length + 1}`;
    state.nets.push({
      id,
      name: `NET${state.nets.length + 1}`,
      color,
      nodes: [...nodes],
      voltage: 0,
      current: 0,
    });
    state.measurements[id] = { voltage: 0, current: 0 };
    log(`手动连接：${nodes.join(' ↔ ')}`, 'ok');
    setManualHint(`已建立 ${id}：${nodes.join(' ↔ ')}。`);
    toast(`已连接 node ${nodes.join(' ↔ ')}`, 'ok');
  }

  function disconnectColumn(col) {
    let changed = false;
    state.nets.forEach((net) => {
      if (net.nodes.includes(col)) {
        net.nodes = net.nodes.filter((n) => n !== col);
        changed = true;
      }
    });
    state.nets = state.nets.filter((net) => net.nodes.length >= 2);
    if (changed) {
      log(`断开 col ${col}`, 'warn');
      toast(`已断开 col ${col}`);
      renderAll();
    } else {
      toast('这一列没有连接。', 'err');
    }
  }

  function measureColumn(col, node) {
    state.selectedColumn = col;
    state.measuredNode = Number(node);
    const net = state.nets.find((n) => n.nodes.includes(col));
    if (net) {
      state.focusNet = state.nets.indexOf(net);
      const m = measurementFor(net);
      setOled('NET ' + net.name, `NODE ${node} / COL ${col}`, `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`, 'PROBE');
      log(`探针：col ${col} → ${net.name} ${m.voltage.toFixed(2)}V / ${m.current.toFixed(1)}mA`);
      els.measureStatus.textContent = `探针 col ${col}`;
    } else {
      setOled('PROBE', `COL ${col}`, 'FLOATING / 0.00V', 'NO NET');
      log(`探针：col ${col} 悬空（no net）`, 'warn');
      els.measureStatus.textContent = `col ${col} 悬空`;
    }
    renderAll();
  }

  function measureAll() {
    if (!state.nets.length) {
      toast('还没有 net。先 AI 布线或手动连接。', 'err');
      return;
    }
    if (!state.power) {
      toast('先打开电源。', 'err');
      return;
    }
    state.focusNet = 0;
    const first = state.nets[0];
    const m = measurementFor(first);
    setOled('MEASURE', `${state.nets.length} NETS`, `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`, 'DONE');
    log(`测量全部：${state.nets.length} nets`, 'ok');
    els.measureStatus.textContent = '测量完成';
    toast('测量完成，右侧表格已更新。', 'ok');
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* courses                                                            */
  /* ------------------------------------------------------------------ */
  function selectCourse(courseId) {
    const course = COURSES.find((c) => c.id === courseId);
    if (!course) return;
    state.course = course;
    $$('.course-card').forEach((el) => el.classList.toggle('active', el.dataset.course === courseId));
    const done = state.courseDone[courseId] || [];
    els.courseDetail.innerHTML = `
      <h3>${course.no} · ${escapeHtml(course.title)}</h3>
      <p style="color:var(--muted);font-size:10px;line-height:1.5;margin:0 0 8px">${escapeHtml(course.subtitle)} · ${escapeHtml(course.goal || '')}</p>
      <div class="course-steps">
        ${course.steps.map((step, i) => `
          <label class="course-step ${done.includes(i) ? 'done' : ''}">
            <input type="checkbox" data-step="${i}" ${done.includes(i) ? 'checked' : ''}>
            <span>${escapeHtml(step)}</span>
          </label>`).join('')}
      </div>
      <div class="row-actions" style="margin-top:9px">
        <button class="primary" type="button" data-load-course="${course.id}">载入示例并布线</button>
      </div>`;
    setOled('COURSE', course.no + ' ' + course.title, 'LOAD TO START', 'READY');
  }

  function loadCourse(courseId) {
    const course = COURSES.find((c) => c.id === courseId);
    if (!course) return;
    state.course = course;
    els.prompt.value = course.prompt;
    setMode('ai');
    runAI();
  }

  function toggleCourseStep(step, checked) {
    if (!state.course) return;
    const id = state.course.id;
    const set = new Set(state.courseDone[id] || []);
    if (checked) set.add(step); else set.delete(step);
    state.courseDone[id] = Array.from(set);
    const label = $(`.course-step input[data-step="${step}"]`)?.closest('.course-step');
    if (label) label.classList.toggle('done', checked);
  }

  /* ------------------------------------------------------------------ */
  /* events                                                             */
  /* ------------------------------------------------------------------ */
  function bindEvents() {
    els.board.addEventListener('click', (event) => {
      const hole = event.target.closest('.hole');
      if (!hole) return;
      handleBoardClick(Number(hole.dataset.col), Number(hole.dataset.node));
    });

    $$('.tab').forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.tab)));

    els.examples.addEventListener('click', (event) => {
      const chip = event.target.closest('.example-chip');
      if (!chip) return;
      els.prompt.value = chip.dataset.prompt;
      runAI();
    });

    $('#btnRunAI').addEventListener('click', runAI);
    $('#btnMeasure').addEventListener('click', measureAll);
    $('#btnManualMeasure').addEventListener('click', measureAll);
    $('#btnFault').addEventListener('click', cycleFault);
    $('#btnReset').addEventListener('click', resetAll);
    $('#btnClearManual').addEventListener('click', () => {
      clearCircuit();
      log('清空画布。');
      toast('已清空。');
    });
    $('#btnDocs').addEventListener('click', () => {
      window.open('../docs/product-overview.md', '_blank');
    });

    els.componentTray.addEventListener('click', (event) => {
      const btn = event.target.closest('.tray-btn');
      if (!btn) return;
      state.pendingComponent = btn.dataset.part;
      state.interaction = 'place';
      $$('.tray-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'place'));
      setManualHint(`已选择 ${COMPONENT_DEFS[btn.dataset.part].name}。点击板子上的列放置。`);
    });

    $('#manualModes').addEventListener('click', (event) => {
      const btn = event.target.closest('.mode');
      if (!btn) return;
      setManualMode(btn.dataset.mode);
    });

    els.partsList.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-remove-part]');
      if (!btn) return;
      state.components = state.components.filter((p) => p.id !== btn.dataset.removePart);
      if (state.selectedPartId === btn.dataset.removePart) state.selectedPartId = null;
      renderAll();
      toast('已删除元件。');
    });

    els.componentLayer.addEventListener('click', (event) => {
      const part = event.target.closest('.component');
      if (!part) return;
      state.selectedPartId = part.dataset.partId;
      renderAll();
      const comp = state.components.find((p) => p.id === part.dataset.partId);
      if (comp) toast(`${COMPONENT_DEFS[comp.type].name} @ col ${comp.col}`);
    });

    els.netlist.addEventListener('click', (event) => {
      const row = event.target.closest('[data-net-id]');
      if (!row) return;
      const index = state.nets.findIndex((n) => n.id === row.dataset.netId);
      if (index >= 0) {
        state.focusNet = index;
        renderAll();
        const net = state.nets[index];
        const m = measurementFor(net);
        setOled('NET ' + net.name, `NODES ${net.nodes.slice(0, 5).join(',')}`, `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`, 'SELECTED');
      }
    });

    els.courseList.addEventListener('click', (event) => {
      const card = event.target.closest('[data-course]');
      if (!card) return;
      selectCourse(card.dataset.course);
      setMode('course');
    });

    els.courseDetail.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-load-course]');
      if (btn) loadCourse(btn.dataset.loadCourse);
    });
    els.courseDetail.addEventListener('change', (event) => {
      const input = event.target.closest('input[data-step]');
      if (!input) return;
      toggleCourseStep(Number(input.dataset.step), input.checked);
    });

    els.knob.addEventListener('click', () => {
      if (!state.nets.length) {
        toast('还没有 net。先运行 AI。', 'err');
        return;
      }
      state.focusNet = (state.focusNet + 1) % state.nets.length;
      updateKnob();
      renderAll();
      const net = state.nets[state.focusNet];
      const m = measurementFor(net);
      setOled('NET ' + net.name, `NODES ${net.nodes.slice(0, 5).join(',')}`, `${m.voltage.toFixed(2)}V  ${m.current.toFixed(1)}mA`, 'KNOB');
    });
    els.knob.addEventListener('wheel', (event) => {
      if (!state.nets.length) return;
      event.preventDefault();
      const dir = event.deltaY > 0 ? 1 : -1;
      state.focusNet = (state.focusNet + dir + state.nets.length) % state.nets.length;
      updateKnob();
      renderAll();
    }, { passive: false });

    els.powerToggle.addEventListener('change', () => {
      state.power = els.powerToggle.checked;
      if (!state.power) {
        setOled('POWER OFF', 'FLIP SWITCH', '—', 'OFF');
        log('电源关闭。', 'warn');
      } else {
        clearOled();
        log('电源开启。', 'ok');
        if (state.faultIndex === 3) {
          state.faultIndex = 0;
          setStatus('DEVICE READY');
          toast('电源已恢复；短路故障已清除。');
        }
      }
      renderAll();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (!state.nets.length) return;
        event.preventDefault();
        const dir = event.key === 'ArrowDown' ? 1 : -1;
        state.focusNet = (state.focusNet + dir + state.nets.length) % state.nets.length;
        updateKnob();
        renderAll();
      }
      if (event.key.toLowerCase() === 'm') measureAll();
    });
  }

  function updateKnob() {
    if (!els.knobIndicator) return;
    const angle = state.nets.length ? (state.focusNet / state.nets.length) * 300 - 150 : 0;
    els.knobIndicator.style.transform = `rotate(${angle}deg)`;
  }

  function resetAll() {
    componentSeq = 1;
    state.power = true;
    state.mode = 'ai';
    state.interaction = 'place';
    state.pendingComponent = null;
    state.selectedPartId = null;
    state.selectedColumn = null;
    state.connectFirst = null;
    state.components = [];
    state.nets = [];
    state.measurements = {};
    state.sensor = [];
    state.progress = 0;
    state.faultIndex = 0;
    state.busy = false;
    state.focusNet = 0;
    state.course = null;
    state.courseDone = {};
    state.oledText = null;
    state.log = [];
    state.measuredNode = null;
    els.prompt.value = '';
    els.powerToggle.checked = true;
    els.btnRunAI.disabled = false;
    els.device.classList.remove('is-off', 'is-busy');
    $$('.tray-btn').forEach((b) => b.classList.remove('active'));
    $$('.mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'place'));
    $$('.course-card').forEach((b) => b.classList.remove('active'));
    setMode('ai');
    setManualMode('place');
    setStatus('DEVICE READY');
    buildCourses();
    updateKnob();
    renderAll();
    els.aiLog.innerHTML = '';
  }

  init();
})();
