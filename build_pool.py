#!/usr/bin/env python3
"""build_pool.py —— 由 methodPool.json 重新生成运行时镜像 methodPool.js（方案A）。

零依赖站点在 file:// 下禁止 fetch 本地 JSON，故页面用 <script> 加载 methodPool.js（挂全局 METHOD_POOL）。
methodPool.json 是【唯一可手改】的数据源；任何改动（含 updateMethodPool 产出）后，跑本脚本同步 .js，避免两份漂移。

用法：  python3 build_pool.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "methodPool.json")
DST = os.path.join(HERE, "methodPool.js")

HEADER = (
    "// methodPool.js —— 由 methodPool.json 单源生成（方案A：零依赖，<script> 加载挂全局，双击 index.html 即可读取）。\n"
    "// ⚠️ 勿手改本文件；改 methodPool.json 后跑 `python3 build_pool.py` 重新生成，避免两份数据漂移。\n"
)


def build():
    with open(SRC, encoding="utf-8") as f:
        data = json.load(f)
    js = HEADER + "const METHOD_POOL = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n"
    with open(DST, "w", encoding="utf-8") as f:
        f.write(js)
    return data, js


if __name__ == "__main__":
    data, js = build()
    print(f"✓ methodPool.js regenerated from methodPool.json "
          f"({len(data.get('methods', []))} methods, {len(js)} bytes)")
