# 命名与合规 · JumperSmith

![JumperSmith 品牌概念](assets/v1-logo-concept.png)

## 1. 项目名

**JumperSmith（跳线匠）**  
英文备选：**BreadLoom**

- **JumperSmith**：Jumperless 证明了“软件定义跳线”；Smith 是工匠——把跳线收进工艺里的匠人。
- **跳线匠**：3 个汉字，有画面、有记忆点，适合 B 站/小红书/课堂。
- **BreadLoom**：breadboard + loom（织机），把连接“织”出来；英文市场备选。

### 命名原因

- 有 lineage：和 Jumperless 同一问题域，但不是版本号（不是 Jumperless 2.0）。
- 有独立品牌感：Smith 是工匠角色，不是“做跳线的人”。
- 好读好记：英文 3 音节，中文 3 字。

### 初步资产检查（2026-12-10，非正式）

| 资产 | 状态 |
|---|---|
| `jumpersmith.com` | RDAP 未见注册记录（不等于最终可用） |
| GitHub `@jumpersmith` | 未见账号 |
| X `@jumpersmith` | 未见账号 |
| `breadloom.com` | 未见注册记录；X `@breadloom` 已被占用 |
| 中文“织板” | 已被 KanWeave 开源项目使用，不能直接复用 |

> 正式使用前需做中国/美国/欧盟 class 9 / 42 商标检索、域名/社媒注册。

---

## 2. 与 Jumperless 的关系

Jumperless 是 Kevin Santo Cappuccio / Architeuthis Flux 的开源硬件项目：

- 硬件：CERN-OHL-W-2.0
- 软件：MIT
- 项目页：<https://github.com/Architeuthis-Flux/JumperlessV5>
- 文档：<https://docs.jumperless.org/>

**JumperSmith 是独立产品，受 Jumperless 启发/兼容，不是 Jumperless 官方产品。**

必须做到：

- 不使用 Jumperless 的 Logo、商标、产品名作为自己的品牌。
- 不使用“Jumperless 2.0 / Jumperless Pro”等命名。
- 如复制/修改其开源硬件文件，遵守 CERN-OHL-W-2.0 的 reciprocal 条款，保留版权/许可声明。
- 对外表述用“inspired by / compatible with Jumperless”，并注明不是官方。
- 不暗示 Kevin/Architeuthis Flux 的背书。

---

## 3. 开源策略

| 层 | 计划许可 | 说明 |
|---|---|---|
| WebUI/脚本/固件 | MIT | 见 [LICENSE](../LICENSE) |
| 硬件设计 | CERN-OHL-W-2.0 | 原理图/PCB/结构落地后补充完整许可证文本 |
| 课程/云/品牌 | 商业授权 | 不在 MIT 范围内 |

---

## 4. 认证/合规清单

| 项目 | 说明 |
|---|---|
| FCC Part 15 | 无意辐射体；ESP32-S3 模块可复用模块认证 |
| CE EMC/RoHS | 欧盟 |
| UKCA | 英国 |
| CPSIA / EN71 / Prop 65 | 若定位儿童玩具/教育玩具 |
| 包装/标签 | 回收标识、WEEE、年龄警告 |
| 电池 | V1 无电池；避免锂电运输/认证 |
| 商标 | 中国/美国/欧盟 class 9（电子）、41（教育）、42（软件） |

---

## 5. 对外文案模板

**中文**：

> JumperSmith（跳线匠）是一块 AI 可编程面包板：说一句，电路自己连。  
> 它是独立产品，受开源项目 Jumperless 启发，不是 Jumperless 官方产品。

**英文**：

> JumperSmith is an AI-programmable breadboard that turns a plain-language idea into a working circuit.  
> It is an independent product inspired by the open-source Jumperless project; it is not affiliated with or endorsed by Architeuthis Flux.

---

## 6. 待办

- [ ] 正式商标检索（CN/US/EU，class 9/41/42）。
- [ ] 注册 `jumpersmith.com` / `jumpersmith.cn` / 社媒。
- [ ] 在 README/产品页加“独立产品”声明。
- [ ] 硬件文件落地后补 CERN-OHL-W-2.0 文本与版权头。
- [ ] 认证预扫描（FCC/CE）。
