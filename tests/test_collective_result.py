"""The return of a collective result (review of 21-12-2026, point 7): what a published zone may say."""
import unittest

from lab import gateway

K = gateway.POLICY["min_cell"]


def subs(**by):
    return [{"zone": "Z-A", "outcome": o, "effort": {"minutes": 10}} for o, n in by.items() for _ in range(n)]


class CollectiveResult(unittest.TestCase):
    def test_under_the_threshold_a_zone_says_nothing(self):
        c = gateway.cell("Z-A", subs(detected=K - 1))
        self.assertEqual((c["n"], c["suppressed"], c["minutes"], c["outcomes"]), (None, True, None, None))

    def test_answers_are_given_when_each_reaches_the_threshold(self):
        c = gateway.cell("Z-A", subs(detected=K, searched_not_detected=K + 1))
        self.assertEqual(c["outcomes"], {"detected": K, "searched_not_detected": K + 1})
        self.assertEqual((c["n"], c["minutes"], c["outcomes_suppressed"]), (2 * K + 1, 10 * (2 * K + 1), False))

    def test_a_lone_answer_hides_the_split_but_not_the_count(self):
        c = gateway.cell("Z-A", subs(detected=1, searched_not_detected=K + 1))
        self.assertIsNone(c["outcomes"], "one person's answer could be read off the split")
        self.assertEqual((c["n"], c["suppressed"], c["outcomes_suppressed"]), (K + 2, False, True))

    def test_an_empty_zone_is_zero_not_hidden(self):
        c = gateway.cell("Z-A", [])
        self.assertEqual((c["n"], c["suppressed"], c["minutes"], c["outcomes"], c["outcomes_suppressed"]), (0, False, 0, None, False))


if __name__ == "__main__":
    unittest.main()
