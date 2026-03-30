# HausRAGen ML Service

> HausRAGen 算法引擎，独立 Python 微服务，供 HausRAGen Node.js 后端通过 HTTP 调用。

## 环境

- **Conda 环境**: `used_pytorch`（已包含 torch 2.6.0 + CUDA）
- **Python 版本**: Python in `used_pytorch` env
- **端口**: `5001`（可通过 `ML_SERVICE_PORT` 环境变量修改）

## 安装依赖（已装好，跳过）

```bash
conda activate used_pytorch
pip install transformers scikit-learn flask flask-cors regex
```

## 启动服务

```bash
conda activate used_pytorch
python HausRAGen/app.py
```

或直接双击运行：

```
HausRAGen/run.bat
```

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 健康检查 |
| POST | `/semantic-cluster` | 语义聚类（BSR+LSR融合） |
| POST | `/code-search` | CodeT5 代码检索 |
| POST | `/classify` | BERT 场景分类（需先训练） |
| POST | `/compress` | TAP 规则 Token 压缩 |

## 调用示例

```bash
# 健康检查
curl http://localhost:5001/health

# Token 压缩
curl -X POST http://localhost:5001/compress ^
  -H "Content-Type: application/json" ^
  -d "{\"rules\": [\"def turn_on_lights(entity_id): hass.services.call(...)\"]}"

# 语义聚类
curl -X POST http://localhost:5001/semantic-cluster ^
  -H "Content-Type: application/json" ^
  -d "{\"codes\": [\"def turn_on_light(): pass\", \"def set_temperature(): pass\"], \"k\": 2}"
```

## 从 HausRAGen 调用

`server.js` 里的 `/api/generate-tap` 路由会自动调用本服务：

1. 发送 user input → `/classify` 获取场景标签
2. 发送 user input → `/code-search` 检索相关规则
3. 发送规则 → `/compress` 压缩 Token
4. 把压缩后的 RAG context 拼进 LLM prompt → 生成最终 TAP

使用方式：在前端请求时传 `useRAG: true`（默认开启）。

## 目录结构

```
HausRAGen/
├── app.py                      # Flask HTTP API（入口）
├── run.bat                     # 一键启动脚本
├── semanticClustering.py       # BERT + GNN 语义聚类
├── query-cluster.py            # BERT 场景分类
├── compression.py              # Token 压缩
├── codeRetrieval.py            # CodeT5 代码检索
├── dataSet/
│   ├── enhanced TAP/           # 101条增强 TAP 规则（RAG 底料）
│   └── IFTTT applet/            # IFTTT 规则数据
├── User-Interface/             # 可视化文档
└── figures/                    # 图片资源
```
