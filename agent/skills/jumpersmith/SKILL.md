---
name: jumpersmith
description: Control the JumperSmith V1 virtual board — choose common sensors/drivers/OLED modules, validate bus/address/voltage, route signals, read simulated measurements, and write the OLED. Use when the user asks to build, wire, debug, or inspect a JumperSmith circuit.
---

# JumperSmith Agent Skill

JumperSmith is an AI-programmable breadboard. This skill operates the **virtual device** (no real hardware yet). Use the CLI, HTTP API, or MCP tools; all share the same state machine and module catalog.

## Golden rules

1. **Signal-level only.** Never route motors, relays, servos, LED strips, or high current through the CH446Q crossbar. Power them directly.
2. **Check the bus first.** I2C devices need unique addresses; SPI needs a CS; UART needs crossed TX/RX; 1-Wire needs a 4.7k pull-up.
3. **Read the spec.** Before placing a module, call `get_module_spec` (or `python -m agent spec <id>`) and check voltage/address/wiring.
4. **Prefer `ask` for whole circuits.** It recognises modules from the catalog, auto-routes them (columns, 16 shared buses, CH446Q switch bitmap), validates electrical rules, and returns netlist/init/measurements/OLED.
5. **Report warnings.** Always surface the `warnings` array to the user.
6. **Never guess for the user.** If `ask`/`recognize` refuses (unsupported prompt, address conflict, bus capacity), report the refusal and suggestions instead of inventing a circuit.

## Recommended workflow

1. `list_modules` — see what is available.
2. `recognize` — check what a prompt maps to (and its confidence) before committing.
3. `get_module_spec` — confirm bus, address, voltage, datasheet.
4. `ask` — recognition + auto-route + plan; `route` if you only need the switch bitmap.
5. `get_state` or `measure` — inspect the result.
6. `oled_write` — show a short status if useful.

## MCP tools

- `list_modules(bus?)`
- `get_module_spec(module_id)`
- `list_templates()`
- `ask(prompt)`
- `recognize(prompt)`
- `route(prompt)`
- `get_state()`
- `set_power(on)`
- `place_module(module_id, bus?, pin?)`
- `connect(a, b)`
- `measure()`
- `oled_write(lines)`
- `reset()`

## CLI equivalents

```bash
python -m agent list
python -m agent spec aht20
python -m agent recognize "土壤湿度低于 30% 时打开水泵"
python -m agent route "RC522 读到卡后继电器吸合 2 秒"
python -m agent ask "读取温湿度并显示到 OLED"
python -m agent state
python -m agent measure
```

## Examples

- “读取温湿度并显示到 OLED” → `AHT20 + SSD1306`, I2C 0x38/0x3C, 4.7k pull-ups.
- “距离小于 20cm 报警” → `VL53L0X + buzzer + LED`, I2C 0x29, GPIO buzzer/LED.
- “刷卡开锁” → `RC522 + relay`, SPI + GPIO; RC522 is 3.3V only.
- “天黑亮灯” → `LDR + WS2812B`, analog + GPIO; LED strip 5V direct.

## Do not

- Do not claim a real board is connected; this is a simulator.
- Do not connect 5V to 3.3V-only modules (RC522, ESP32 pins).
- Do not put servo/relay/motor current through CH446Q.
- Do not assume two 0x29 devices can coexist without XSHUT/address change.
