/* JumperSmith V1.1 — 8+2 Full Double-Line Mesh Topology Model & Router (Client Simulator)
 *
 * 10 × CH446Q (80 switchable Y nodes):
 *   Core A..D (Upper rows): A=C1..7+uA, B=C8..14+uB, C=C15..21+uC, D=C22..28+uD
 *   Core E..H (Lower rows): E=C31..37+uE, F=C38..44+uF, G=C45..51+uG, H=C52..58+uH
 *   Hub I (Upper edge + GPIO): C29, C30, G4..G9
 *   Hub J (Lower edge + IO/ADC): C59, C60, G10..G11, M0..M3
 *
 * 72 physical X channels:
 *   - 28 core-core pairs × 2 dedicated lines = 56 inter-core lines
 *   - 8 core chips × 2 hub lines (1→I, 1→J)  = 16 hub lines
 *
 * Electrical rules (+5V / -7V bias, 12V span):
 *   - Single switch ~45 Ω; two-switch chip-to-chip hop ~90 Ω
 *   - MOS power switches connect user rails to rows separately from the CH446Q.
 */
(() => {
  'use strict';

  const CORE_CHIPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const HUB_CHIPS = ['I', 'J'];
  const ALL_CHIPS = [...CORE_CHIPS, ...HUB_CHIPS];

  const CHIPS = {
    A: { id: 'A', role: 'core', half: 'upper', rows: [1, 2, 3, 4, 5, 6, 7], uNode: 'uA', label: 'C1–7', x: 104, y: 74 },
    B: { id: 'B', role: 'core', half: 'upper', rows: [8, 9, 10, 11, 12, 13, 14], uNode: 'uB', label: 'C8–14', x: 240, y: 74 },
    C: { id: 'C', role: 'core', half: 'upper', rows: [15, 16, 17, 18, 19, 20, 21], uNode: 'uC', label: 'C15–21', x: 376, y: 74 },
    D: { id: 'D', role: 'core', half: 'upper', rows: [22, 23, 24, 25, 26, 27, 28], uNode: 'uD', label: 'C22–28', x: 512, y: 74 },
    E: { id: 'E', role: 'core', half: 'lower', rows: [31, 32, 33, 34, 35, 36, 37], uNode: 'uE', label: 'C31–37', x: 104, y: 186 },
    F: { id: 'F', role: 'core', half: 'lower', rows: [38, 39, 40, 41, 42, 43, 44], uNode: 'uF', label: 'C38–44', x: 240, y: 186 },
    G: { id: 'G', role: 'core', half: 'lower', rows: [45, 46, 47, 48, 49, 50, 51], uNode: 'uG', label: 'C45–51', x: 376, y: 186 },
    H: { id: 'H', role: 'core', half: 'lower', rows: [52, 53, 54, 55, 56, 57, 58], uNode: 'uH', label: 'C52–58', x: 512, y: 186 },
    I: { id: 'I', role: 'hub', half: 'upper', rows: [29, 30], extras: ['G4', 'G5', 'G6', 'G7', 'G8', 'G9'], label: 'C29–30 · IO', x: 660, y: 92 },
    J: { id: 'J', role: 'hub', half: 'lower', rows: [59, 60], extras: ['G10', 'G11', 'M0', 'M1', 'M2', 'M3'], label: 'C59–60 · ADC', x: 660, y: 168 },
  };

  const ROW_TO_CHIP = {};
  ALL_CHIPS.forEach((id) => {
    CHIPS[id].rows.forEach((r) => { ROW_TO_CHIP[r] = id; });
  });

  const SWITCH_OHM = 45;
  const LIGHT_LOAD_THRESHOLD_MA = 15;
  const SWITCH_CONTINUOUS_MA = 10;
  const CHIP_MAX_MA = 100;
  const RAILS = { '5V_USER': 5, '3V3_USER': 3.3, GND: 0 };
  const POWER_OPTIONS = {
    A: { mosRows: [] },
    B: { mosRows: [1, 2, 3, 15, 16, 17, 31, 32, 33, 45, 46, 47] },
    C: { mosRows: Array.from({ length: 60 }, (_, index) => index + 1) },
  };

  function pairKey(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }

  function buildEdges() {
    const edges = {};
    // 28 core-core pairs × 2 dedicated lines = 56
    for (let i = 0; i < CORE_CHIPS.length; i += 1) {
      for (let j = i + 1; j < CORE_CHIPS.length; j += 1) {
        const a = CORE_CHIPS[i];
        const b = CORE_CHIPS[j];
        edges[pairKey(a, b)] = { a, b, capacity: 2, kind: 'core', used: [] };
      }
    }
    // 8 cores × 2 hub lines (1 to I, 1 to J) = 16
    CORE_CHIPS.forEach((c) => {
      edges[pairKey(c, 'I')] = { a: c, b: 'I', capacity: 1, kind: 'hub', used: [] };
      edges[pairKey(c, 'J')] = { a: c, b: 'J', capacity: 1, kind: 'hub', used: [] };
    });
    return edges;
  }

  function chipForRow(row) {
    return ROW_TO_CHIP[row];
  }

  function isRail(node) {
    return Object.hasOwn(RAILS, node);
  }

  function chipForNode(node) {
    if (typeof node === 'number') return chipForRow(node);
    return HUB_CHIPS.find((hub) => CHIPS[hub].extras.includes(node));
  }

  function traceManualLoads(nets, parts, mosRows, owners) {
    const netByRow = new Map();
    const pinsByRow = new Map();
    const railLoads = new Map();
    const meshLoads = new Map();
    nets.forEach((net) => (net.nodes || []).forEach((node) => netByRow.set(node, net)));
    parts.forEach((part) => part.rows.forEach((row) => {
      const pins = pinsByRow.get(row) || [];
      pins.push(part);
      pinsByRow.set(row, pins);
    }));

    // Trace an isolated LED and resistor in series, with one Mesh net between them.
    // A null branch is unknown. A branch without a Mesh id is an open circuit.
    function trace(rail, row) {
      if (!mosRows.includes(row)) return {};
      const firstPins = pinsByRow.get(row) || [];
      if (!firstPins.length) return {};
      const [first] = firstPins;
      if (firstPins.length !== 1 || first.rows.length !== 2
        || !(first.resistanceOhm > 0 || first.forwardVoltage > 0)) return null;
      const firstExit = first.rows.find((pin) => pin !== row);
      const middle = netByRow.get(firstExit);
      if (!middle) return {};
      if (!middle.manual || middle.current != null || owners.get(firstExit) !== 1
        || (pinsByRow.get(firstExit) || []).length !== 1
        || middle.nodes.length !== 2 || middle.nodes.some(isRail)) return null;

      const secondEntry = middle.nodes.find((node) => node !== firstExit);
      if (typeof secondEntry !== 'number' || owners.get(secondEntry) !== 1) return null;
      const secondPins = pinsByRow.get(secondEntry) || [];
      if (!secondPins.length) return {};
      const [second] = secondPins;
      if (secondPins.length !== 1 || second.rows.length !== 2 || first === second) return null;
      const led = first.forwardVoltage > 0 ? first : second;
      const resistor = led === first ? second : first;
      if (!(led.forwardVoltage > 0 && resistor.resistanceOhm > 0)) return null;

      const secondExit = second.rows.find((pin) => pin !== secondEntry);
      const end = netByRow.get(secondExit);
      if (!end) return {};
      const endRails = end.nodes.filter(isRail);
      if (!end.manual || end.current != null || owners.get(secondExit) !== 1
        || (pinsByRow.get(secondExit) || []).length !== 1 || endRails.length !== 1
        || end.nodes.some((node) => !isRail(node) && !chipForRow(node))) return null;
      const [endRail] = endRails;
      if ((rail === 'GND') === (endRail === 'GND')) return null;
      if (!mosRows.includes(secondExit)) return {};

      const positivePin = led === first
        ? (rail === 'GND' ? firstExit : row)
        : (rail === 'GND' ? secondExit : secondEntry);
      const supplyVoltage = Math.max(RAILS[rail], RAILS[endRail]);
      const driveVoltage = led.rows[0] === positivePin ? Math.max(0, supplyVoltage - led.forwardVoltage) : 0;
      meshLoads.set(middle.id, { driveVoltage, resistanceOhm: resistor.resistanceOhm });
      return { meshId: middle.id };
    }

    for (const net of nets) {
      if (!net.manual || net.current != null) continue;
      const rails = net.nodes.filter(isRail);
      if (rails.length !== 1) continue;
      const rows = net.nodes.filter((node) => !isRail(node));
      railLoads.set(net.id, rows.map((row) => owners.get(row) === 1 ? trace(rails[0], row) : null));
    }
    return { meshLoads, railLoads };
  }

  function routeAll(nets, options = {}) {
    const edges = buildEdges();
    const { mosRows } = POWER_OPTIONS[options.powerOption ?? 'C'];
    const chipLoad = {};
    const chipSwitches = {};
    const uUsed = {};
    const hubLocalLines = { I: 0, J: 0 };
    ALL_CHIPS.forEach((id) => {
      chipLoad[id] = 0;
      chipSwitches[id] = 0;
      uUsed[id] = false;
    });

    const routedNets = [];
    let totalSwitches = 0;
    let stackedNets = 0;
    let uRelays = 0;
    const mosAssignments = {};
    let jumperCount = 0;

    function findPath(src, dst, available, relays) {
      const queue = [[src]];
      const visited = new Set([src]);
      while (queue.length) {
        const path = queue.shift();
        const curr = path[path.length - 1];
        if (available(pairKey(curr, dst))) return [...path, dst];
        for (const next of CORE_CHIPS) {
          if (visited.has(next) || next === dst || !relays.has(next) || !available(pairKey(curr, next))) continue;
          visited.add(next);
          queue.push([...path, next]);
        }
      }
      return null;
    }

    const owners = new Map();
    nets.forEach((net) => {
      for (const node of new Set(net.nodes || [])) {
        if (!isRail(node)) owners.set(node, (owners.get(node) || 0) + 1);
      }
    });
    const { meshLoads, railLoads } = traceManualLoads(nets, options.parts ?? [], mosRows, owners);

    nets.forEach((net) => {
      let current = net.current ?? null;
      const manualLoad = meshLoads.get(net.id);
      const nodes = [...new Set(net.nodes || [])];
      const rails = nodes.filter(isRail);
      const terminals = nodes.filter((node) => !isRail(node));
      const chips = [...new Set(terminals.map(chipForNode).filter(Boolean))];
      const result = { id: net.id, name: net.name, color: net.color, chips, current,
        mode: 'error', modeLabel: '未连接', stack: 0, ohm: null, switches: 0,
        segments: [], relayChips: [], mosRows: [], jumperRows: [], warning: '' };
      routedNets.push(result);

      if (rails.length > 1 || (rails.length && terminals.some((node) => typeof node !== 'number'))) {
        result.warning = '禁止直接连接不同电源轨或板载信号端点';
        return;
      }
      if (nodes.length < 2 || terminals.some((node) => !chipForNode(node))) {
        result.warning = '端点不完整或无法在此板型上定位';
        return;
      }
      if (terminals.some((node) => owners.get(node) > 1)) {
        result.warning = '同一导电排或外设引脚属于多条 net';
        return;
      }
      if (rails.length) {
        const [rail] = rails;
        result.rail = rail;
        result.mosRows = terminals.filter((row) => mosRows.includes(row));
        result.jumperRows = terminals.filter((row) => !mosRows.includes(row));
        result.mosRows.forEach((row) => { mosAssignments[row] = rail; });
        jumperCount += result.jumperRows.length;
        const mosLabel = rail === 'GND' ? 'MOS 接地' : 'MOS 直出';
        result.mode = result.mosRows.length ? 'mos' : 'rail';
        result.modeLabel = result.jumperRows.length
          ? (result.mosRows.length ? `${mosLabel} + 跳线` : '需跳线')
          : mosLabel;
        if (result.jumperRows.length && current != null && current <= LIGHT_LOAD_THRESHOLD_MA) {
          result.warning = '轻载矩阵供电入口待定，以下孔位按实体跳线模拟';
        }
        return;
      }
      if (net.voltage > 3.3 && terminals.some((node) => /^G\d+$/.test(String(node)))) {
        result.warning = '信号电压超过板载 3.3 V GPIO 范围';
        return;
      }
      if (current > LIGHT_LOAD_THRESHOLD_MA) {
        result.warning = '超过矩阵 15 mA 限值，请为负载接物理电源轨';
        return;
      }

      const estimateMa = (meshOhm) => 1000 * manualLoad.driveVoltage / (manualLoad.resistanceOhm + meshOhm);
      const desiredStack = manualLoad
        ? (estimateMa(2 * SWITCH_OHM) > SWITCH_CONTINUOUS_MA ? 2 : 1)
        : (current >= 12 ? 3 : current >= 8 ? 2 : 1);
      const reservations = [];
      const usedCounts = {};
      const switches = {};
      const load = {};
      const relaySet = new Set();
      const available = (key) => edges[key] && edges[key].used.length + (usedCounts[key] || 0) < edges[key].capacity;
      const reserve = (key) => {
        reservations.push(key);
        usedCounts[key] = (usedCounts[key] || 0) + 1;
      };
      const addSwitches = (chip, count, currentShare) => {
        switches[chip] = (switches[chip] || 0) + count;
        load[chip] = (load[chip] || 0) + currentShare;
      };
      const terminalCount = (chip) => terminals.filter((node) => chipForNode(node) === chip).length;
      let minStackAchieved = desiredStack;
      let resistance = 0;
      let maxSwitchShare = 0;
      let localLines = 0;
      const segments = [];
      if (chips.length === 1) {
        const chip = chips[0];
        const incident = Object.entries(edges).filter(([, edge]) => edge.a === chip || edge.b === chip);
        minStackAchieved = 0;
        for (let stack = 0; stack < desiredStack; stack += 1) {
          if (Object.hasOwn(hubLocalLines, chip) && hubLocalLines[chip] + localLines < 8) {
            localLines += 1;
          } else {
            const candidate = incident.find(([key]) => available(key));
            if (!candidate) break;
            reserve(candidate[0]);
          }
          minStackAchieved += 1;
        }
        if (!minStackAchieved) {
          result.warning = `CH446Q-${chip} 无空闲 X 线`;
          return;
        }
        maxSwitchShare = 1 / minStackAchieved;
        addSwitches(chip, terminals.length * minStackAchieved, terminals.length);
        resistance = 2 * SWITCH_OHM / minStackAchieved;
      } else {
        for (let i = 0; i < chips.length - 1; i += 1) {
          const src = chips[i];
          const dst = chips[i + 1];
          const paths = [];
          for (let stack = 0; stack < desiredStack; stack += 1) {
            const relays = new Set(CORE_CHIPS.filter((chip) => !chips.includes(chip) && !uUsed[chip] && !relaySet.has(chip)));
            const path = findPath(src, dst, available, relays);
            if (!path) break;
            paths.push(path);
            path.slice(1, -1).forEach((chip) => relaySet.add(chip));
            for (let hop = 1; hop < path.length; hop += 1) {
              const from = path[hop - 1];
              const to = path[hop];
              const key = pairKey(from, to);
              reserve(key);
              segments.push({ key, from, to, color: net.color, isRelay: path.length > 2 });
            }
          }
          if (!paths.length) {
            result.warning = `CH446Q-${src} 到 ${dst} 无可用路径`;
            return;
          }
          minStackAchieved = Math.min(minStackAchieved, paths.length);
          const conductance = paths.reduce((sum, path) => sum + 1 / (2 * SWITCH_OHM * (path.length - 1)), 0);
          resistance += 1 / conductance;
          paths.forEach((path) => {
            const currentShare = 1 / (2 * SWITCH_OHM * (path.length - 1) * conductance);
            maxSwitchShare = Math.max(maxSwitchShare, currentShare);
            path.forEach((chip, index) => {
              const endpoint = index === 0 || index === path.length - 1;
              const switchCount = endpoint ? terminalCount(chip) : 2;
              addSwitches(chip, switchCount, switchCount * currentShare);
            });
          });
        }
      }
      if (manualLoad) current = estimateMa(resistance);
      if (current > LIGHT_LOAD_THRESHOLD_MA) {
        result.warning = `Mesh 支路预计 ${current.toFixed(1)} mA，超过 15 mA 限值。请增大串联电阻。`;
        return;
      }
      if (maxSwitchShare * (current ?? 0) > SWITCH_CONTINUOUS_MA) {
        result.warning = manualLoad
          ? '单个 Mesh 开关预计超过 10 mA 连续工作限值。请增大串联电阻。'
          : '可用并联路径不足，单开关预计超过 10 mA 连续工作限值';
        return;
      }
      if (ALL_CHIPS.some((chip) => chipLoad[chip] + (load[chip] || 0) * (current ?? 0) > CHIP_MAX_MA)) {
        result.warning = '超过单芯片 Iall=100 mA 限值';
        return;
      }
      reservations.forEach((key) => edges[key].used.push(net.id));
      if (localLines) hubLocalLines[chips[0]] += localLines;
      relaySet.forEach((chip) => { uUsed[chip] = true; });
      ALL_CHIPS.forEach((chip) => {
        chipSwitches[chip] += switches[chip] || 0;
        chipLoad[chip] += (load[chip] || 0) * (current ?? 0);
      });
      const netSwitches = Object.values(switches).reduce((sum, count) => sum + count, 0);
      if (minStackAchieved >= 2) stackedNets += 1;
      uRelays += relaySet.size;
      totalSwitches += netSwitches;
      const mode = minStackAchieved >= 2 ? 'stack' : (relaySet.size ? 'relay' : 'mesh');
      const modeLabels = { stack: `Mesh ${minStackAchieved}× 并联`, relay: 'u 列借道', mesh: 'Mesh 直连' };
      Object.assign(result, {
        mode, modeLabel: modeLabels[mode],
        current,
        estimatedCurrent: Boolean(manualLoad),
        stack: minStackAchieved,
        ohm: chips.length <= 2 && terminals.length === 2 ? Math.round(resistance) : null,
        switches: netSwitches,
        segments,
        relayChips: Array.from(relaySet),
      });
    });

    const coreEdges = Object.values(edges).filter((e) => e.kind === 'core');
    const hubEdges = Object.values(edges).filter((e) => e.kind === 'hub');
    const coreUsed = coreEdges.reduce((acc, e) => acc + e.used.length, 0);
    const hubUsed = hubEdges.reduce((acc, e) => acc + e.used.length, 0);

    const routeById = new Map(routedNets.map((route) => [route.id, route]));
    for (const [id, branches] of railLoads) {
      const route = routeById.get(id);
      if (route.mode === 'error') continue;
      const branchRoutes = branches.map((branch) => routeById.get(branch?.meshId));
      route.knownCurrentMa = branchRoutes.reduce((total, branch) => total + (branch?.current ?? 0), 0);
      route.current = branches.some((branch) => branch == null) ? null : route.knownCurrentMa;
      route.estimatedCurrent = branchRoutes.some((branch) => branch?.estimatedCurrent);
    }
    const supplyNets = routedNets.filter((net) => net.rail && RAILS[net.rail] > 0);
    const knownCurrentMa = supplyNets.reduce((total, route) => total + (route.knownCurrentMa ?? route.current ?? 0), 0);
    const unknownCurrent = supplyNets.some((route) => route.current == null);
    const overLimit = knownCurrentMa > (options.limitMa ?? 500);
    const powerAvailable = options.powerEnabled !== false && !overLimit;
    if (!powerAvailable) ALL_CHIPS.forEach((chip) => { chipLoad[chip] = 0; });
    return {
      edges,
      routedNets,
      chipLoad,
      chipSwitches,
      uUsed,
      hubLocalLines,
      power: {
        knownCurrentMa, unknownCurrent, overLimit, powerAvailable,
        estimatedCurrent: supplyNets.some((route) => route.estimatedCurrent),
        mosAssignments,
        activeMos: powerAvailable ? mosAssignments : {},
      },
      stats: {
        coreUsed,
        coreTotal: 56,
        hubUsed,
        hubTotal: 16,
        channelsUsed: coreUsed + hubUsed,
        channelsTotal: 72,
        totalSwitches,
        stackedNets,
        uRelays,
        mosCount: Object.keys(mosAssignments).length,
        jumperCount,
      },
    };
  }

  window.MeshTopology = {
    CHIPS,
    CORE_CHIPS,
    HUB_CHIPS,
    ALL_CHIPS,
    LIGHT_LOAD_THRESHOLD_MA,
    CHIP_MAX_MA,
    RAILS,
    POWER_OPTIONS,
    isRail,
    chipForRow,
    pairKey,
    routeAll,
  };
})();
