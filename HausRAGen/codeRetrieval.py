"""
Code Retrieval for HausRAGen
Uses sentence-transformers (all-MiniLM-L6-v2) to find relevant automation rules.
"""
import torch
import re
import os

from sentence_transformers import SentenceTransformer

# ─── Device setup ─────────────────────────────────────────────────────────────

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

# ─── Model (lazy-loaded) ─────────────────────────────────────────────────────

_model = None


def get_model():
    global _model
    if _model is None:
        print(f"  [SentenceTransformer] Loading all-MiniLM-L6-v2 on {DEVICE}...")
        _model = SentenceTransformer('all-MiniLM-L6-v2', device=DEVICE)
        print(f"  [SentenceTransformer] Model loaded.")
    return _model


# ─── Corpus Parser ────────────────────────────────────────────────────────────
# Enhanced TAP.txt format: each entry has applet:{...} and python_script:{...}
# Not valid JSON — parse with regex.

def parse_corpus_file(filepath):
    """
    Parse Enhanced TAP.txt and return a list of dicts:
    { alias, applet_yaml, python_code, combined_text }
    """
    if not os.path.exists(filepath):
        return []

    with open(filepath, 'r', encoding='utf-8') as f:
        raw = f.read()

    # Remove outer brackets
    raw = raw.strip()
    if raw.startswith('['):
        raw = raw[1:]
    if raw.endswith(']'):
        raw = raw[:-1]

    # Split on }, followed by newline and optional whitespace then {
    parts = re.split(r'\},\s*(?=\{)', raw)

    rules = []
    for part in parts:
        part = part.strip()
        if not part or '{' not in part:
            continue

        # Extract alias
        alias_match = re.search(r'(?:alias[:\s]["\'"]?\s*)(.*)', part, re.IGNORECASE)
        alias = alias_match.group(1).strip()[:200] if alias_match else ''

        # Extract applet content
        applet_match = re.search(r'applet:\{(.*?)python_script:', part, re.DOTALL)
        applet_content = applet_match.group(1).strip() if applet_match else ''

        # Extract python code
        python_match = re.search(r'python_script:\{(.*)', part, re.DOTALL)
        python_code = python_match.group(1).strip() if python_match else ''

        # Build combined text for embedding
        combined = f"{alias} {applet_content} {python_code}".strip()

        if combined:
            rules.append({
                'alias': alias,
                'applet': applet_content,
                'python': python_code,
                'combined': combined,
            })

    return rules


# ─── Search ──────────────────────────────────────────────────────────────────

def code_search(search_files, description, model_name=None, k=5):
    """
    Main search function. Returns list of top-k matching rules as dicts.

    Args:
        search_files: list of file paths (uses first existing file)
        description: natural language query from user
        model_name: ignored (SentenceTransformer always used)
        k: number of results to return

    Returns:
        List of { alias, applet, python, score } dicts, sorted by relevance descending
    """
    model = get_model()

    # Load rules from the first applicable file found
    corpus = []
    for fpath in search_files:
        if os.path.exists(fpath):
            corpus = parse_corpus_file(fpath)
            if corpus:
                print(f"  [SentenceTransformer] Loaded {len(corpus)} rules from {os.path.basename(fpath)}")
                break

    if not corpus:
        print("  [SentenceTransformer] No rules loaded — check file paths")
        return []

    # Encode all rule texts at once (batch)
    rule_texts = [r['combined'] for r in corpus]
    rule_embeddings = model.encode(rule_texts, convert_to_tensor=True, show_progress_bar=False)

    # Encode query
    query_embedding = model.encode(description, convert_to_tensor=True)

    # Cosine similarity
    similarities = torch.nn.functional.cosine_similarity(query_embedding, rule_embeddings, dim=-1)

    # Get top-k
    top_scores, top_indices = similarities.topk(min(k, len(corpus)))

    results = []
    for score, idx in zip(top_scores.tolist(), top_indices.tolist()):
        r = corpus[idx].copy()
        r['score'] = float(score)
        results.append(r)

    return results


# ─── CLI ─────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    import sys
    base = os.path.dirname(os.path.abspath(__file__))
    corpus_path = os.path.join(base, 'dataSet', 'enhanced TAP', 'Enhanced TAP.txt')

    if len(sys.argv) > 1:
        query = ' '.join(sys.argv[1:])
    else:
        query = "turn off lights when no motion"

    print(f"\nQuery: {query}\n---")
    results = code_search([corpus_path], query, k=3)
    for r in results:
        print(f"  [{r['score']:.4f}] {r['alias']}")
        print(f"    Python: {r['python'][:80]}...")
        print()
