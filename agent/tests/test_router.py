"""Tests for the physical auto-router (agent/router.py + agent/board.py)."""
import unittest

from agent import board, router

AHT20 = {"ref": "U1", "module": "aht20", "pins": ["VCC", "GND", "SDA", "SCL"]}
SSD1306 = {"ref": "U2", "module": "ssd1306", "pins": ["VCC", "GND", "SDA", "SCL"]}


def i2c_circuit():
    return (
        [AHT20, SSD1306],
        [
            {"name": "3V3", "terminals": ["3V3", "U1.VCC", "U2.VCC"]},
            {"name": "GND", "terminals": ["GND", "U1.GND", "U2.GND"]},
            {"name": "I2C_SDA", "terminals": ["ESP32.GPIO8", "U1.SDA", "U2.SDA"]},
            {"name": "I2C_SCL", "terminals": ["ESP32.GPIO9", "U1.SCL", "U2.SCL"]},
        ],
    )


class PlacementTests(unittest.TestCase):
    def test_components_do_not_overlap(self):
        components = [{"ref": f"U{i}", "module": "m", "pins": list("ABCD")} for i in range(1, 11)]
        placement = board.place_components(components)
        spans = [(c.half, c.start, c.end) for c in placement.components]
        for half in board.HALVES:
            ranges = sorted((s, e) for h, s, e in spans if h == half)
            for (_, end), (start, _) in zip(ranges, ranges[1:]):
                self.assertLess(end, start, "components overlap on the breadboard")

    def test_too_many_components_fails_loudly(self):
        components = [{"ref": f"U{i}", "module": "m", "pins": list("ABCDEFGH")} for i in range(1, 20)]
        with self.assertRaises(board.BoardError):
            board.place_components(components)

    def test_pin_to_column_mapping(self):
        placement = board.place_components([{"ref": "U1", "module": "aht20", "pins": ["VCC", "GND", "SDA", "SCL"]}])
        component = placement.by_ref("U1")
        self.assertEqual(component.node("VCC"), "C1")
        self.assertEqual(component.node("SCL"), "C4")


class RouterTests(unittest.TestCase):
    def test_i2c_circuit_uses_one_bus_per_signal(self):
        components, connections = i2c_circuit()
        result = router.route(components, connections)
        signal = [n for n in result.nets if not n.hardwired]
        self.assertEqual({n.name for n in signal}, {"I2C_SDA", "I2C_SCL"})
        self.assertEqual(len({n.bus for n in signal}), 2)
        self.assertEqual(result.stats["hardwired_nets"], 2)

    def test_power_net_costs_no_bus(self):
        components = [{"ref": "D1", "module": "led", "pins": ["VCC", "GND", "IN"]}]
        connections = [
            {"name": "5V", "terminals": ["5V", "D1.VCC"]},
            {"name": "GND", "terminals": ["GND", "D1.GND"]},
            {"name": "LED_IN", "terminals": ["ESP32.GPIO6", "D1.IN"]},
        ]
        result = router.route(components, connections)
        self.assertEqual(result.stats["signal_nets"], 1)
        self.assertEqual(result.stats["buses_used"], 1)
        self.assertEqual(result.stats["switches"], 2)

    def test_switch_bitmap_is_in_range(self):
        components, connections = i2c_circuit()
        route = router.route(components, connections).to_dict()
        self.assertEqual(route["bitmap"]["closed"], len(route["switches"]))
        for switch in route["switches"]:
            self.assertLess(switch["chip"], 10)
            self.assertLess(switch["y"], 8)
            self.assertLess(switch["x"], 16)

    def test_route_is_deterministic(self):
        components, connections = i2c_circuit()
        first = router.route(components, connections).to_dict()
        second = router.route(components, connections).to_dict()
        self.assertEqual(first, second)

    def test_bus_capacity_is_enforced(self):
        connections = [
            {"name": f"N{i}", "terminals": [f"C{2 * i - 1}", f"C{2 * i}"]}
            for i in range(1, 18)
        ]
        with self.assertRaises(router.RouteError) as ctx:
            router.route([], connections)
        self.assertEqual(ctx.exception.code, "E_BUS_CAPACITY")

    def test_sixteen_signal_nets_fit(self):
        connections = [
            {"name": f"N{i}", "terminals": [f"C{2 * i - 1}", f"C{2 * i}"]}
            for i in range(1, 17)
        ]
        result = router.route([], connections)
        self.assertEqual(result.stats["signal_nets"], 16)
        self.assertEqual(result.stats["buses_free"], 0)

    def test_rail_short_is_rejected(self):
        with self.assertRaises(router.RouteError) as ctx:
            router.route([], [{"name": "OOPS", "terminals": ["5V", "3V3"]}])
        self.assertEqual(ctx.exception.code, "E_RAIL_SHORT")

    def test_ground_short_is_rejected(self):
        with self.assertRaises(router.RouteError) as ctx:
            router.route([], [{"name": "OOPS", "terminals": ["GND", "5V"]}])
        self.assertEqual(ctx.exception.code, "E_GROUND_SHORT")

    def test_five_volts_on_gpio_is_rejected(self):
        with self.assertRaises(router.RouteError) as ctx:
            router.route([], [{"name": "BAD", "terminals": ["5V", "ESP32.GPIO6"]}])
        self.assertEqual(ctx.exception.code, "E_5V_ON_GPIO")

    def test_column_reused_by_two_nets_is_rejected(self):
        connections = [
            {"name": "A", "terminals": ["ESP32.GPIO6", "C1"]},
            {"name": "B", "terminals": ["ESP32.GPIO6", "C2"]},
        ]
        with self.assertRaises(router.RouteError) as ctx:
            router.route([], connections)
        self.assertEqual(ctx.exception.code, "E_NODE_CONFLICT")

    def test_unknown_pin_fails_with_hint(self):
        with self.assertRaises(router.RouteError) as ctx:
            router.route([AHT20], [{"name": "X", "terminals": ["U1.NOPE"]}])
        self.assertEqual(ctx.exception.code, "E_UNKNOWN_TERMINAL")
        self.assertTrue(ctx.exception.hints)

    def test_route_plan_wraps_device_plan(self):
        plan = {
            "modules": [
                {"uid": "U1", "module_id": "aht20", "pins": ["VCC", "GND", "SDA", "SCL"]},
                {"uid": "U2", "module_id": "ssd1306", "pins": ["VCC", "GND", "SDA", "SCL"]},
            ],
            "nets": [
                {"name": "I2C_SDA", "nodes": ["ESP32.GPIO8", "U1.SDA", "U2.SDA"]},
                {"name": "I2C_SCL", "nodes": ["ESP32.GPIO9", "U1.SCL", "U2.SCL"]},
            ],
        }
        route = router.route_plan(plan)
        self.assertEqual(route["stats"]["signal_nets"], 2)
        self.assertEqual(route["stats"]["components"], 2)


if __name__ == "__main__":
    unittest.main()
