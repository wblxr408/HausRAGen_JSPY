import ast
import numpy as np
from collections import defaultdict
import networkx as nx
from sklearn.cluster import KMeans
from sklearn.metrics.pairwise import cosine_similarity
import pickle
import os
import re
import torch
from transformers import BertTokenizer, BertModel


class BERTEncoder:
    def __init__(self, model_name='bert-base-uncased'):
        self.tokenizer = BertTokenizer.from_pretrained(model_name)
        self.model = BertModel.from_pretrained(model_name)
        self.model.eval()
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.model.to(self.device)
    
    def encode(self, text):
        with torch.no_grad():
            inputs = self.tokenizer(text, return_tensors='pt', padding=True, 
                                   truncation=True, max_length=512)
            inputs = {k: v.to(self.device) for k, v in inputs.items()}
            outputs = self.model(**inputs)
            embedding = outputs.last_hidden_state[:, 0, :].cpu().numpy()
            return embedding.squeeze()


class CFGBuilder(ast.NodeVisitor):
    def __init__(self):
        self.cfg = nx.DiGraph()
        self.current_block = 0
        self.block_statements = defaultdict(list)
        self.edges = []
        self.entry_block = 0
        self.exit_blocks = []
        
    def new_block(self):
        self.current_block += 1
        return self.current_block
    
    def visit_FunctionDef(self, node):
        entry = self.current_block
        for stmt in node.body:
            self.visit(stmt)
        return entry
    
    def visit_If(self, node):
        test_block = self.current_block
        self.block_statements[test_block].append(('control', ast.unparse(node.test)))
        
        then_block = self.new_block()
        self.current_block = then_block
        for stmt in node.body:
            self.visit(stmt)
        then_exit = self.current_block
        
        if node.orelse:
            else_block = self.new_block()
            self.current_block = else_block
            for stmt in node.orelse:
                self.visit(stmt)
            else_exit = self.current_block
            self.edges.append((test_block, then_block, 'conditional'))
            self.edges.append((test_block, else_block, 'conditional'))
            
            merge_block = self.new_block()
            self.edges.append((then_exit, merge_block, 'sequential'))
            self.edges.append((else_exit, merge_block, 'sequential'))
            self.current_block = merge_block
        else:
            merge_block = self.new_block()
            self.edges.append((test_block, then_block, 'conditional'))
            self.edges.append((then_exit, merge_block, 'sequential'))
            self.edges.append((test_block, merge_block, 'conditional'))
            self.current_block = merge_block
    
    def visit_While(self, node):
        loop_header = self.current_block
        self.block_statements[loop_header].append(('control', ast.unparse(node.test)))
        
        loop_body = self.new_block()
        self.edges.append((loop_header, loop_body, 'conditional'))
        self.current_block = loop_body
        for stmt in node.body:
            self.visit(stmt)
        body_exit = self.current_block
        self.edges.append((body_exit, loop_header, 'sequential'))
        
        exit_block = self.new_block()
        self.edges.append((loop_header, exit_block, 'conditional'))
        self.current_block = exit_block
    
    def visit_For(self, node):
        loop_header = self.current_block
        self.block_statements[loop_header].append(('control', f"for {ast.unparse(node.target)} in {ast.unparse(node.iter)}"))
        
        loop_body = self.new_block()
        self.edges.append((loop_header, loop_body, 'conditional'))
        self.current_block = loop_body
        for stmt in node.body:
            self.visit(stmt)
        body_exit = self.current_block
        self.edges.append((body_exit, loop_header, 'sequential'))
        
        exit_block = self.new_block()
        self.edges.append((loop_header, exit_block, 'conditional'))
        self.current_block = exit_block
    
    def visit_Call(self, node):
        call_str = ast.unparse(node)
        self.block_statements[self.current_block].append(('api', call_str))
    
    def visit_Assign(self, node):
        if isinstance(node.value, ast.Call):
            self.visit(node.value)
        self.generic_visit(node)
    
    def visit_Expr(self, node):
        if isinstance(node.value, ast.Call):
            self.visit(node.value)
    
    def visit_Return(self, node):
        if node.value and isinstance(node.value, ast.Call):
            self.visit(node.value)
        self.exit_blocks.append(self.current_block)


def build_cfg_from_code(code_str):
    try:
        tree = ast.parse(code_str)
        builder = CFGBuilder()
        builder.visit(tree)
        return builder
    except Exception as e:
        return None


class SemanticGraphBuilder:
    def __init__(self, cfg_builder):
        self.cfg = cfg_builder
        self.V = []
        self.A = []
        self.node_features = []
        self.entry_anchors = {}
        self.exit_anchors = {}
        
    def build(self):
        if self.cfg is None:
            return None, None
        
        self.V = []
        self.A = []
        node_id = 0
        
        for block_id, stmts in self.cfg.block_statements.items():
            if len(stmts) == 0:
                continue
            
            prev = None
            first_node = None
            
            api_calls = [s for s in stmts if s[0] == 'api']
            control_stmts = [s for s in stmts if s[0] == 'control']
            
            if len(api_calls) > 0:
                for stmt_type, stmt_content in api_calls:
                    v = node_id
                    self.V.append(v)
                    self.node_features.append(('api', stmt_content))
                    
                    if prev is not None:
                        self.A.append((prev, v, 'sequential'))
                    
                    if first_node is None:
                        first_node = v
                        self.entry_anchors[block_id] = v
                    
                    prev = v
                    node_id += 1
                
                if prev is not None:
                    self.exit_anchors[block_id] = prev
            
            elif len(control_stmts) > 0:
                v = node_id
                self.V.append(v)
                control_content = control_stmts[0][1]
                self.node_features.append(('control', control_content))
                self.entry_anchors[block_id] = v
                self.exit_anchors[block_id] = v
                node_id += 1
        
        for src, dst, edge_type in self.cfg.edges:
            if src in self.exit_anchors and dst in self.entry_anchors:
                src_node = self.exit_anchors[src]
                dst_node = self.entry_anchors[dst]
                self.A.append((src_node, dst_node, edge_type))
        
        return self.V, self.A


class GNNEncoder:
    def __init__(self, hidden_dim=768):
        self.hidden_dim = hidden_dim
    
    def encode(self, node_embeddings, edges):
        if len(node_embeddings) == 0:
            return np.zeros(self.hidden_dim)
        
        n_nodes = len(node_embeddings)
        adj_matrix = np.zeros((n_nodes, n_nodes))
        
        for src, dst, _ in edges:
            if src < n_nodes and dst < n_nodes:
                adj_matrix[src][dst] = 1
        
        degree = np.sum(adj_matrix, axis=1) + 1
        degree_matrix = np.diag(1.0 / np.sqrt(degree))
        normalized_adj = degree_matrix @ adj_matrix @ degree_matrix
        
        propagated = normalized_adj @ node_embeddings
        
        return propagated


def extract_bsr(code_str, bert_encoder=None):
    if bert_encoder is None:
        bert_encoder = BERTEncoder()
    
    cfg_builder = build_cfg_from_code(code_str)
    if cfg_builder is None:
        return np.zeros(768)
    
    sg_builder = SemanticGraphBuilder(cfg_builder)
    nodes, edges = sg_builder.build()
    
    if nodes is None or len(nodes) == 0:
        return np.zeros(768)
    
    node_embeddings = []
    for node_type, content in sg_builder.node_features:
        embedding = bert_encoder.encode(content)
        node_embeddings.append(embedding)
    
    node_embeddings = np.array(node_embeddings)
    
    gnn_encoder = GNNEncoder(hidden_dim=node_embeddings.shape[1])
    propagated_embeddings = gnn_encoder.encode(node_embeddings, edges)
    
    bsr = np.mean(propagated_embeddings, axis=0)
    
    return bsr


def compute_bsr_similarity_matrix(code_list):
    bert_encoder = BERTEncoder()
    
    bsr_vectors = []
    for code in code_list:
        bsr = extract_bsr(code, bert_encoder)
        bsr_vectors.append(bsr)
    
    bsr_vectors = np.array(bsr_vectors)
    
    n = len(bsr_vectors)
    similarity_matrix = np.zeros((n, n))
    for i in range(n):
        for j in range(n):
            norm_i = np.linalg.norm(bsr_vectors[i])
            norm_j = np.linalg.norm(bsr_vectors[j])
            if norm_i > 0 and norm_j > 0:
                similarity_matrix[i][j] = np.dot(bsr_vectors[i], bsr_vectors[j]) / (norm_i * norm_j)
            else:
                similarity_matrix[i][j] = 0.0
    
    return similarity_matrix


class DirichletMixtureModel:
    def __init__(self, K=20, alpha=0.8, beta=0.01, n_iters=100):
        self.K = K
        self.alpha = alpha
        self.beta = beta
        self.n_iters = n_iters
        
    def run(self, docs, V):
        D = len(docs)
        self.doc_count = np.zeros(self.K)
        self.doc_count_total = D
        self.topic_word_count = np.zeros((self.K, V))
        self.topic_word_count_sum = np.zeros(self.K)
        
        self.cluster_doc_dict = defaultdict(list)
        self.cluster_word_distribution = defaultdict(dict)
        
        doc_topic = np.random.randint(0, self.K, D)
        
        for d in range(D):
            topic = doc_topic[d]
            self.doc_count[topic] += 1
            self.cluster_doc_dict[topic].append(d)
            for word in docs[d]:
                self.topic_word_count[topic][word] += 1
                self.topic_word_count_sum[topic] += 1
        
        for iteration in range(self.n_iters):
            for d in range(D):
                old_topic = doc_topic[d]
                
                self.doc_count[old_topic] -= 1
                self.cluster_doc_dict[old_topic].remove(d)
                for word in docs[d]:
                    self.topic_word_count[old_topic][word] -= 1
                    self.topic_word_count_sum[old_topic] -= 1
                
                probs = np.zeros(self.K)
                for k in range(self.K):
                    doc_k = self.doc_count[k]
                    word_k = self.topic_word_count_sum[k]
                    
                    prob_k = (doc_k + self.alpha) / (D - 1 + self.K * self.alpha)
                    
                    word_prob = 1.0
                    for word in docs[d]:
                        word_count_k = self.topic_word_count[k][word]
                        word_prob *= (word_count_k + self.beta) / (word_k + V * self.beta)
                    
                    probs[k] = prob_k * word_prob
                
                probs = probs / (np.sum(probs) + 1e-10)
                
                if np.sum(probs) == 0 or not np.isfinite(np.sum(probs)):
                    probs = np.ones(self.K) / self.K
                else:
                    probs = probs / np.sum(probs)
                
                new_topic = np.random.choice(self.K, p=probs)
                
                doc_topic[d] = new_topic
                self.doc_count[new_topic] += 1
                self.cluster_doc_dict[new_topic].append(d)
                for word in docs[d]:
                    self.topic_word_count[new_topic][word] += 1
                    self.topic_word_count_sum[new_topic] += 1
        
        return doc_topic


def extract_function_names_from_code(code_str):
    try:
        tree = ast.parse(code_str)
        function_names = []
        
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef):
                function_names.append(node.name)
        
        return function_names
    except:
        return []


def split_camel_case(func_name):
    words = re.findall(r'[A-Z]?[a-z]+|[A-Z]+(?=[A-Z][a-z]|\b)', func_name)
    return [word.lower() for word in words]


def tokenize_code(code_str, stop_words=None):
    if stop_words is None:
        stop_words = set()
    
    function_names = extract_function_names_from_code(code_str)
    
    tokens = []
    for func_name in function_names:
        words = split_camel_case(func_name)
        tokens.extend(words)
    
    tokens = [t for t in tokens if t not in stop_words and len(t) > 1]
    
    return tokens


def compute_word_overlap_similarity(doc1, doc2):
    set1 = set(doc1)
    set2 = set(doc2)
    if len(set1) == 0 and len(set2) == 0:
        return 1.0
    intersection = len(set1 & set2)
    union = len(set1 | set2)
    return intersection / (union + 1e-10)


def extract_lsr_similarity_matrix(code_list):
    stop_words = {"monitor", "morning", "noon", "afternoon", "night", 
                  "routine", "evening", "control", "adjust", "manager"}
    
    docs = []
    vocab = set()
    
    for code in code_list:
        tokens = tokenize_code(code, stop_words)
        docs.append(tokens)
        vocab.update(tokens)
    
    V = len(vocab)
    word_to_id = {word: i for i, word in enumerate(vocab)}
    
    docs_as_ids = []
    for doc in docs:
        doc_ids = [word_to_id[word] for word in doc]
        docs_as_ids.append(doc_ids)
    
    dmm = DirichletMixtureModel(K=20, alpha=0.8, beta=0.01, n_iters=100)
    cluster_assignments = dmm.run(docs_as_ids, V)
    
    n = len(code_list)
    similarity_matrix = np.zeros((n, n))
    
    for i in range(n):
        for j in range(n):
            if cluster_assignments[i] == cluster_assignments[j]:
                similarity_matrix[i][j] = 1.0
            else:
                similarity_matrix[i][j] = compute_word_overlap_similarity(docs[i], docs[j])
    
    return similarity_matrix


class SemanticClusterer:
    def __init__(self, k=20, weight_path=None):
        self.k = k
        self.weight_bsr = 0.5
        self.weight_lsr = 0.5
        if weight_path and os.path.exists(weight_path):
            self.load_weights(weight_path)
    
    def compute_bsr_similarity(self, bsr_vectors):
        if len(bsr_vectors.shape) == 1:
            bsr_vectors = bsr_vectors.reshape(1, -1)
        return cosine_similarity(bsr_vectors)
    
    def fuse_similarity_matrices(self, S_bsr, S_lsr):
        S_fused = self.weight_bsr * S_bsr + self.weight_lsr * S_lsr
        return S_fused
    
    def similarity_to_distance(self, S):
        D = 1.0 - S
        D = np.clip(D, 0, None)
        return D
    
    def cluster(self, S_bsr, S_lsr):
        S_fused = self.fuse_similarity_matrices(S_bsr, S_lsr)
        
        D_fused = self.similarity_to_distance(S_fused)
        
        kmeans = KMeans(n_clusters=self.k, random_state=42, n_init=10)
        labels = kmeans.fit_predict(D_fused)
        
        return labels
    
    def load_weights(self, filepath):
        with open(filepath, 'rb') as f:
            state_dict = pickle.load(f)
        self.weight_bsr = float(state_dict['weight_bsr'])
        self.weight_lsr = float(state_dict['weight_lsr'])


def run_semantic_clustering(code_list, k=20, weight_path='weights.pkl'):
    S_bsr = compute_bsr_similarity_matrix(code_list)

    S_lsr = extract_lsr_similarity_matrix(code_list)
    
    clusterer = SemanticClusterer(k=k, weight_path=weight_path)

    labels = clusterer.cluster(S_bsr, S_lsr)

    return labels