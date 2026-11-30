"""Understands a plain-English message and decides what to do.

Reads: COMMENT_BODY, DEEPSEEK_API_KEY, /tmp/history.json (recent conversation)
Writes: /tmp/action, /tmp/folders, /tmp/files, /tmp/instruction, /tmp/reply
"""
import json
import os
import re
import time
import urllib.request

CODE_EXT = (".html", ".js", ".css", ".json", ".mjs")
MAX_TOTAL_BYTES = 350_000  # what DeepSeek can comfortably read in one go

msg = os.environ["COMMENT_BODY"].strip()
try:
    history = json.load(open("/tmp/history.json"))
except Exception:
    history = []

# Catalog every site: folder, page title, code files with sizes
catalog = []
for d in sorted(os.listdir(".")):
    if d.startswith(".") or not os.path.isdir(d):
        continue
    title = ""
    idx = os.path.join(d, "index.html")
    if os.path.exists(idx):
        m = re.search(r"<title>(.*?)</title>", open(idx, errors="ignore").read(), re.S | re.I)
        if m:
            title = " ".join(m.group(1).split())[:80]
    files = []
    for root, _, names in os.walk(d):
        for n in names:
            if n.endswith(CODE_EXT):
                p = os.path.join(root, n).replace("\\", "/")
                files.append({"path": p, "kb": round(os.path.getsize(p) / 1024)})
    catalog.append({"folder": d, "title": title, "files": files[:60]})

readme = open("README.md", errors="ignore").read()[:5000] if os.path.exists("README.md") else ""

SYSTEM = f"""You are the dispatcher for a phone-driven coding assistant.
The repo holds many small static websites/games, one per top-level folder. Each folder is deployed as its own Cloudflare Worker.
The user writes casual, plain-English messages from their phone. Work out what they want, like a helpful developer would.

Respond with JSON only:
{{"action": "change" | "deploy" | "undo" | "chat",
  "folders": ["exact folder names"],
  "files": ["exact file paths to edit"],
  "instruction": "for change: a clear, specific, self-contained instruction for a coding agent",
  "reply": "for chat: your short answer or question to the user"}}

Rules:
- "change": they want something built, fixed, or changed. Pick the folder from their description (name, title, what the site is about) and the conversation history. If they don't name a project, assume the one most recently worked on in the history.
- files: the files that most likely need editing (paths exactly as listed). Prefer hand-written files. Avoid huge minified bundles (assets/index-*.js) unless that is the only code. Keep the total under {MAX_TOTAL_BYTES // 1024} KB.
- instruction: rewrite their request so it is complete without the conversation (resolve "it", "that", "make it faster", etc). Keep their intent; don't add extra features.
- "deploy": they only want to publish/ship/redeploy. folders = which ones (empty list means everything changed since the last deploy).
- "undo": they want to revert/undo/roll back the last change.
- "chat": a question, or you truly cannot tell which project they mean. Ask one short question listing the 2-3 likeliest projects.

README:
{readme}

Sites:
{json.dumps(catalog)}
"""

messages = [{"role": "system", "content": SYSTEM}]
for h in history[-14:]:
    role = "assistant" if h.get("who") == "assistant" else "user"
    messages.append({"role": role, "content": h.get("body", "")[:1500]})
messages.append({"role": "user", "content": msg})


def ask():
    req = urllib.request.Request(
        "https://api.deepseek.com/chat/completions",
        data=json.dumps({
            "model": os.environ.get("ROUTER_MODEL", "deepseek-chat"),
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0,
        }).encode(),
        headers={
            "Authorization": "Bearer " + os.environ["DEEPSEEK_API_KEY"],
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(json.load(r)["choices"][0]["message"]["content"])


plan = None
for attempt in range(4):
    try:
        plan = ask()
        break
    except Exception as e:  # network hiccup, rate limit, bad JSON: retry
        print("router attempt failed:", e)
        time.sleep(5 * (attempt + 1))
if plan is None:
    raise SystemExit("DeepSeek could not be reached")

print("plan:", json.dumps(plan, indent=1))

valid_folders = {c["folder"] for c in catalog}
action = plan.get("action", "chat")
folders = [f for f in plan.get("folders", []) if f in valid_folders]
files = [f for f in plan.get("files", []) if os.path.isfile(f) and f.split("/")[0] in folders]

if action == "change":
    if not folders:
        action = "chat"
        plan["reply"] = plan.get("reply") or "Which project should I work on?"
    elif not files:
        # Fall back to the folder's hand-written files, smallest first
        for f in folders:
            cands = sorted(
                (x for c in catalog if c["folder"] == f for x in c["files"]),
                key=lambda x: x["kb"],
            )
            files += [x["path"] for x in cands]
    # Stay within budget
    kept, total = [], 0
    for f in files:
        size = os.path.getsize(f)
        if total + size <= MAX_TOTAL_BYTES or not kept:
            kept.append(f)
            total += size
    files = kept

open("/tmp/action", "w").write(action)
open("/tmp/folders", "w").write(" ".join(folders))
open("/tmp/files", "w").write("\n".join(files))
open("/tmp/instruction", "w").write(plan.get("instruction") or msg)
open("/tmp/reply", "w").write(plan.get("reply") or "")
