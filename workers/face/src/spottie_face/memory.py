"""Keep the idle worker small: Railway bills RAM per minute, busy or not."""

import ctypes
import sys

import onnxruntime


def session_options() -> onnxruntime.SessionOptions:
    """Options without ONNX Runtime's CPU arena, which never returns its peak size to the OS."""
    options = onnxruntime.SessionOptions()
    options.enable_cpu_mem_arena = False
    return options


def _load_malloc_trim():
    if not sys.platform.startswith("linux"):
        return None
    try:
        return ctypes.CDLL("libc.so.6").malloc_trim
    except (OSError, AttributeError):  # not glibc
        return None


_malloc_trim = _load_malloc_trim()


def release_free_memory() -> None:
    """Hand freed heap pages back to the OS; glibc otherwise keeps them after large photos."""
    if _malloc_trim is not None:
        _malloc_trim(0)
