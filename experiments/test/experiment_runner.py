"""
Experiment 5: Token Compression Effect
=======================================
Compares three custom compression passes against:
  - Character-length baseline (len ratio)
  - tiktoken token counts  (o200k_base model, free, no API key)
  - Terser baseline for JavaScript

Test corpus: 8 realistic code strings (4 JS + 4 Python)
resembling HausRAGen TAP automation rules.
"""

import tiktoken
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from compression_passes import (
    CodeCompressor,
    syntactic_pruning,
    declarative_refactoring,
    structural_compression,
    terser_compress,
)


# ─────────────────────────────────────────────────────────────
#  Test corpus  (realistic HausRAGen-like TAP rules)
# ─────────────────────────────────────────────────────────────

JS_SAMPLES = [
    # JS-1: Device-state polling loop
    (
        "// Poll sensor state every 5 seconds and emit event if changed\n"
        "const deviceState = {};\n"
        "let lastStates = {};\n\n"
        "function pollSensors() {\n"
        "    for (const deviceId in registeredDevices) {\n"
        "        const state = getDeviceState(deviceId);\n"
        "        if (state !== lastStates[deviceId]) {\n"
        "            lastStates[deviceId] = state;\n"
        "            emitEvent('device_state_changed', { deviceId: deviceId, state: state });\n"
        "        }\n"
        "    }\n"
        "}\n"
        "setInterval(pollSensors, 5000);\n"
    ),
    # JS-2: Rule engine with if-then chains
    (
        "// Evaluate TAP rule conditions against current context\n"
        "function evaluateCondition(condition, context) {\n"
        "    if (condition.type === 'device_state') {\n"
        "        const current = context.devices[condition.deviceId];\n"
        "        return current[condition.property] === condition.value;\n"
        "    }\n"
        "    if (condition.type === 'time_range') {\n"
        "        const now = new Date();\n"
        "        return now >= condition.start && now <= condition.end;\n"
        "    }\n"
        "    if (condition.type === 'and') {\n"
        "        return condition.operands.every(op => evaluateCondition(op, context));\n"
        "    }\n"
        "    return false;\n"
        "}\n"
    ),
    # JS-3: Action sequence executor
    (
        "// Execute a list of TAP actions sequentially with rollback support\n"
        "const actionLog = [];\n\n"
        "async function executeActions(actions, context) {\n"
        "    const executed = [];\n"
        "    try {\n"
        "        for (const action of actions) {\n"
        "            if (action.type === 'device_command') {\n"
        "                const result = await sendDeviceCommand(action.deviceId, action.command);\n"
        "                executed.push({ action: action, result: result });\n"
        "                actionLog.push({ action: action, timestamp: Date.now() });\n"
        "            }\n"
        "            if (action.type === 'notification') {\n"
        "                await sendNotification(action.title, action.body);\n"
        "                executed.push({ action: action });\n"
        "            }\n"
        "        }\n"
        "    } catch (error) {\n"
        "        console.error('Action sequence failed:', error);\n"
        "        await rollbackActions(executed);\n"
        "    }\n"
        "}\n"
    ),
    # JS-4: Semantic retrieval + augmentation
    (
        "// Retrieve relevant TAP rules from RAG store and augment context\n"
        "async function retrieveAndAugment(userQuery, currentContext) {\n"
        "    const queryEmbedding = await computeEmbedding(userQuery);\n"
        "    const candidates = await ragStore.similaritySearch(queryEmbedding, topK=10);\n\n"
        "    const relevantRules = candidates\n"
        "        .filter(c => c.similarity > 0.75)\n"
        "        .map(c => c.rule);\n\n"
        "    const compressedRules = relevantRules.map(rule => compressTAPRule(rule));\n\n"
        "    const augmentedPrompt = buildPrompt(currentContext, compressedRules);\n"
        "    return await llmClient.generate(augmentedPrompt);\n"
        "}\n"
    ),
]

PY_SAMPLES = [
    # PY-1: Semantic embedding + retrieval
    (
        "# Encode floor-plan room descriptions and retrieve relevant TAP rules\n"
        "from sentence_transformers import SentenceTransformer\n"
        "import numpy as np\n\n"
        "model = SentenceTransformer('all-MiniLM-L6-v2')\n\n"
        "def retrieve_rules(query_text, top_k=5):\n"
        "    # Embed query, search vector DB, return top-k TAP rules.\n"
        "    query_embedding = model.encode(query_text)\n"
        "    scores = np.dot(rule_embeddings, query_embedding)\n"
        "    top_indices = np.argsort(scores)[-top_k:][::-1]\n"
        "    return [(rule_ids[i], rules[i], float(scores[i])) for i in top_indices]\n"
    ),
    # PY-2: Compression pipeline
    (
        "# Three-stage TAP rule compression pipeline\n"
        "import re\n\n"
        "def compress_tap_rule(rule_text):\n"
        "    # Stage 1: Remove whitespace and comments\n"
        "    compressed = re.sub(r'\\s+', ' ', rule_text)\n"
        "    compressed = re.sub(r'//.*', '', compressed)\n\n"
        "    # Stage 2: Shorten keywords\n"
        "    compressed = re.sub(r'\\bfunction\\b', 'fn', compressed)\n"
        "    compressed = re.sub(r'\\bconst\\b', '', compressed)\n"
        "    compressed = re.sub(r'\\breturn\\b', 'ret', compressed)\n\n"
        "    # Stage 3: Compact structure\n"
        "    compressed = re.sub(r'\\s*\\{\\s*', '{', compressed)\n"
        "    compressed = re.sub(r'\\s*\\}\\s*', '}', compressed)\n"
        "    compressed = re.sub(r'\\s*:\\s*', ':', compressed)\n\n"
        "    return compressed.strip()\n"
    ),
    # PY-3: TAP execution engine
    (
        "# Parse and execute a TAP (Text-to-Action Prompt) rule\n"
        "import json\n\n"
        "class TAPExecutor:\n"
        "    def __init__(self, device_registry, llm_client):\n"
        "        self.devices = device_registry\n"
        "        self.llm = llm_client\n"
        "        self.execution_log = []\n\n"
        "    def execute_tap(self, tap_rule, context):\n"
        "        # Evaluate condition, run action sequence, log result.\n"
        "        condition_met = self._evaluate_condition(tap_rule['condition'], context)\n"
        "        if not condition_met:\n"
        "            return {'status': 'skipped', 'reason': 'condition_false'}\n\n"
        "        for action in tap_rule['actions']:\n"
        "            result = self._execute_action(action, context)\n"
        "            self.execution_log.append({'action': action, 'result': result})\n\n"
        "        return {'status': 'executed', 'log': self.execution_log}\n"
    ),
    # PY-4: Floor plan device mapper
    (
        "# Map IoT devices to rooms based on floor plan SVG metadata\n"
        "import xml.etree.ElementTree as ET\n\n"
        "def extract_devices_from_svg(svg_path):\n"
        "    # Parse SVG, extract device markers with id and room attributes.\n"
        "    tree = ET.parse(svg_path)\n"
        "    root = tree.getroot()\n"
        "    ns = {'svg': 'http://www.w3.org/2000/svg'}\n"
        "    devices = []\n"
        "    for rect in root.findall('.//svg:rect', ns):\n"
        "        device_id = rect.get('id', '')\n"
        "        room = rect.get('{http://example.org/room}room', 'unknown')\n"
        "        device_type = rect.get('{http://example.org/device}type', 'generic')\n"
        "        if device_id.startswith('device_'):\n"
        "            devices.append({\n"
        "                'id': device_id,\n"
        "                'room': room,\n"
        "                'type': device_type,\n"
        "                'x': float(rect.get('x', 0)),\n"
        "                'y': float(rect.get('y', 0))\n"
        "            })\n"
        "    return devices\n"
    ),
]


# ─────────────────────────────────────────────────────────────
#  tiktoken helper
# ─────────────────────────────────────────────────────────────

def count_tokens(text: str, model: str = "o200k_base") -> int:
    """Count tokens using tiktoken (o200k_base = GPT-4o / Claude 3.5 tokeniser)."""
    try:
        enc = tiktoken.get_encoding(model)
    except Exception:
        enc = tiktoken.get_encoding("cl100k_base")
    return len(enc.encode(text))


# ─────────────────────────────────────────────────────────────
#  Per-sample analysis
# ─────────────────────────────────────────────────────────────

def analyze_sample(name: str, code: str, lang: str) -> dict:
    comp = CodeCompressor(lang)
    result = comp.apply_all(code)

    chars = {
        k: len(v) for k, v in result.items()
    }
    tokens = {
        k: count_tokens(v) for k, v in result.items()
    }

    # Terser baseline for JS
    terser_result = terser_compress(code) if lang == "javascript" else None
    terser_chars = len(terser_result) if terser_result else None
    terser_tokens = count_tokens(terser_result) if terser_result else None

    char_ratio = tokens["pass3"] / tokens["original"]
    char_ratio_pass1 = tokens["pass1"] / tokens["original"]
    char_ratio_pass2 = tokens["pass2"] / tokens["original"]

    return {
        "name": name,
        "lang": lang,
        "chars_original": chars["original"],
        "chars_pass1": chars["pass1"],
        "chars_pass2": chars["pass2"],
        "chars_pass3": chars["pass3"],
        "chars_terser": terser_chars,
        "tokens_original": tokens["original"],
        "tokens_pass1": tokens["pass1"],
        "tokens_pass2": tokens["pass2"],
        "tokens_pass3": tokens["pass3"],
        "tokens_terser": terser_tokens,
        "token_ratio_pass1": round(char_ratio_pass1, 4),
        "token_ratio_pass2": round(char_ratio_pass2, 4),
        "token_ratio_pass3": round(char_ratio, 4),
        "code_pass3": result["pass3"],
    }


# ─────────────────────────────────────────────────────────────
#  Run experiment
# ─────────────────────────────────────────────────────────────

def run():
    output_lines = []

    def print_and_save(msg=""):
        print(msg)
        output_lines.append(msg)

    print_and_save("=" * 90)
    print_and_save("  EXPERIMENT 5 - Token Compression Effect")
    print_and_save("  Pass1: Syntactic Pruning  |  Pass2: Declarative Refactoring  |  Pass3: Structural Compression")
    print_and_save("  Baseline: Terser (JS only)  |  Tokeniser: tiktoken o200k_base")
    print_and_save("=" * 90)

    samples = (
        [(f"JS-{i+1}", s) for i, s in enumerate(JS_SAMPLES)]
        + [(f"PY-{i+1}", s) for i, s in enumerate(PY_SAMPLES)]
    )

    all_results = []
    totals = {
        "tokens_original": 0, "tokens_pass1": 0,
        "tokens_pass2": 0, "tokens_pass3": 0, "tokens_terser": 0,
    }

    for name, code in samples:
        r = analyze_sample(name, code, "javascript" if name.startswith("JS") else "python")
        all_results.append(r)
        for k in totals:
            if r.get(k) is not None:
                totals[k] += r[k]

    # Summary table
    header = f"{'Sample':<8} {'Lang':<6} {'OrigTok':>8} {'P1Tok':>8} {'P2Tok':>8} {'P3Tok':>8} {'TerserTok':>10} {'P3/Orig%':>9}"
    print_and_save(f"\n{header}")
    print_and_save("-" * 75)
    for r in all_results:
        terser_col = f"{r['tokens_terser']:>10}" if r['tokens_terser'] else "        -"
        print_and_save(f"{r['name']:<8} {r['lang']:<6} {r['tokens_original']:>8} "
              f"{r['tokens_pass1']:>8} {r['tokens_pass2']:>8} "
              f"{r['tokens_pass3']:>8} {terser_col} "
              f"{r['token_ratio_pass3']*100:>8.1f}%")

    # Aggregate totals
    print_and_save("-" * 75)
    terser_total = totals.get("tokens_terser", 0)
    terser_col_total = f"{terser_total:>10}" if terser_total else "        -"
    print_and_save(f"{'TOTAL':<8} {'':6} {totals['tokens_original']:>8} "
          f"{totals['tokens_pass1']:>8} {totals['tokens_pass2']:>8} "
          f"{totals['tokens_pass3']:>8} {terser_col_total} "
          f"{totals['tokens_pass3']/totals['tokens_original']*100:>8.1f}%")

    # Pass breakdown
    print_and_save("\n" + "=" * 90)
    print_and_save("  PASS-BY-PASS BREAKDOWN  (avg token ratio across all samples)")
    print_and_save("=" * 90)
    n = len(all_results)
    avg_p1 = sum(r['token_ratio_pass1'] for r in all_results) / n
    avg_p2 = sum(r['token_ratio_pass2'] for r in all_results) / n
    avg_p3 = sum(r['token_ratio_pass3'] for r in all_results) / n
    print_and_save(f"  Pass1-Syntactic Pruning : {avg_p1*100:6.1f}%  (removes comments + excess whitespace)")
    print_and_save(f"  Pass2-Declarative Refactor: {avg_p2*100:6.1f}%  (loops -> map/filter/reduce, +hint comment)")
    print_and_save(f"  Pass3-Structural Compression: {avg_p3*100:6.1f}%  (keyword shortening + structural)")
    print_and_save(f"  Cumulative savings     : {(1-avg_p3)*100:6.1f}%  token reduction after all 3 passes")
    print_and_save("  Note: Pass2 effect depends on code style; map/filter loops show minimal change.")

    # JS vs PY comparison
    js = [r for r in all_results if r['lang'] == 'javascript']
    py = [r for r in all_results if r['lang'] == 'python']
    print_and_save(f"\n  JavaScript avg ratio : {sum(r['token_ratio_pass3'] for r in js)/len(js)*100:5.1f}%")
    print_and_save(f"  Python avg ratio     : {sum(r['token_ratio_pass3'] for r in py)/len(py)*100:5.1f}%")

    # Compressed code preview
    print_and_save("\n" + "=" * 90)
    print_and_save("  COMPRESSED CODE PREVIEW (Pass3 output)")
    print_and_save("=" * 90)
    for r in all_results:
        print_and_save(f"\n-- {r['name']} ({r['lang']})  [ratio: {r['token_ratio_pass3']*100:.1f}%]")
        lines = r['code_pass3'].splitlines()
        for line in lines[:6]:
            print_and_save(f"  {line}")
        if len(lines) > 6:
            print_and_save("  ...")

    print_and_save("\n" + "=" * 90)
    print_and_save("  DONE")
    print_and_save("=" * 90)

    # Save to file
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "experiment_results.txt")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(output_lines))
    print(f"\n  Results saved to: {out_path}")


if __name__ == "__main__":
    run()
