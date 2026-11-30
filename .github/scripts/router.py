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
{{"action": "change" | "test" | "deploy" | "undo" | "chat",
  "fix": true | false,
  "new_site": "lowercase-hyphenated-name, only when they want a brand-new site/game/page",
  "folders": ["exact folder names"],
  "files": ["exact file paths to edit"],
  "instruction": "for change: a clear, specific, self-contained instruction for a coding agent",
  "reply": "for chat: your short answer or question to the user"}}

Rules:
- "change": they want something built, fixed, or changed. Pick the folder from their description (name, title, what the site is about) and the conversation history. If they don't name a project, assume the one most recently worked on in the history.
- New site: if they ask to make/code/build something new that isn't one of the existing sites ("code a dinosaur", "make me a pong game"), use action "change", set "new_site" to a short lowercase-hyphenated name (e.g. "dinosaur", "pong-game") that is NOT an existing folder, folders = [that name], files = [that name + "/index.html"]. The instruction must describe a complete, self-contained single-file index.html (inline CSS/JS, no build step, works well on a phone with touch). Make it fun and polished, but keep it to what they asked for.
- files: the files that most likely need editing (paths exactly as listed). Prefer hand-written files. Avoid huge minified bundles (assets/index-*.js) unless that is the only code. Keep the total under {MAX_TOTAL_BYTES // 1024} KB.
- instruction: rewrite their request so it is complete without the conversation (resolve "it", "that", "make it faster", etc). Keep their intent; don't add extra features.
- "test": they want the site checked, tested, smoke tested, looked at, reviewed, or judged visually ("smoke test the cube", "does the snake game work?", "look at it and tell me what's wrong", "look at it and make it better"). A real phone browser opens it, taps and swipes, takes screenshots, and a vision model reviews them. Set "fix": true if they also want problems fixed or the look improved ("test it and fix it", "look at it and make it better", "fix what you see"); otherwise false. Also give "files" as for change.
- "deploy": they only want to publish/ship/redeploy, OR they just want to see a screenshot ("show me the snake game", "what does it look like now"). Every deploy replies with a phone screenshot. folders = which ones (empty list means everything changed since the last deploy).
- "undo": they want to revert/undo/roll back the last change.
- "chat": a question, or you truly cannot tell which project they mean. Ask one short question listing the 2-3 likeliest projects.
- The user often sends several requests quickly; each one is handled by its own agent at the same time. Act ONLY on the newest message. Use earlier messages just to understand what it refers to. Never redo an earlier request in your instruction.

README:
{readme}

Sites:
{json.dumps(catalog)}
"""

# Earlier conversation goes in as a labelled transcript (context only). If it were passed as
# chat turns, the model would answer older, still-unanswered requests that other agents own.
transcript = "\n\n".join(
    ("ASSISTANT: " if h.get("who") == "assistant" else "USER: ") + h.get("body", "")[:1200]
    for h in history[-14:]
) or "(none)"
messages = [
    {"role": "system", "content": SYSTEM},
    {"role": "user", "content": (
        "EARLIER CONVERSATION (context only; every earlier request is already being handled by another agent, do NOT act on any of them):\n"
        "<<<\n" + transcript + "\n>>>\n\n"
        "NEW MESSAGE. This is the ONLY request you handle:\n"
        "<<<\n" + msg + "\n>>>\n\n"
        'Reply with the JSON. Begin with a field "new_message_says" that restates the NEW MESSAGE in a few words, '
        "then make action/folders/files/instruction about that and nothing else."
    )},
]


def parse_json(text):
    """Accept the JSON even if it's wrapped in code fences or has stray text/trailing commas."""
    text = (text or "").strip()
    try:
        return json.loads(text)
    except Exception:
        pass
    m = re.search(r"\{.*\}", text, re.S)
    if m:
        blob = re.sub(r",\s*([}\]])", r"\1", m.group(0))
        return json.loads(blob)
    raise ValueError("no JSON object in reply: " + text[:300])


def ask(attempt, last_bad):
    msgs = list(messages)
    if last_bad:
        msgs.append({"role": "assistant", "content": last_bad[:2000]})
        msgs.append({"role": "user", "content": "That was not valid JSON. Reply again with ONLY the JSON object, nothing else."})
    req = urllib.request.Request(
        "https://api.deepseek.com/chat/completions",
        data=json.dumps({
            "model": os.environ.get("ROUTER_MODEL", "deepseek-chat"),
            "messages": msgs,
            "response_format": {"type": "json_object"},
            "temperature": [0, 0.3, 0.6, 0.9, 0.5][attempt],  # vary retries so they don't repeat the same mistake
            "max_tokens": 2000,
        }).encode(),
        headers={
            "Authorization": "Bearer " + os.environ["DEEPSEEK_API_KEY"],
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        content = json.load(r)["choices"][0]["message"]["content"]
    try:
        return parse_json(content), None
    except Exception as e:
        print("bad JSON from router:", e)
        return None, content


plan, last_bad = None, None
for attempt in range(5):
    try:
        plan, last_bad = ask(attempt, last_bad)
        if plan is not None:
            break
    except Exception as e:  # network hiccup or rate limit
        print("router attempt failed:", e)
    time.sleep(3 * (attempt + 1))
if plan is None:
    raise SystemExit("DeepSeek could not be reached")

print("plan:", json.dumps(plan, indent=1))

valid_folders = {c["folder"] for c in catalog}
action = plan.get("action", "chat")

# Brand-new site: make the folder with a starter page for the coding agent to fill in
new_site = re.sub(r"[^a-z0-9-]+", "-", (plan.get("new_site") or "").lower()).strip("-")[:40]
if action == "change" and new_site:
    base, n = new_site, 2
    while new_site in valid_folders:  # never overwrite an existing site
        new_site = f"{base}-{n}"
        n += 1
    os.makedirs(new_site)
    open(f"{new_site}/index.html", "w").write(
        f"<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
        f"<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        f"<title>{new_site}</title>\n</head>\n<body>\n</body>\n</html>\n"
    )
    valid_folders.add(new_site)
    plan["folders"] = [new_site]
    plan["files"] = [f"{new_site}/index.html"]
    plan["instruction"] = (plan.get("instruction") or msg) + \
        f"\n\nThis is a new site: write the whole thing into {new_site}/index.html (replace the empty starter page)."
    print("new site folder:", new_site)

folders = [f for f in plan.get("folders", []) if f in valid_folders]
files = [f for f in plan.get("files", []) if os.path.isfile(f) and f.split("/")[0] in folders]

if action in ("change", "test"):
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
open("/tmp/fixwanted", "w").write("true" if plan.get("fix") else "false")
