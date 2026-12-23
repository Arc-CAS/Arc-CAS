"""Worker-only bootstrap. Importing the HTTP host does not import SymPy."""
import pickle

from . import ENABLE_STATISTICS, constants, engine, graph, operations, presentation, real_roots, syntax
from .plugins import InputError, Registry


def build_registry(*extensions):
    registry = Registry().use(
        syntax.plugin, engine.plugin, constants.plugin, *operations.plugins, presentation.plugin,
        graph.plugin, real_roots.plugin, graph.analysis,
    )
    if ENABLE_STATISTICS:
        try:
            from .stat_table import plugin
        except ModuleNotFoundError as exc:
            if exc.name != "arc.stat_table":
                raise
        else:
            registry.use(plugin)
    return registry.use(*extensions)


def dispatch(registry, data, session):
    op = registry.find("action", data.get("op"))
    if not op:
        raise InputError("未知的计算操作")
    context = registry.get("engine", "default")(registry, session, data.get("options", {}))
    result = op(context, data)
    return {"ok": True, **result, "state": presentation.state(context)}


def error_text(exc):
    if isinstance(exc, InputError):
        return str(exc)
    if isinstance(exc, (MemoryError, RecursionError, OverflowError)):
        return "超出计算资源限制，请简化算式"
    if isinstance(exc, ZeroDivisionError):
        return "除数不能为 0"
    if isinstance(exc, NotImplementedError):
        return "引擎暂无法求解此形式，请尝试改写算式"
    if "Matrix" in type(exc).__name__ or "Shape" in type(exc).__name__:
        return "请检查矩阵的尺寸、类型和可逆性"
    if isinstance(exc, ValueError):
        return "未能求得结果，请检查变量、定义域或初值"
    return "表达式无法计算，请检查参数类型与算式结构"


def process(registry, data, snapshot):
    # Snapshots only travel through a private parent/child pipe. Never accept
    # bytes from the API or load a file. Commit only a fully successful job.
    try:
        session = pickle.loads(snapshot) if snapshot else engine.Session()
        result = dispatch(registry, data, session)
        updated = pickle.dumps(session, protocol=5)
        if len(updated) > 512 * 1024:
            raise InputError("会话容量不足，请清理变量")
        return result, updated
    except Exception as exc:
        return {"ok": False, "error": error_text(exc)}, None
