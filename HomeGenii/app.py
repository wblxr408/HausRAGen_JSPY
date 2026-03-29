"""
HausRAGen Python ML Service (Flask API)
HausRAGen 机器学习算法引擎，独立微服务，供 Node.js 后端调用。
"""
import sys
import os
import json
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

# ─── Lazy imports (defer heavy torch/transformers loading) ───────────────────
_semantic_clusterer = None


def get_semantic_clusterer():
    global _semantic_clusterer
    if _semantic_clusterer is None:
        from semanticClustering import (
            SemanticClusterer,
            compute_bsr_similarity_matrix,
            extract_lsr_similarity_matrix,
        )
        _semantic_clusterer = {
            'cls': SemanticClusterer,
            'bsr': compute_bsr_similarity_matrix,
            'lsr': extract_lsr_similarity_matrix,
        }
    return _semantic_clusterer


# ─── Endpoints ────────────────────────────────────────────────────────────────

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'service': 'HausRAGen-ML', 'base_dir': BASE_DIR})


@app.route('/semantic-cluster', methods=['POST'])
def semantic_cluster():
    """
    Body: { "codes": [...], "k": 20 }
    Returns: { "labels": [...] }
    """
    data = request.get_json()
    if not data or 'codes' not in data:
        return jsonify({'error': 'Missing "codes" in request body'}), 400

    codes = data['codes']
    k = data.get('k', 20)
    weight_path = os.path.join(BASE_DIR, 'weights.pkl')

    if not codes:
        return jsonify({'error': '"codes" list is empty'}), 400

    try:
        sc = get_semantic_clusterer()
        S_bsr = sc['bsr'](codes)
        S_lsr = sc['lsr'](codes)
        clusterer = sc['cls'](k=k, weight_path=weight_path if os.path.exists(weight_path) else None)
        labels = clusterer.cluster(S_bsr, S_lsr)
        return jsonify({'labels': labels.tolist()})
    except Exception as e:
        import traceback
        return jsonify({'error': str(e), 'trace': traceback.format_exc()}), 500


@app.route('/code-search', methods=['POST'])
def code_search():
    """
    Body: { "query": "...", "search_files": [...], "model": "CodeT5", "k": 1 }
    Returns: { "found": true/false }
    """
    data = request.get_json()
    if not data or 'query' not in data:
        return jsonify({'error': 'Missing "query" in request body'}), 400

    query = data['query']
    search_files = data.get('search_files', [])
    model_name = data.get('model', 'CodeT5')
    k = data.get('k', 1)

    if not search_files:
        return jsonify({'error': 'Missing "search_files" in request body'}), 400

    try:
        from codeRetrieval import code_search as do_search
        found = do_search(search_files, query, model_name)
        return jsonify({'found': found, 'results': found})
    except Exception as e:
        import traceback
        return jsonify({'error': str(e), 'trace': traceback.format_exc()}), 500


@app.route('/classify', methods=['POST'])
def classify():
    """
    Body: { "description": "..." }
    Returns: { "scenes": [...] }
    NOTE: requires fine-tuned BERT model at models/fine_tuned_bert_model.pth
          and training data at dataset/output.json
    """
    data = request.get_json()
    if not data or 'description' not in data:
        return jsonify({'error': 'Missing "description" in request body'}), 400

    description = data['description']
    model_path = os.path.join(BASE_DIR, 'models', 'fine_tuned_bert_model.pth')

    # Check if model file exists before attempting to load
    if not os.path.exists(model_path):
        return jsonify({
            'error': 'Model weights not found',
            'hint': f'训练模型并保存到 {model_path}',
            'scenes': []
        }), 404

    try:
        from query_cluster import classPredict
        scenes = classPredict(description)
        return jsonify({'scenes': list(scenes)})
    except FileNotFoundError as e:
        return jsonify({
            'error': f'Model or dataset file not found: {str(e)}',
            'hint': f'检查 {model_path} 和 dataset/output.json 是否存在',
            'scenes': []
        }), 404
    except Exception as e:
        import traceback
        return jsonify({'error': str(e), 'trace': traceback.format_exc()}), 500


@app.route('/compress', methods=['POST'])
def compress():
    """
    Body: { "rules": ["rule1", "rule2", ...] }
    Returns: { "compressed": [...] }
    """
    data = request.get_json()
    if not data or 'rules' not in data:
        return jsonify({'error': 'Missing "rules" in request body'}), 400

    try:
        from compression import batch_compress_rules
        compressed = batch_compress_rules(data['rules'])
        return jsonify({'compressed': compressed})
    except Exception as e:
        import traceback
        return jsonify({'error': str(e), 'trace': traceback.format_exc()}), 500


# ─── Run ─────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    port = int(os.environ.get('ML_SERVICE_PORT', 5001))
    print(f'  HausRAGen ML Service starting on port {port}...')
    print(f'  Base dir: {BASE_DIR}')
    print(f'  CUDA available: ', end='')
    try:
        import torch
        print(torch.cuda.is_available())
    except Exception:
        print('N/A')
    app.run(host='0.0.0.0', port=port, debug=False, threaded=True)
