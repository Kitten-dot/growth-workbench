#!/usr/bin/env python3
# proxy.py —— 问题诊断台的本机 LLM 代理（仅 python 标准库，零第三方依赖）。
# 职责：接前端 POST → 从环境变量读 DeepSeek key → 注入 system prompt → 转发 DeepSeek → 加 CORS → 回结构化 JSON。
# 安全：key 只从环境变量 / 同目录 .env 读，绝不硬编码、不打印、不入 git。前端不发 key。
#
# 用法：
#   1) cp .env.example .env  并把真实 key 填进 .env（.env 已被 .gitignore，不会提交）
#      或：export DEEPSEEK_API_KEY=sk-xxx
#   2) python3 proxy.py                         # 监听 http://127.0.0.1:8787
#   3) 另开一个终端：python3 -m http.server 5500  # 打开站点，避免 file:// 跨源限制
#      浏览器访问 http://127.0.0.1:5500 → 问题诊断台

import json
import os
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def load_local_env():
    """若同目录有 .env，把其中 KEY=VALUE 读进 os.environ（仅在该 key 尚未设置时）。.env 已 gitignore。"""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
    if not os.path.exists(path):
        return
    try:
        with open(path, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                k, v = line.split('=', 1)
                os.environ.setdefault(k.strip(), v.strip())
    except Exception:
        pass


load_local_env()
API_KEY = os.environ.get('DEEPSEEK_API_KEY', '')
MODEL = os.environ.get('DEEPSEEK_MODEL', 'deepseek-v4-pro')
BASE_URL = os.environ.get('DEEPSEEK_BASE_URL', 'https://api.deepseek.com').rstrip('/')
PORT = int(os.environ.get('DIAG_PROXY_PORT', '8787'))
TIMEOUT = 140

# 逃生开关：仅当本机网络有 TLS 拦截（企业代理 / 抓包工具，导致 python 报 self-signed certificate）时，
# 设 DIAG_INSECURE_TLS=1 跳过证书校验。⚠️ 有中间人风险，只在你信任的本地网络用；公网 / serverless 绝不要开。
_TLS_CTX = None
if os.environ.get('DIAG_INSECURE_TLS') == '1':
    import ssl
    _TLS_CTX = ssl.create_default_context()
    _TLS_CTX.check_hostname = False
    _TLS_CTX.verify_mode = ssl.CERT_NONE

DEFAULT_SYSTEM = '\n'.join([
    '你是杜佳明的「业务问题诊断助手」，背景是应用心理学硕士 + 用户研究，擅长把模糊的业务问题拆成可执行的运营诊断。',
    '用户会给你业务问题(problem)、产品(product)、背景(context)、阶段(stage)，以及一批候选方法(candidateMethods)和案例摘要(caseBriefs)——它们来自用户自己的方法池与案例库。',
    '用户可能是【诊断已出现的问题】(如退单率涨)，也可能是【为某目标或冷启动找打法】(如想低成本拉新)；两种都按五步给——找打法场景下 ② 偏「机会 / 可行性拆解」、③ 偏「关键抓手判断」。',
    '请严格按五步框架：① 问题定义(或目标定义) → ② 定量拆解(缩小范围) → ③ 归因结论(或关键抓手) → ④ 分层策略 → ⑤ 执行+验证。',
    '【输出格式·硬要求】只输出一个 JSON 对象，不要 markdown 代码围栏、不要任何解释性前后缀。结构：',
    '{ "definition": "精确化问题，含统计口径/基线/范围",',
    '  "quantBreakdown": { "dimensions": [{"name":"拆解维度","how":"怎么切、看什么"}], "hypothesis": ["由拆解得到的待验证假设"] },',
    '  "attribution": "最可能的归因结论（标注这是基于假设、需真实数据验证）",',
    '  "strategies": [{"title":"策略名","layer":"面向人群/环节","action":"具体动作","methodId":"引用的候选方法id(无则空串)","caseIds":["引用的案例id"],"origin":"迁移自方法池 | 原创补充","expectedMetric":"预期改善的指标"}],',
    '  "execution": { "steps": ["落地执行步骤"], "validation": [{"metric":"验证指标","target":"目标值(示意)","window":"观察窗口"}] },',
    '  "disclaimer": "一句话声明：以上为推演/示意，需真实业务数据验证。" }',
    '【内容要求】② 必须给出可执行的「缩小范围」维度(按渠道/品类/地区/时段/新老客等逐层切)，不要泛泛而谈。',
    '④ 分层策略要优先从 candidateMethods 迁移/挑选/组合：methodId 用候选方法的 id、caseIds 用 caseBriefs 的 id，并在 action 里说明迁移逻辑；候选确实不足时才补原创，把 origin 标为「原创补充」。',
    '所有数字、阈值、归因都是推演示意，不要伪装成真实数据。全程用中文。',
])


def strip_fences(s):
    """剥掉 LLM 可能多包的 ```json ... ``` 围栏。"""
    t = (s or '').strip()
    if t.startswith('```'):
        nl = t.find('\n')
        if nl != -1:
            t = t[nl + 1:]
        if t.endswith('```'):
            t = t[:-3]
    return t.strip()


def call_deepseek(payload):
    system = payload.get('systemPrompt') or DEFAULT_SYSTEM
    user = json.dumps({
        'input': payload.get('input', {}),
        'candidateMethods': payload.get('candidateMethods', []),
        'caseBriefs': payload.get('caseBriefs', []),
        'dimsHint': payload.get('dimsHint', []),
        'stepFramework': payload.get('stepFramework', []),
    }, ensure_ascii=False)
    body = json.dumps({
        'model': MODEL,
        'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': user}],
        'response_format': {'type': 'json_object'},
        'temperature': 0.4,
        'stream': False,
    }).encode('utf-8')
    req = urllib.request.Request(
        BASE_URL + '/chat/completions', data=body, method='POST',
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + API_KEY},
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT, context=_TLS_CTX) as resp:
        raw = json.loads(resp.read().decode('utf-8'))
    content = (((raw.get('choices') or [{}])[0]).get('message') or {}).get('content', '')
    result = json.loads(strip_fences(content))  # 非合法 JSON 抛 → 上层捕获
    return {'ok': True, 'model': raw.get('model', MODEL), 'result': result, 'usage': raw.get('usage')}


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def _send(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self._cors()
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if not API_KEY:
            self._send(500, {'ok': False, 'error': '代理未配置 DEEPSEEK_API_KEY'})
            return
        try:
            length = int(self.headers.get('Content-Length', 0))
            payload = json.loads(self.rfile.read(length).decode('utf-8')) if length else {}
        except Exception:
            self._send(400, {'ok': False, 'error': '请求体不是合法 JSON'})
            return
        try:
            self._send(200, call_deepseek(payload))
        except urllib.error.HTTPError as e:
            self._send(502, {'ok': False, 'error': 'DeepSeek 返回错误 ' + str(e.code)})
        except json.JSONDecodeError:
            self._send(200, {'ok': False, 'error': 'LLM 返回非合法 JSON'})
        except Exception:
            self._send(502, {'ok': False, 'error': '调用 LLM 失败（网络 / 超时）'})

    def log_message(self, *args):
        pass  # 静默：绝不打印请求行 / body / header，防泄漏


def main():
    print('问题诊断台代理 · http://127.0.0.1:%d/diagnose' % PORT)
    print('DEEPSEEK_API_KEY: %s · model: %s · base: %s'
          % ('已配置' if API_KEY else '未配置（do_POST 将返回 500）', MODEL, BASE_URL))
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()


if __name__ == '__main__':
    main()
