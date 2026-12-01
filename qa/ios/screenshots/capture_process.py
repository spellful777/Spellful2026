"""Run bounded capture commands, preserving native diagnostics on interruption."""
from __future__ import annotations

import os
from pathlib import Path
import signal
import subprocess


def _signal_group(process: subprocess.Popen, requested_signal: int) -> None:
    # Each command owns a new session, so escalation cannot reach this script or
    # an unrelated simulator command. Include children if the leader has exited.
    try:
        os.killpg(process.pid, requested_signal)
    except ProcessLookupError:
        pass


def command(args: list[str], logfile: Path, timeout: float = 1800, *,
            interrupt_grace: float = 0, termination_grace: float = 10) -> int:
    logfile.parent.mkdir(parents=True, exist_ok=True)
    print("Running:", " ".join(args), flush=True)
    with logfile.open("w") as log:
        with subprocess.Popen(args, stdout=log, stderr=subprocess.STDOUT,
                              start_new_session=True) as process:
            try:
                code = process.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                print("\nCapture command exceeded its timeout.", file=log, flush=True)
                interrupted = False
                if interrupt_grace:
                    # xcodebuild handles SIGINT by stopping tests and writing its
                    # result bundle. Give that work time before forcing shutdown.
                    print(f"Sending SIGINT; allowing {interrupt_grace:g}s for native diagnostics.",
                          file=log, flush=True)
                    _signal_group(process, signal.SIGINT)
                    try:
                        process.wait(timeout=interrupt_grace)
                        interrupted = True
                    except subprocess.TimeoutExpired:
                        pass
                # Even a graceful exit can leave descendants. They must not
                # continue consuming the next device's capture budget.
                _signal_group(process, signal.SIGTERM)
                if not interrupted:
                    print("Sending SIGTERM after the capture deadline.", file=log, flush=True)
                    try:
                        process.wait(timeout=termination_grace)
                    except subprocess.TimeoutExpired:
                        print("Command did not stop; sending SIGKILL.", file=log, flush=True)
                        _signal_group(process, signal.SIGKILL)
                        process.wait()
                # Reap-resistant descendants may outlive a cooperative parent.
                # The parent has now stopped/finalized; end its remaining group.
                _signal_group(process, signal.SIGKILL)
                # A completed result bundle or exit 0 after SIGINT does not turn
                # an over-budget or incomplete test run into a successful one.
                code = 124
    if code:
        print("\n".join(logfile.read_text(errors="replace").splitlines()[-100:]), flush=True)
    return code
