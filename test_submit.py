"""Unit tests for submit.py pure functions."""

import tempfile
import unittest
from pathlib import Path

from submit import (
    ValidationResult,
    parse_csrf_token,
)


class TestParseCsrfToken(unittest.TestCase):
    def test_extracts_token_from_meta(self):
        html = (
            '<meta name="csrf-param" content="_csrf-frontend">\n'
            '<meta name="csrf-token" content="abc123==">\n'
        )
        self.assertEqual(parse_csrf_token(html), "abc123==")

    def test_handles_extra_whitespace(self):
        html = '<meta  name="csrf-token"   content="xyz">'
        self.assertEqual(parse_csrf_token(html), "xyz")

    def test_raises_when_missing(self):
        with self.assertRaises(ValueError):
            parse_csrf_token("<html>no token here</html>")


from submit import parse_validation_response  # noqa: E402


class TestParseValidationResponse(unittest.TestCase):
    def test_valid_account_strips_address_and_ignores_payment(self):
        # Real shape from the live endpoint, with leading space inside the address.
        text = '[" Ірпінь, вул. X 25, кв.1", 1235.52, 1]'
        result = parse_validation_response(text)
        self.assertEqual(result, ValidationResult(address="Ірпінь, вул. X 25, кв.1", zones=1))

    def test_unknown_account_returns_none(self):
        self.assertIsNone(parse_validation_response("null"))

    def test_two_zone_meter(self):
        text = '["Address", 0, 2]'
        self.assertEqual(parse_validation_response(text).zones, 2)

    def test_unexpected_shape_raises(self):
        with self.assertRaises(ValueError):
            parse_validation_response('"some string"')

    def test_zones_not_int_raises(self):
        with self.assertRaises(ValueError):
            parse_validation_response('["addr", 0, "many"]')


from submit import parse_submit_response  # noqa: E402


class TestParseSubmitResponse(unittest.TestCase):
    def test_status_true_double_encoded(self):
        # Outer is JSON-encoded string, inner is JSON object with status field.
        self.assertTrue(parse_submit_response('"{\\"status\\":true}"'))

    def test_status_false_double_encoded(self):
        self.assertFalse(parse_submit_response('"{\\"status\\":false}"'))

    def test_status_true_single_encoded_fallback(self):
        # Defensive: if the server ever returns a plain object, handle it too.
        self.assertTrue(parse_submit_response('{"status":true}'))

    def test_null_returns_none(self):
        self.assertIsNone(parse_submit_response("null"))

    def test_no_status_key_returns_none(self):
        self.assertIsNone(parse_submit_response('"{\\"foo\\":1}"'))

    def test_garbage_returns_none(self):
        self.assertIsNone(parse_submit_response('"plain text not json"'))


from submit import write_log_entry  # noqa: E402


class TestWriteLogEntry(unittest.TestCase):
    def test_appends_lines(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "log.txt"
            write_log_entry(1500, "accepted", '{"status":true}', log_path=log)
            write_log_entry(1620, "rejected", '{"status":false}', log_path=log)
            lines = log.read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(lines), 2)
            self.assertIn("reading=1500", lines[0])
            self.assertIn("status=accepted", lines[0])
            self.assertIn("reading=1620", lines[1])
            self.assertIn("status=rejected", lines[1])

    def test_failure_does_not_raise(self):
        # Parent directory does not exist -> write must fail silently.
        try:
            write_log_entry(1, "accepted", "x", log_path=Path("/nonexistent/dir/log.txt"))
        except Exception as e:
            self.fail(f"write_log_entry must not raise on I/O failure, raised: {e}")


if __name__ == "__main__":
    unittest.main()
