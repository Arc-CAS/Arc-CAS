"""Process entry point. Its only input channel is the launcher's private pipe."""
import pickle
import sys
import os


def run():
    os.environ.setdefault("SYMPY_CACHE_SIZE", "128")
    try:
        import resource
        soft, hard = resource.getrlimit(resource.RLIMIT_AS)
        size = 256 * 1024 * 1024
        if soft < 0 or soft > size:
            resource.setrlimit(resource.RLIMIT_AS, (size, hard))
    except (ImportError, OSError, ValueError, AttributeError):
        pass
    outgoing = sys.stdout.buffer
    sys.stdout = sys.stderr
    from .runtime import build_registry, process
    registry = build_registry()
    try:
        while True:
            data, snapshot = pickle.load(sys.stdin.buffer)
            response = process(registry, data, snapshot)
            pickle.dump(response, outgoing, protocol=5)
            outgoing.flush()
    except (EOFError, BrokenPipeError):
        pass


if __name__ == "__main__":
    run()
