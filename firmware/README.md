# Firmware · JumperSmith V1

**状态**：未开始；先做 WebUI 交互验证。  
**目标**：ESP-IDF + FreeRTOS；AI 布线、CH446Q 控制、测量、安全校验、OTA。

## 架构

```text
Wi-Fi / USB / MCP
        │
   netlist JSON
        │
   校验器（电压/电流/短接/引脚能力）
        │
   路由引擎（16 总线分配/rip-up）
        │
   CH446Q 位图（SPI + 74HC595 / 串行）
        │
   测量（ADC/INA219）→ 诊断 → App
```

## 协议（草案）

- USB CDC + WebSocket + JSON-RPC；兼容 MCP。
- 输入：`{prompt, components, constraints}` 或 `{nets:[...]}`。
- 输出：`{nets, switches, measurements, warnings, code}`。
- 状态：`get_state()` / `set_state()`；OTA 签名。

## 安全规则

- 禁止电源轨-地、5V 入 3.3V GPIO、总线冲突。
- 先限流/后上电；异常即断开。
- 只做信号级；电机/大电流直连。
- 所有 LLM 输出必须 schema 校验 + 用户确认。

## 待办

- [ ] ESP-IDF 工程骨架
- [ ] CH446Q 驱动（10 颗，16 总线）
- [ ] 路由算法
- [ ] INA219/ADC 测量
- [ ] MCP/JSON-RPC 服务
- [ ] OTA/恢复模式
- [ ] 与 WebUI 的协议对齐

> 交互契约见 [docs/webui-guide.md](../docs/webui-guide.md)。
