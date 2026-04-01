"""
Token Compression Experiment 5
================================
Three compression passes applied to JavaScript and Python code strings:

  Pass 1 – 语法剪枝 (Syntactic Pruning)
      Removes comments, blank lines, excess whitespace.

  Pass 2 – 声明式重构 (Declarative Refactoring)
      Transforms imperative loops → functional map/filter/reduce patterns.
      (Keeps a comment hint so the logic stays readable.)

  Pass 3 – 结构压缩 (Structural Compression)
      Shortens keywords (function→fn, const→let→, etc.),
      removes optional semicolons, compacts redundant operators.
"""

import re
import subprocess
import os
import tempfile


# ─────────────────────────────────────────────────────────────
# Pass 1: 语法剪枝
# ─────────────────────────────────────────────────────────────

def syntactic_pruning(code: str, lang: str) -> str:
    """Remove comments, collapse excess whitespace."""
    if lang == "javascript":
        # Remove single-line comments
        code = re.sub(r'//[^\n]*', '', code)
        # Remove multi-line comments (including nested – simplified)
        code = re.sub(r'/\*[\s\S]*?\*/', '', code)
    elif lang == "python":
        # Remove '#' comments
        lines = []
        for line in code.splitlines():
            # strip trailing comment, keep docstring-like quoted lines intact
            stripped = line.strip()
            if stripped.startswith('#'):
                continue
            # inline comments
            in_str = False
            result = []
            for ch in line:
                if ch in ('"', "'") and (len(result) == 0 or result[-1] != '\\'):
                    in_str = not in_str
                if not in_str and ch == '#':
                    break
                result.append(ch)
            lines.append(''.join(result))
        code = '\n'.join(lines)

    # Collapse blank lines
    code = re.sub(r'\n\s*\n', '\n', code)
    # Collapse runs of spaces/tabs
    code = re.sub(r'[ \t]+', ' ', code)
    # Trim each line
    code = '\n'.join(line.strip() for line in code.splitlines())
    return code.strip()


# ─────────────────────────────────────────────────────────────
# Pass 2: 声明式重构
# ─────────────────────────────────────────────────────────────

def declarative_refactoring(code: str, lang: str) -> str:
    """
    Transform imperative loops to functional map/filter/reduce.
    Adds a '// → functional' or '# → functional' hint for readability.
    """
    result = code

    if lang == "javascript":
        # for-of with push → map
        result = re.sub(
            r'const\s+(\w+)\s*=\s*\[\];\s*'
            r'for\s*\(\s*(?:const\s+)?(\w+)\s+of\s+(\w+)\)\s*\{\s*'
            r'\1\.push\(([^)]+)\);\s*\}',
            r'const \1 = \3.map(\2 => (\4));  // → functional',
            result
        )
        # classic for-i → map
        result = re.sub(
            r'const\s+(\w+)\s*=\s*\[\];\s*'
            r'for\s*\(\s*let\s+(\w+)\s*=\s*(\d+)\s*;\s*\2\s*<\s*(\w+)\.length\s*;\s*\2\+\+\)\s*\{\s*'
            r'\1\.push\(([^)]+)\);\s*\}',
            r'const \1 = Array.from({length: \4.length-\3},(_,i)=> \5);  // → functional',
            result
        )
        # array with if → filter
        result = re.sub(
            r'const\s+(\w+)\s*=\s*(\w+)\.filter\(\s*\(\s*(?:const\s+)?(\w+)\s*\)\s*=>\s*'
            r'(?:!)?\(\s*([^)]+)\s*(!==|===|>|>=|<|<=)\s*([^)]+)\s*\)\s*\)',
            r'const \1 = \2.filter(\3 => \4\5\6);  // → functional',
            result
        )

    elif lang == "python":
        # list.append in for → list comp / map
        result = re.sub(
            r'(\w+)\s*=\s*\[\]\s*\n\s*for\s+(\w+)\s+in\s+(\w+)\s*:\s*\n\s+(\w+)\.append\(([^)]+)\)',
            r'\1 = [\5 for \2 in \3]  # → functional',
            result
        )
        # for-if → filter-like list comp
        result = re.sub(
            r'(\w+)\s*=\s*\[\s*(\w+)\s+for\s+(\w+)\s+in\s+(\w+)\s+if\s+([^:\n]+)\s*\]',
            r'\1 = [\2 for \3 in \4 if \5]  # → functional',
            result
        )
        # reduce-like loop
        result = re.sub(
            r'(\w+)\s*=\s*(\w+)\s*\n\s*for\s+(\w+)\s+in\s+(\w+)\s*:\s*\n\s+(\w+)\s*\+=\s*(\w+)',
            r'\1 = sum(\6 for \3 in \4)  # → functional',
            result
        )

    return result


# ─────────────────────────────────────────────────────────────
# Pass 3: 结构压缩
# ─────────────────────────────────────────────────────────────

def structural_compression(code: str, lang: str) -> str:
    """Shorten keywords, remove optional semicolons, compact symbols."""
    if lang == "javascript":
        # Keyword shortening (function declarations)
        code = re.sub(r'\bfunction\s+', 'fn ', code)
        # Remove explicit variable declarations
        code = re.sub(r'\bconst\s+', '', code)
        code = re.sub(r'\blet\s+', '', code)
        # Arrow function shortcut
        code = re.sub(r'=>', '→', code)
        # Remove optional semicolons
        code = re.sub(r';\s*\n', '\n', code)
        # Collapse { }
        code = re.sub(r'\s*{\s*', '{', code)
        code = re.sub(r'\s*}\s*', '}', code)
        # Collapse ( )
        code = re.sub(r'\(\s*', '(', code)
        code = re.sub(r'\s*\)', ')', code)
        # Collapse [ ]
        code = re.sub(r'\[\s*', '[', code)
        code = re.sub(r'\s*\]', ']', code)
        # Remove spaces around =>
        code = re.sub(r'\s*→\s*', '→', code)
        # Remove spaces after { and before }
        code = re.sub(r'{\s*([^}]+)\s*}', r'{\1}', code)
        # Remove double spaces
        code = re.sub(r'  +', ' ', code)
        # Trim lines
        code = '\n'.join(line.strip() for line in code.splitlines() if line.strip())

    elif lang == "python":
        # Remove 'self.'
        code = re.sub(r'\bself\.', '', code)
        # Remove 'def __init__(self,'  →  'def __init__('
        code = re.sub(r',\s*self\)', ')', code)
        code = re.sub(r'\(\s*self\s*,', '(', code)
        # Remove 'return '
        code = re.sub(r'\breturn\s+', '→ ', code)
        # Remove 'print('  →  'p('
        code = re.sub(r'\bprint\(', 'p(', code)
        # Remove extra spaces
        code = re.sub(r'  +', ' ', code)
        code = re.sub(r'\n  *\n', '\n', code)
        code = '\n'.join(line.strip() for line in code.splitlines() if line.strip())

    return code.strip()


# ─────────────────────────────────────────────────────────────
#  Terser baseline (JS only)
# ─────────────────────────────────────────────────────────────

def terser_compress(code: str) -> str | None:
    """Run terser via local node_modules to minify JavaScript. Returns None on failure."""
    try:
        terser_path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                   "node_modules", "terser", "bin", "terser")
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
            f.write(code)
            tmp_in = f.name
        result = subprocess.run(
            ['node', terser_path, tmp_in, '--compress', '--mangle'],
            capture_output=True, text=True, timeout=15
        )
        compressed = result.stdout.strip() if result.stdout.strip() else None
        os.unlink(tmp_in)
        return compressed if compressed else None
    except Exception:
        pass
    return None


# ─────────────────────────────────────────────────────────────
#  Unified compressor class
# ─────────────────────────────────────────────────────────────

class CodeCompressor:
    """
    Apply three sequential passes to a code string.
    Supported languages: 'javascript', 'python'.
    """

    PASS_NAMES = {
        "javascript": ["Pass1-语法剪枝", "Pass2-声明式重构", "Pass3-结构压缩"],
        "python":     ["Pass1-语法剪枝", "Pass2-声明式重构", "Pass3-结构压缩"],
    }

    def __init__(self, lang: str):
        self.lang = lang

    def apply_all(self, code: str) -> dict[str, str]:
        p1 = syntactic_pruning(code, self.lang)
        p2 = declarative_refactoring(p1, self.lang)
        p3 = structural_compression(p2, self.lang)
        return {"original": code, "pass1": p1, "pass2": p2, "pass3": p3}

    def apply_named(self, code: str, pass_name: str) -> str:
        """Apply a single named pass for isolated analysis."""
        if pass_name == "Pass1":
            return syntactic_pruning(code, self.lang)
        elif pass_name == "Pass2":
            return declarative_refactoring(code, self.lang)
        elif pass_name == "Pass3":
            return structural_compression(syntactic_pruning(code, self.lang), self.lang)
        return code
