import re
from typing import List, Dict, Any


def compress_tap_rule(rule: str) -> str:
    compressed = rule
    
    compressed = re.sub(r'\s+', ' ', compressed)
    compressed = re.sub(r';\s*', ';', compressed)
    compressed = re.sub(r',\s*', ',', compressed)
    compressed = re.sub(r'\{\s*', '{', compressed)
    compressed = re.sub(r'\s*\}', '}', compressed)
    compressed = re.sub(r'\[\s*', '[', compressed)
    compressed = re.sub(r'\s*\]', ']', compressed)
    compressed = re.sub(r'\(\s*', '(', compressed)
    compressed = re.sub(r'\s*\)', ')', compressed)
    
    compressed = re.sub(r'function\s+(\w+)', r'fn \1', compressed)
    compressed = re.sub(r'return\s+', r'ret ', compressed)
    compressed = re.sub(r'const\s+', r'', compressed)
    compressed = re.sub(r'let\s+', r'', compressed)
    compressed = re.sub(r'var\s+', r'', compressed)
    
    compressed = re.sub(r'if\s*\((.*?)\)\s*\{(.*?)\}', r'(\1)?(\2):', compressed)
    compressed = re.sub(r'for\s*\((.*?)\)\s*\{(.*?)\}', r'loop(\1){(\2)}', compressed)
    compressed = re.sub(r'while\s*\((.*?)\)\s*\{(.*?)\}', r'wh(\1){(\2)}', compressed)
    
    return compressed.strip()


def batch_compress_rules(rules: List[str]) -> List[str]:
    return [compress_tap_rule(rule) for rule in rules]


def augment_with_compressed_rules(base_context: str, retrieved_rules: List[str]) -> str:
    compressed_rules = batch_compress_rules(retrieved_rules)
    
    augmented_context = base_context + "\n\n"
    
    for idx, rule in enumerate(compressed_rules):
        augmented_context += f"R{idx}: {rule}\n"
    
    return augmented_context


def semantic_preserving_transform(code: str) -> str:
    transformed = code
    
    core_patterns = {
        r'(\w+)\.(\w+)\((.*?)\)': r'\1.\2(\3)',
        r'new\s+(\w+)\((.*?)\)': r'\1(\2)',
        r'(\w+)\s*=\s*(\w+)\s*\?\s*(\w+)\s*:\s*(\w+)': r'\1=\2?\3:\4'
    }
    
    for pattern, replacement in core_patterns.items():
        transformed = re.sub(pattern, replacement, transformed)
    
    return transformed


def eliminate_syntactic_sugar(code: str) -> str:
    cleaned = code
    
    cleaned = re.sub(r'\.\.\.(\w+)', r'*\1', cleaned)
    cleaned = re.sub(r'=>', r'->', cleaned)
    cleaned = re.sub(r'async\s+', r'', cleaned)
    cleaned = re.sub(r'await\s+', r'', cleaned)
    cleaned = re.sub(r'export\s+', r'', cleaned)
    cleaned = re.sub(r'import\s+.*?from.*?;', r'', cleaned)
    
    return cleaned


def to_declarative_form(procedural_code: str) -> str:
    declarative = procedural_code
    
    declarative = re.sub(
        r'for\s*\(\s*(\w+)\s*=\s*(\d+)\s*;\s*\1\s*<\s*(\w+)\.length\s*;\s*\1\+\+\s*\)\s*\{(.*?)\}',
        r'map(\3,λ\1.\4)',
        declarative,
        flags=re.DOTALL
    )
    
    declarative = re.sub(
        r'(\w+)\.forEach\(\s*\((\w+)\)\s*=>\s*\{(.*?)\}\s*\)',
        r'map(\1,λ\2.\3)',
        declarative,
        flags=re.DOTALL
    )
    
    declarative = re.sub(
        r'(\w+)\.filter\(\s*\((\w+)\)\s*=>\s*(.*?)\)',
        r'flt(\1,λ\2.\3)',
        declarative
    )
    
    declarative = re.sub(
        r'(\w+)\.reduce\(\s*\((\w+),(\w+)\)\s*=>\s*(.*?)\)',
        r'red(\1,λ\2,\3.\4)',
        declarative
    )
    
    return declarative


class CompressedAugmenter:
    def __init__(self):
        self.compression_ratio_target = 0.4
        
    def compress(self, tap_rules: List[str]) -> List[str]:
        compressed = []
        
        for rule in tap_rules:
            stage1 = semantic_preserving_transform(rule)
            stage2 = eliminate_syntactic_sugar(stage1)
            stage3 = to_declarative_form(stage2)
            final = compress_tap_rule(stage3)
            
            compressed.append(final)
        
        return compressed
    
    def augment(self, base_prompt: str, retrieved_rules: List[str]) -> str:
        compressed_rules = self.compress(retrieved_rules)
        return augment_with_compressed_rules(base_prompt, compressed_rules)
    
    def calculate_compression_ratio(self, original: str, compressed: str) -> float:
        return len(compressed) / len(original) if len(original) > 0 else 1.0
    
    def process_rules(self, rules: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        processed = []
        
        for rule in rules:
            original_content = rule.get('content', '')
            compressed_content = self.compress([original_content])[0]
            
            processed.append({
                'id': rule.get('id'),
                'original': original_content,
                'compressed': compressed_content,
                'ratio': self.calculate_compression_ratio(original_content, compressed_content),
                'metadata': rule.get('metadata', {})
            })
        
        return processed