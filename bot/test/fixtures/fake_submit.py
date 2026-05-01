#!/usr/bin/env python3
"""Fake submit.py for runner tests. Behaviour controlled by argv."""
import sys
import time

if "--sleep" in sys.argv:
    # Sleep forever; test will kill us via timeout.
    time.sleep(60)

if "--fail" in sys.argv:
    print("stderr line", file=sys.stderr)
    sys.exit(2)

if "--reject" in sys.argv:
    print("rejected stdout")
    sys.exit(1)

print("hello stdout")
print("more stdout")
sys.exit(0)
