"""
Bridge for Node.js compression benchmark.
Receives JSON over stdin, prints JSON to stdout.
"""
import sys
import json
import compression_passes

def main():
    try:
        data = json.loads(sys.stdin.read())
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(0)

    results = []
    for item in data.get("samples", []):
        lang = item.get("lang", "javascript")
        code = item.get("code", "")
        compressor = compression_passes.CodeCompressor(lang)
        compressed = compressor.apply_all(code)
        orig_len = len(code)
        final_len = len(compressed["pass3"])
        results.append({
            "name": item.get("name", ""),
            "lang": lang,
            "orig_chars": orig_len,
            "pass1_chars": len(compressed["pass1"]),
            "pass2_chars": len(compressed["pass2"]),
            "pass3_chars": final_len,
            "ratio": 1 - final_len / orig_len if orig_len > 0 else 0,
            "pass3": compressed["pass3"][:500],  # first 500 chars for inspection
        })

    print(json.dumps({"results": results}))

if __name__ == "__main__":
    main()
