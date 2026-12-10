"""Smoke tests for the JumperSmith agent device/catalog/templates."""
import unittest

from agent import catalog, templates
from agent.device import Device, DeviceError


class CatalogTests(unittest.TestCase):
    def test_catalog_has_common_modules(self):
        ids = set(catalog.ids())
        for module_id in ["aht20", "vl53l0x", "mpu6050", "ssd1306", "rc522", "ds18b20", "sg90"]:
            self.assertIn(module_id, ids)
        self.assertGreaterEqual(len(ids), 30)

    def test_every_module_has_datasheet(self):
        for module in catalog.modules():
            self.assertTrue(module.get("datasheet"), module["id"])
            self.assertTrue(module.get("protocol"), module["id"])


class DeviceTests(unittest.TestCase):
    def test_weather_plan(self):
        device = Device()
        plan = device.ask("读取温湿度并显示到 OLED")
        self.assertEqual(plan["template"], "weather_oled")
        self.assertEqual(len(plan["modules"]), 2)
        self.assertIn("temperature", plan["measurements"])
        self.assertIn("humidity", plan["measurements"])
        self.assertTrue(any("I2C_SDA" == net["name"] for net in plan["nets"]))

    def test_rfid_plan(self):
        device = Device()
        plan = device.ask("RC522 读到卡后继电器吸合 2 秒")
        self.assertEqual(plan["template"], "rfid_relay")
        buses = {m["bus"] for m in plan["modules"]}
        self.assertIn("spi", buses)
        self.assertIn("gpio", buses)

    def test_i2c_address_conflict(self):
        device = Device()
        device.place("vl53l0x", bus="i2c")
        with self.assertRaises(DeviceError):
            device.place("tcs34725", bus="i2c")

    def test_unknown_module(self):
        with self.assertRaises(DeviceError):
            Device().place("no_such_module")

    def test_power_off_blocks_place(self):
        device = Device()
        device.set_power(False)
        with self.assertRaises(DeviceError):
            device.place("aht20")

    def test_templates_detect(self):
        self.assertEqual(templates.detect("读取温湿度"), "weather_oled")
        self.assertEqual(templates.detect("GPS 定位"), "gps_oled")
        self.assertEqual(templates.detect("舵机扫动"), "servo_sweep")
        self.assertEqual(templates.detect("DS18B20 读取温度"), "ds18b20_oled")


if __name__ == "__main__":
    unittest.main()
