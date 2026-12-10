# Hardware · JumperSmith V1

**状态**：架构/概念；原理图/PCB 未开始。  
**目标**：60 行、5V、10×CH446Q、ESP32-S3、30 段光带、OLED、编码器。

## 目录规划

```text
hardware/
├─ README.md
├─ schematic/        # KiCad 原理图（待）
├─ pcb/              # KiCad PCB（待）
├─ mechanical/       # 结构 STEP/STL（待）
├─ pinmap.md         # 连接器/测试点（待）
└─ test/             # 测试计划/报告（待）
```

## 设计约束

- 信号级，不做功率级；5V/500mA 限流。
- CH446Q 90Ω / 约 50MHz；同时最多 16 个 net。
- 4 层 PCB；完整 GND；模拟/数字/LED 分区。
- USB-C 5V/3A；e-fuse/TVS/反接保护；V1 不做 ±9V。
- 180×120×22mm；10° 楔形；可换顶盖；弹簧夹可更换。

## 关键器件

- 10× CH446Q（WCH）
- ESP32-S3-WROOM-1-N4（Espressif）
- INA219（电流/电压）
- OLED 0.91" 128×32 I2C
- EC11 编码器 + 2 按键
- 30× RGB LED 1010

## 待办

- [ ] 原理图 v1（ESP32-S3 + 10×CH446Q + 电源 + 测量）
- [ ] CH446Q 控制方案（SPI+74HC595 vs 串行链）
- [ ] PCB v1（4 层，180×120mm）
- [ ] 结构 v1（3D 打印/CNC）
- [ ] EVT 测试：90Ω/50MHz/500mA/1000 次插拔/24h 老化
- [ ] 认证预扫描

> 详细设计见 [docs/hardware-design.md](../docs/hardware-design.md)。
