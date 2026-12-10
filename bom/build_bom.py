"""Build JumperSmith V1 domestic BOM CSV + XLSX (target prices, 10k volume)."""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo
import csv
import os

BASE = os.path.dirname(os.path.abspath(__file__))

# 序号, 类别, 位号, 器件名称, 规格/型号, 封装, 数量, 国产供应商/品牌, 单价RMB, 国产化, 供应风险, 备注
ITEMS = [
    (1, "核心", "U1-U10", "CH446Q 交叉开关", "8×16 模拟开关阵列 / 128 switches", "LQFP-44", 10, "WCH 沁恒", 5.20, "是", "中", "单源；备 6 个月库存，验证 CH446X/MT8816"),
    (2, "核心", "U11", "ESP32-S3-WROOM-1-N4", "Wi-Fi/BLE, 4MB flash", "SMD-41", 1, "Espressif 乐鑫", 17.80, "是", "低", "AI/联网主控；可用 N8R2 升级"),
    (3, "显示/交互", "LED1-LED30", "RGB LED 1010", "XL-1010RGBC / 内置 IC", "1010", 30, "XINGLIGHT 成兴光", 0.12, "是", "低", "30 段光带，非 445 点阵"),
    (4, "PCB", "PCB1", "4 层 PCB", "180×120mm, 1.6mm, ENIG", "-", 1, "嘉立创/景旺", 22.00, "是", "低", "模拟/射频/电源分区"),
    (5, "电源", "J1", "USB-C 16P 母座", "USB 2.0, 16pin", "SMD", 1, "国产", 0.65, "是", "低", "5V/3A 输入"),
    (6, "电源", "U12", "LDO 3.3V", "ME6211C33M5G", "SOT-23-5", 1, "南京微盟", 0.22, "是", "低", "ESP32/OLED/逻辑"),
    (7, "电源", "U13", "限流负载开关", "SGM2551 / 500mA", "SOT-23-5", 1, "圣邦微", 1.20, "是", "低", "e-fuse / 课堂保护"),
    (8, "电源", "D1", "TVS 阵列", "SRV05-4", "SOT-23-6", 1, "国产", 0.45, "是", "低", "USB/接口 ESD"),
    (9, "电源", "Q1", "反接保护 MOS", "AO3401", "SOT-23", 1, "国产", 0.12, "是", "低", "电源输入保护"),
    (10, "电源", "R/C", "阻容包", "0402/0603 电阻电容", "-", 1, "国产", 3.50, "是", "低", "去耦/分压/上拉"),
    (11, "显示/交互", "DS1", "OLED 0.91\"", "128×32, I2C, 白色", "模块", 1, "中景园/国产", 8.50, "是", "低", "状态/net/测量"),
    (12, "显示/交互", "SW1", "旋转编码器", "EC11, 带按击", "插件", 1, "国产 ALPS 替代", 2.20, "是", "低", "菜单/net 切换"),
    (13, "显示/交互", "SW2-SW3", "轻触按键", "6×6×5mm", "插件", 2, "国产", 0.08, "是", "低", "确认/返回"),
    (14, "接口", "J2-J3", "Qwiic/Grove 连接器", "4P 1.0/2.0mm", "SMD", 2, "国产", 0.55, "是", "低", "I2C 扩展"),
    (15, "接口", "J4", "2×10 排针", "2.54mm", "插件", 1, "国产", 0.40, "是", "低", "V2 测量/扩展"),
    (16, "结构", "CLIP1-CLIP80", "面包板弹簧夹", "磷青铜, 5 孔/列", "-", 80, "国产", 0.11, "是", "中", "插拔寿命/公差需全检"),
    (17, "结构", "ME1", "面包板框架", "ABS, 60 行", "注塑", 1, "东莞/深圳", 4.50, "是", "低", "与弹簧夹定位"),
    (18, "结构", "TOP1", "烟熏 PC 顶盖", "透明 PC, 防刮", "注塑", 1, "东莞/深圳", 5.50, "是", "低", "可换色"),
    (19, "结构", "BOT1", "ABS 底壳", "磨砂, 阻燃", "注塑", 1, "东莞/深圳", 5.00, "是", "低", "含电池? 无"),
    (20, "结构", "LG1", "PC 导光条", "一体式, 30 段", "注塑", 1, "东莞/深圳", 2.00, "是", "低", "遮光墙"),
    (21, "结构", "FEET1-FEET4", "硅胶脚垫", "TPU, 防滑", "-", 4, "国产", 0.15, "是", "低", "配重/防滑"),
    (22, "结构", "SCR1-SCR4", "螺丝", "M2×6, 沉头", "-", 4, "国产", 0.05, "是", "低", "底部隐藏"),
    (23, "制造", "-", "SMT/组装/测试", "含烧录/校准/功能测试", "-", 1, "深圳/东莞", 22.00, "是", "低", "测试治具另计"),
    (24, "包装", "PKG1", "书型包装盒", "纸浆内衬/再生纸", "-", 1, "国产", 9.00, "是", "低", "无塑料 blister"),
    (25, "包装", "CARD1", "快速入门卡/贴纸", "A6, 双面", "-", 1, "国产", 1.20, "是", "低", "QR 到 docs"),
    (26, "配件", "CABLE1", "USB-C 线", "0.5m, 3A", "-", 1, "国产", 3.00, "是", "低", "随箱"),
]

HEADERS = ["序号", "类别", "位号", "器件名称", "规格/型号", "封装", "数量", "国产供应商/品牌", "单价(RMB)", "小计(RMB)", "国产化", "供应风险", "备注"]

# ---------- CSV ----------
csv_path = os.path.join(BASE, "JumperSmith_BOM_V1.csv")
with open(csv_path, "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(HEADERS)
    subtotal = 0
    for item in ITEMS:
        qty = item[6]
        unit = item[8]
        line = round(qty * unit, 2)
        subtotal += line
        w.writerow([item[0], item[1], item[2], item[3], item[4], item[5], qty, item[7], f"{unit:.2f}", f"{line:.2f}", item[9], item[10], item[11]])
    w.writerow(["", "", "", "", "", "", "", "BOM 小计", "", f"{subtotal:.2f}", "", "", "未含 5% 损耗/治具"])

# ---------- XLSX ----------
wb = Workbook()
ws = wb.active
ws.title = "BOM"

ORANGE = "E86A33"
GRAPHITE = "23272A"
CREAM = "F7F4EC"
SOFT = "FBF8F1"
LINE = "D8D0C0"

thin = Side(style="thin", color=LINE)
border = Border(left=thin, right=thin, top=thin, bottom=thin)
header_fill = PatternFill("solid", fgColor=GRAPHITE)
header_font = Font(name="Microsoft YaHei", size=10, bold=True, color="FFFFFF")
body_font = Font(name="Microsoft YaHei", size=9, color="202326")
muted_font = Font(name="Microsoft YaHei", size=9, color="6B6F73")
title_font = Font(name="Microsoft YaHei", size=18, bold=True, color="202326")
sub_font = Font(name="Microsoft YaHei", size=10, color="6B6F73")

ws.merge_cells("A1:M1")
ws["A1"] = "JumperSmith V1 · 国产化 BOM（目标价 / 10k 量级）"
ws["A1"].font = title_font
ws["A1"].alignment = Alignment(vertical="center")
ws.row_dimensions[1].height = 30
ws.merge_cells("A2:M2")
ws["A2"] = "2026-12-10 · 含税人民币 · 目标价，不等于供应商最终报价；未含模具/认证/研发摊销"
ws["A2"].font = sub_font
ws.row_dimensions[2].height = 20

# header row 4
for c, h in enumerate(HEADERS, 1):
    cell = ws.cell(row=4, column=c, value=h)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = border

row = 5
subtotal = 0
for item in ITEMS:
    qty = item[6]
    unit = item[8]
    line = round(qty * unit, 2)
    subtotal += line
    values = [item[0], item[1], item[2], item[3], item[4], item[5], qty, item[7], unit, line, item[9], item[10], item[11]]
    for c, v in enumerate(values, 1):
        cell = ws.cell(row=row, column=c, value=v)
        cell.font = body_font
        cell.border = border
        cell.alignment = Alignment(vertical="center", wrap_text=(c in (4, 5, 8, 11, 13)))
        if row % 2 == 0:
            cell.fill = PatternFill("solid", fgColor=SOFT)
    ws.cell(row=row, column=9).number_format = '"¥"#,##0.00'
    ws.cell(row=row, column=10).number_format = '"¥"#,##0.00'
    row += 1

# subtotal row
ws.cell(row=row, column=8, value="BOM 小计").font = Font(name="Microsoft YaHei", size=10, bold=True)
ws.cell(row=row, column=10, value=f"=SUM(J5:J{row-1})").font = Font(name="Microsoft YaHei", size=10, bold=True, color="E86A33")
ws.cell(row=row, column=10).number_format = '"¥"#,##0.00'
for c in range(1, 14):
    ws.cell(row=row, column=c).fill = PatternFill("solid", fgColor=CREAM)
    ws.cell(row=row, column=c).border = border

# widths
widths = [6, 10, 12, 22, 28, 12, 6, 18, 10, 11, 7, 8, 38]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = "A5"
ws.auto_filter.ref = f"A4:M{row-1}"

# ---------- cost summary ----------
cs = wb.create_sheet("成本汇总")
cs.merge_cells("A1:D1")
cs["A1"] = "JumperSmith V1 · 成本与 landed cost"
cs["A1"].font = title_font
cs.merge_cells("A2:D2")
cs["A2"] = "按 10k 量级 / 1 USD = 7.1 CNY / 关税按申报货值估算"
cs["A2"].font = sub_font

rows = [
    ("BOM 小计", "=BOM!J31", "¥", "26 项物料"),
    ("5% 损耗/备料", "=B4*0.05", "¥", "电阻电容/连接器/灯珠"),
    ("测试治具摊销", 2.00, "¥", "10k 摊销"),
    ("BOM/COGS", "=B4+B5+B6", "¥", "含组装/测试/包装"),
    ("海运/空运分摊", 18.00, "¥", "500g，海运为主"),
    ("保修/退货准备金 3%", "=B7*0.03", "¥", "—"),
    ("申报货值", 320.00, "¥", "用于关税估算，非 BOM"),
    ("关税 35%", "=B10*0.35", "¥", "Section 301/122 情景"),
    ("关税 40%", "=B10*0.40", "¥", "基准情景"),
    ("关税 45%", "=B10*0.45", "¥", "高关税情景"),
    ("Landed（35%）", "=B7+B8+B9+B11", "¥", "—"),
    ("Landed（40%）", "=B7+B8+B9+B12", "¥", "—"),
    ("Landed（45%）", "=B7+B8+B9+B13", "¥", "—"),
    ("模具摊销（¥80k/10k）", 8.00, "¥", "注塑/导光/结构"),
    ("认证摊销（¥80k/10k）", 8.00, "¥", "FCC/CE/RoHS/CPSIA"),
    ("研发摊销（¥800k/10k）", 80.00, "¥", "电子/固件/App/课程"),
    ("Fully loaded（40%）", "=B15+B17+B18+B19", "¥", "10k 量级"),
]
for r, (label, value, unit, note) in enumerate(rows, 4):
    cs.cell(row=r, column=1, value=label).font = body_font
    c = cs.cell(row=r, column=2, value=value)
    c.font = body_font
    if isinstance(value, (int, float)) or str(value).startswith("="):
        c.number_format = '"¥"#,##0.00'
    cs.cell(row=r, column=3, value=unit).font = muted_font
    cs.cell(row=r, column=4, value=note).font = muted_font
    for col in range(1, 5):
        cs.cell(row=r, column=col).border = border
        if r % 2 == 0:
            cs.cell(row=r, column=col).fill = PatternFill("solid", fgColor=SOFT)

# highlight landed / fully loaded
for r in (14, 15, 16, 20):
    for col in range(1, 5):
        cs.cell(row=r, column=col).fill = PatternFill("solid", fgColor=CREAM)
    cs.cell(row=r, column=2).font = Font(name="Microsoft YaHei", size=10, bold=True, color="E86A33")

for i, w in enumerate([28, 16, 6, 40], 1):
    cs.column_dimensions[get_column_letter(i)].width = w

# ---------- pricing model ----------
pm = wb.create_sheet("定价模型")
pm.merge_cells("A1:H1")
pm["A1"] = "JumperSmith V1 · 定价与毛利模型"
pm["A1"].font = title_font
pm.merge_cells("A2:H2")
pm["A2"] = "DTC 价 $139 / ¥999；教育 10 套 $1,290 / ¥8,999；渠道价另算"
pm["A2"].font = sub_font

headers = ["项目", "1k", "5k", "10k", "备注"]
for c, h in enumerate(headers, 1):
    cell = pm.cell(row=4, column=c, value=h)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal="center")
    cell.border = border

# values are rough target scenarios
model = [
    ("BOM/COGS（¥）", 235, 205, 186.49, "规模效应/直采"),
    ("运费（¥）", 22, 20, 18, "海运为主"),
    ("关税 40%（¥）", 128, 128, 128, "按申报货值 ¥320"),
    ("保修 3%（¥）", 7, 6, 5.59, "—"),
    ("Landed（¥）", "=B5+B6+B7+B8", "=C5+C6+C7+C8", "=D5+D6+D7+D8", ""),
    ("模具摊销（¥）", 80, 16, 8, "¥80k"),
    ("认证摊销（¥）", 80, 16, 8, "¥80k"),
    ("研发摊销（¥）", 800, 160, 80, "¥800k"),
    ("Fully loaded（¥）", "=B9+B10+B11+B12", "=C9+C10+C11+C12", "=D9+D10+D11+D12", ""),
    ("DTC 价（¥）", 987, 987, 987, "$139×7.1"),
    ("DTC 毛利（¥）", "=B14-B9", "=C14-C9", "=D14-D9", "未扣支付/退货"),
    ("DTC 毛利率", "=B15/B14", "=C15/C14", "=D15/D14", ""),
    ("DTC 贡献（扣 12%）", "=B15-B14*0.12", "=C15-C14*0.12", "=D15-D14*0.12", ""),
    ("教育 10 套单台价（¥）", 900, 900, 900, "$1,290/10×7.1"),
    ("教育单台毛利（¥）", "=B18-B9", "=C18-C9", "=D18-D9", "未扣销售/售后"),
]
for r, rowvals in enumerate(model, 5):
    for c, v in enumerate(rowvals, 1):
        cell = pm.cell(row=r, column=c, value=v)
        cell.font = body_font
        cell.border = border
        if c in (2, 3, 4) and isinstance(v, (int, float)) or (c in (2, 3, 4) and str(v).startswith("=")):
            if "率" in rowvals[0]:
                cell.number_format = "0.0%"
            else:
                cell.number_format = '"¥"#,##0.00'
    if r % 2 == 0:
        for c in range(1, 6):
            pm.cell(row=r, column=c).fill = PatternFill("solid", fgColor=SOFT)
for r in (9, 13, 15, 16, 19):
    for c in range(1, 6):
        pm.cell(row=r, column=c).fill = PatternFill("solid", fgColor=CREAM)
    pm.cell(row=r, column=1).font = Font(name="Microsoft YaHei", size=9, bold=True)
for i, w in enumerate([28, 14, 14, 14, 28], 1):
    pm.column_dimensions[get_column_letter(i)].width = w

# ---------- domestic substitution ----------
ds = wb.create_sheet("国产化替代")
ds.merge_cells("A1:D1")
ds["A1"] = "国产化替代与供应风险"
ds["A1"].font = title_font
headers = ["功能", "原/进口方案", "国产方案", "说明"]
for c, h in enumerate(headers, 1):
    cell = ds.cell(row=3, column=c, value=h)
    cell.fill = header_fill
    cell.font = header_font
    cell.border = border
    cell.alignment = Alignment(horizontal="center")

subs = [
    ("模拟交叉开关", "MT8816 / AD75019", "CH446Q（WCH 沁恒）", "CH446Q 是 MT8816 兼容架构，成本低一个数量级；单源风险需备库存"),
    ("主控", "RP2040/RP2350（Raspberry Pi）", "ESP32-S3（Espressif 乐鑫）", "国产 Wi-Fi/BLE SoC；无 DAC，需外挂 MCP4728/ADS1115"),
    ("显示", "SSD1306 进口模块", "中景园 0.91\" OLED", "国产模组，成本低；宽温型号需确认"),
    ("电源", "TI TPS 系列", "圣邦微/南京微盟", "LDO/负载开关/TVS 均可国产替代"),
    ("结构", "SLS 尼龙/进口注塑", "ABS/PC 东莞/深圳注塑", "10k 开模；低量 3D 打印"),
    ("组装", "美国/欧洲", "深圳/东莞 SMT+组装", "含烧录/校准/功能测试"),
]
for r, rowvals in enumerate(subs, 4):
    for c, v in enumerate(rowvals, 1):
        cell = ds.cell(row=r, column=c, value=v)
        cell.font = body_font
        cell.border = border
        cell.alignment = Alignment(vertical="top", wrap_text=True)
    ds.row_dimensions[r].height = 32
for i, w in enumerate([18, 28, 28, 60], 1):
    ds.column_dimensions[get_column_letter(i)].width = w

# ---------- development budget ----------
db = wb.create_sheet("开发预算")
db.merge_cells("A1:C1")
db["A1"] = "JumperSmith V1 · 一次性投入（估算）"
db["A1"].font = title_font
headers = ["项目", "金额（RMB）", "说明"]
for c, h in enumerate(headers, 1):
    cell = db.cell(row=3, column=c, value=h)
    cell.fill = header_fill
    cell.font = header_font
    cell.border = border
    cell.alignment = Alignment(horizontal="center")

budget = [
    ("工业设计/结构开模", 80000, "顶盖/底壳/导光/夹具"),
    ("电子/固件/App 研发（6 个月）", 600000, "2 名硬件 + 2 名软件 + 1 名结构"),
    ("课程/内容", 120000, "20 个项目/10 个教案/视频"),
    ("FCC/CE/RoHS/CPSIA", 80000, "含预扫描/整改"),
    ("首批备料/库存", 250000, "5k 套物料"),
    ("市场/众筹/内容", 100000, "视频/页面/样品"),
    ("合计", "=SUM(B4:B9)", ""),
]
for r, (label, value, note) in enumerate(budget, 4):
    db.cell(row=r, column=1, value=label).font = body_font
    c = db.cell(row=r, column=2, value=value)
    c.font = body_font
    c.number_format = '"¥"#,##0'
    db.cell(row=r, column=3, value=note).font = muted_font
    for col in range(1, 4):
        db.cell(row=r, column=col).border = border
for i, w in enumerate([34, 18, 50], 1):
    db.column_dimensions[get_column_letter(i)].width = w

# ---------- notes ----------
nt = wb.create_sheet("说明")
nt.merge_cells("A1:B1")
nt["A1"] = "BOM 与成本单说明"
nt["A1"].font = title_font
notes = [
    ("定位", "目标价/成本模型，用于产品定义与融资沟通；不是供应商正式报价。"),
    ("量级", "BOM 目标价按 10k 量级估算；1k/5k 的单价更高，见“定价模型”。"),
    ("汇率", "1 USD = 7.1 CNY；人民币含税。"),
    ("关税", "按申报货值 ¥320 的 35–45% 估算；实际以 HTS/原产地/报关价为准。"),
    ("国产化", "核心器件 CH446Q/ESP32-S3/OLED/电源/结构均可国产；CH446Q 为单源风险。"),
    ("未含", "模具/认证/研发摊销在“开发预算”和“定价模型”中单列。"),
    ("参考", "Jumperless V5 开源硬件/文档（CERN-OHL-W/MIT）；CH446Q/ESP32-S3 公开数据手册。"),
    ("更新", "2026-12-10 · v0.1 · 目标价随询价更新。"),
]
for r, (k, v) in enumerate(notes, 3):
    nt.cell(row=r, column=1, value=k).font = Font(name="Microsoft YaHei", size=9, bold=True)
    nt.cell(row=r, column=2, value=v).font = body_font
    nt.cell(row=r, column=2).alignment = Alignment(wrap_text=True, vertical="top")
    nt.row_dimensions[r].height = 34
nt.column_dimensions["A"].width = 12
nt.column_dimensions["B"].width = 95

xlsx_path = os.path.join(BASE, "JumperSmith_BOM_V1.xlsx")
wb.save(xlsx_path)
print("saved", csv_path, xlsx_path, "subtotal", subtotal)
