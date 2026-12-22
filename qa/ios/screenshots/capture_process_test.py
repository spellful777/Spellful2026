import contextlib
import io
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import time
import unittest

from capture_process import command


class CaptureProcessChecks(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory(prefix="spellful-capture-command-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.log = self.root / "capture.log"

    def run_command(self, script, *arguments, **options):
        with contextlib.redirect_stdout(io.StringIO()):
            return command([sys.executable, "-c", script, *map(str, arguments)], self.log, **options)

    def test_success_and_failure_exit_codes_and_logs_are_preserved(self):
        for code in (0, 7):
            with self.subTest(code=code):
                self.assertEqual(self.run_command(f"print('native output'); raise SystemExit({code})", timeout=5), code)
                self.assertIn("native output", self.log.read_text())

    def test_interrupt_allows_result_finalization_but_timeout_still_fails(self):
        result = self.root / "Info.plist"
        script = """
import pathlib, signal, sys, time
def finalize(*_):
    pathlib.Path(sys.argv[1]).write_text('finalized native result')
    print('result finalized', flush=True)
    sys.exit(0)
signal.signal(signal.SIGINT, finalize)
print('capture started', flush=True)
while True: time.sleep(0.05)
"""
        code = self.run_command(script, result, timeout=1, interrupt_grace=2, termination_grace=0.1)
        self.assertEqual(code, 124)
        self.assertEqual(result.read_text(), "finalized native result")
        self.assertIn("result finalized", self.log.read_text())
        self.assertIn("Sending SIGINT", self.log.read_text())

    def test_unresponsive_command_is_killed_within_the_cleanup_budget(self):
        script = """
import signal, time
signal.signal(signal.SIGINT, signal.SIG_IGN)
signal.signal(signal.SIGTERM, signal.SIG_IGN)
while True: time.sleep(0.05)
"""
        started = time.monotonic()
        code = self.run_command(script, timeout=1, interrupt_grace=0.1, termination_grace=0.1)
        self.assertEqual(code, 124)
        self.assertLess(time.monotonic() - started, 5)
        self.assertIn("sending SIGKILL", self.log.read_text())


if __name__ == "__main__":
    unittest.main()
