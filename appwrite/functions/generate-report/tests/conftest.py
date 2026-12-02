"""Ensure generate-report function root is importable when running standalone pytest."""

from __future__ import annotations

import os
import sys

_FUNCTION_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _FUNCTION_ROOT not in sys.path:
    sys.path.insert(0, _FUNCTION_ROOT)
