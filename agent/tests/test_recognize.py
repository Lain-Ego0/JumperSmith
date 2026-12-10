"""Tests for intent recognition (agent/recognize.py)."""
import unittest

from agent import recognize
from agent.device import Device, DeviceError


def ids(result):
    return result.module_ids


class RecognitionTests(unittest.TestCase):
    def test_weather_prompt_places_sensor_and_display(self):
        rec = recognize.recognize("读取 AHT20 温湿度并显示到 OLED")
        self.assertTrue(rec.supported)
        self.assertEqual(ids(rec), ["aht20", "ssd1306"])
        self.assertEqual(rec.template, "weather_oled")
        self.assertGreaterEqual(rec.confidence, 0.7)
        sda = next(c for c in rec.connections if c["name"] == "I2C_SDA")
        self.assertEqual(len(sda["terminals"]), 3)

    def test_explicit_model_wins_over_generic_alias(self):
        rec = recognize.recognize("读取 SHT30 温湿度并显示到 OLED")
        self.assertEqual(ids(rec)[0], "sht30")
        self.assertNotIn("aht20", ids(rec))

    def test_generic_alias_picks_one_and_explains(self):
        rec = recognize.recognize("读取温湿度并显示到 OLED")
        self.assertEqual(ids(rec)[0], "aht20")
        reason = next(m.reason for m in rec.matches if m.module["id"] == "aht20")
        self.assertIn("候选", reason)

    def test_distance_alarm_adds_buzzer_and_led(self):
        rec = recognize.recognize("VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED")
        self.assertEqual(set(ids(rec)), {"vl53l0x", "buzzer", "led"})
        self.assertEqual(rec.template, "distance_alarm")

    def test_rfid_prompt_uses_spi_and_gpio(self):
        rec = recognize.recognize("RC522 读到卡后继电器吸合 2 秒")
        self.assertEqual(set(ids(rec)), {"rc522", "relay"})
        buses = {m.bus for m in rec.modules}
        self.assertIn("spi", buses)
        self.assertIn("gpio", buses)

    def test_soil_moisture_is_not_mistaken_for_air_humidity(self):
        rec = recognize.recognize("土壤湿度低于 30% 时继电器打开水泵")
        self.assertEqual(ids(rec)[0], "soil_moisture")
        self.assertNotIn("aht20", ids(rec))

    def test_quantity_creates_instances(self):
        rec = recognize.recognize("用两个按钮控制电机正反转")
        buttons = [m for m in rec.modules if m.module_id == "button"]
        self.assertEqual(len(buttons), 2)
        pins = [m.pin for m in buttons]
        self.assertEqual(len(set(pins)), 2, "each button needs its own GPIO")

    def test_unsupported_prompt_refuses_with_suggestions(self):
        rec = recognize.recognize("帮我写一首诗")
        self.assertFalse(rec.supported)
        self.assertTrue(rec.suggestions)
        self.assertIn("没有识别出", rec.unsupported_reason)

    def test_unsupported_prompt_raises_in_device(self):
        with self.assertRaises(DeviceError) as ctx:
            Device().ask("帮我写一首诗")
        self.assertIn("建议", str(ctx.exception))

    def test_address_conflict_is_refused(self):
        with self.assertRaises(recognize.RecognitionError) as ctx:
            recognize.recognize("VL53L0X 和 TCS34725 一起接并显示到 OLED")
        self.assertIn("0x29", str(ctx.exception))
        self.assertTrue(ctx.exception.suggestions)

    def test_all_modules_have_machine_readable_data(self):
        from agent import catalog

        for module in catalog.modules():
            self.assertTrue(module.get("aliases"), module["id"])
            self.assertIn("pin_roles", module, module["id"])
            self.assertTrue(module.get("supply_v"), module["id"])
            self.assertIsInstance(module.get("current_ma"), float, module["id"])

    def test_recognized_plan_routes_cleanly(self):
        for prompt in [
            "读取 AHT20 温湿度并显示到 OLED",
            "RC522 读到卡后继电器吸合 2 秒",
            "土壤湿度低于 30% 时继电器打开水泵",
            "用两个按钮控制电机正反转",
        ]:
            plan = Device().ask(prompt)
            route = plan["route"]
            self.assertGreater(route["stats"]["switches"], 0, prompt)
            signal = [n for n in route["nets"] if not n["hardwired"]]
            expected = sum(len(n["nodes"]) for n in signal)
            self.assertEqual(route["stats"]["switches"], expected, prompt)

    def test_every_gpio_pin_is_used_once(self):
        plan = Device().ask("用两个按钮控制电机正反转")
        pins = []
        for net in plan["nets"]:
            for node in net["nodes"]:
                if node.startswith("ESP32.GPIO"):
                    pins.append(node)
        self.assertEqual(len(pins), len(set(pins)), f"pin reused: {pins}")


if __name__ == "__main__":
    unittest.main()
