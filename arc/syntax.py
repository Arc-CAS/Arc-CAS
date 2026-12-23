"""Calculator grammar. User text never enters a Python or SymPy source parser."""
from dataclasses import dataclass
import re

from .plugins import InputError, Plugin

MAX_SOURCE = 4096
MAX_NODES = 768
MAX_DEPTH = 60
MAX_MATRIX = 12
MAX_DIGITS = 200
# Common Unicode glyphs are normalized before tokenization.
TRANSLATE = str.maketrans({
    "×": "*", "÷": "/", "−": "-", "–": "-", "·": "*", "∙": "*",
    "∞": " inf ", "π": " pi ", "≤": "<=", "≥": ">=",
    "≠": "!=", "→": "->", "（": "(", "）": ")", "，": ",", "；": ";",
    "＝": "=", "′": "'", "″": "''", "²": "^2", "³": "^3",
})
TOKEN = re.compile(
    r"(?P<space>\s+)|(?P<number>(?:[0-9]+(?:\.(?![\*/^])[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)"
    r"|(?P<name>[A-Za-z][A-Za-z0-9_]*)"
    r"|(?P<op>:=|==|!=|<=|>=|\*\*|\.[*/^]|[+\-*/^!,;=()'\[\]<>%√])"
)
BINDING = {":=": 2, "=": 5, "!=": 5, "<": 5, "<=": 5, ">": 5, ">=": 5,
           "+": 10, "-": 10, "*": 20, "/": 20, "%": 20, ".*": 20,
           "./": 20, "^": 40, ".^": 40, "!": 50, "'": 50}


@dataclass(frozen=True, slots=True)
class Node:
    kind: str
    value: str
    args: tuple = ()


def tokens(text):
    pos = 0
    while pos < len(text):
        match = TOKEN.match(text, pos)
        if not match:
            raise InputError(f"第 {pos+1} 位的「{text[pos]}」无法识别")
        kind = match.lastgroup
        value = match[0]
        if kind == "number":
            if len(value) > MAX_DIGITS:
                raise InputError("单个数太长，请改用科学计数法")
            if "e" in value.lower() and abs(int(value.lower().split("e")[1])) > 600:
                raise InputError("科学计数法的指数超出 ±600")
        if kind == "name" and (len(value) > 32 or "__" in value):
            raise InputError("变量名过长或含连续下划线")
        if kind != "space":
            yield kind, {"**": "^", "==": "="}.get(value, value), pos
        pos = match.end()
    yield "end", "", pos


class Parser:
    def __init__(self, source, functions=()):
        if not isinstance(source, str) or not source.strip():
            raise InputError("请先输入算式")
        if len(source) > MAX_SOURCE:
            raise InputError(f"算式太长，最多 {MAX_SOURCE} 个字符")
        self.source = source.translate(TRANSLATE)
        self.stream = iter(tokens(self.source))
        self.current = next(self.stream)
        self.count = 0
        self.functions = functions

    def advance(self, expected=None):
        kind, value, pos = self.current
        if expected and value != expected:
            raise InputError(f"第 {pos+1} 位缺少「{expected}」")
        if kind == "end":
            raise InputError("算式未填完，请检查运算符和括号")
        self.current = next(self.stream)
        return kind, value

    def matrix_separator(self):
        kind, value, pos = self.current
        if pos == 0 or not self.source[pos-1].isspace():
            return False
        # MATLAB row syntax. Blanks before a unary sign delimit the next
        # column only when the sign is immediately followed by its argument.
        if value in ("+", "-"):
            return pos+1 < len(self.source) and not self.source[pos+1].isspace()
        return kind in ("name", "number") or value in ("(", "[", "√")

    def expression(self, minimum=0, depth=0, matrix_row=False):
        self.count += 1
        if self.count > MAX_NODES or depth > MAX_DEPTH:
            raise InputError("算式太复杂，请分步计算")
        kind, token = self.advance()
        if kind == "number":
            left = Node("number", token)
        elif kind == "name":
            # Single variables followed by parentheses imply multiplication,
            # except for dependent variables and registered functions.
            if (self.current[1] == "(" and token.lower() not in ("pi", "ans", "oo", "inf")
                    and (len(token) > 1 or token in self.functions or token in "yfghuvFN")):
                self.advance()
                args = []
                if self.current[1] != ")":
                    while True:
                        args.append(self.expression(0, depth + 1))
                        if self.current[1] != ",":
                            break
                        self.advance()
                self.advance(")")
                left = Node("call", token, tuple(args))
            else:
                left = Node("name", token)
        elif token in ("+", "-"):
            left = Node("unary", token, (self.expression(30, depth+1, matrix_row),))
        elif token == "√":
            left = Node("call", "sqrt", (self.expression(35, depth+1, matrix_row),))
        elif token == "(":
            left = self.expression(0, depth+1)
            self.advance(")")
        elif token == "[":
            rows = [[]]
            while True:
                rows[-1].append(self.expression(0, depth+1, True))
                if self.current[1] == ";":
                    self.advance()
                    rows.append([])
                elif self.current[1] == ",":
                    self.advance()
                elif self.matrix_separator():
                    continue
                else:
                    break
            self.advance("]")
            if any(len(row) != len(rows[0]) for row in rows):
                raise InputError("矩阵每行的列数应相同")
            if max(len(rows), len(rows[0])) > MAX_MATRIX:
                raise InputError(f"矩阵最多 {MAX_MATRIX} 行、{MAX_MATRIX} 列")
            left = Node("array", str(len(rows)), tuple(v for row in rows for v in row))
        else:
            raise InputError(f"「{token}」前缺少内容或位置不正确")

        while True:
            kind, op, pos = self.current
            if matrix_row and self.matrix_separator():
                break
            implicit = kind in ("number", "name") or op in ("(", "[", "√")
            if implicit:
                if kind == "number" and left.kind == "number":
                    raise InputError(f"第 {pos+1} 位前缺少运算符")
                op = "*"
            power = BINDING.get(op, -1)
            if power < minimum:
                break
            if not implicit:
                self.advance()
            if op in ("!", "'"):
                self.count += 1
                if self.count > MAX_NODES:
                    raise InputError("运算符太多，请分步计算")
                left = Node("postfix", op, (left,))
                if op == "'" and self.current[1] == "(":
                    self.advance("(")
                    arg = self.expression(0, depth+1)
                    self.advance(")")
                    left = Node("at", "'", (left, arg))
            else:
                if power == 5 and left.kind == "binary" and BINDING[left.value] == 5:
                    raise InputError("连续比较请分开输入")
                right = self.expression(power if op in ("^", ".^") else power+1, depth+1, matrix_row)
                left = Node("binary", op, (left, right))
        return left

    def parse(self):
        result = self.expression()
        if self.current[0] != "end":
            raise InputError(f"第 {self.current[2]+1} 位多出了「{self.current[1]}」")
        stack = [(result, 0)]
        while stack:
            node, depth = stack.pop()
            if depth > MAX_DEPTH:
                raise InputError("嵌套层数过多，请分步计算")
            stack.extend((a, depth+1) for a in node.args)
        return result


def parse(text, functions=()):
    return Parser(text, functions).parse()


plugin = Plugin("syntax", lambda r: r.add("converter", "expression", parse))
