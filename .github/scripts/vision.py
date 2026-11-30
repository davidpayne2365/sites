"""Have DeepSeek Flash look at smoke-test screenshots.

Usage: python3 vision.py <outdir> <site> <user request>
Reads <outdir>/report.json + PNGs. Writes:
  <outdir>/review.md        plain-English findings for the user
  <outdir>/fix.txt          a concrete instruction for the coding agent (empty if nothing to fix)
"""
import base64
import json
import os
import sys
import time
import urllib.request

outdir, site, request = sys.argv[1], sys.argv[2], sys.argv[3]
report = json.load(open(os.path.join(outdir, "report.json")))

code = ""
idx = os.path.join(site, "index.html")
if os.path.exists(idx):
    code = open(idx, errors="ignore").read()[:30000]

content = [{
    "type": "text",
    "text": (
        "You are reviewing a small website/game as it looks on an Android phone. Think briefly, then answer. "
        f"The user asked: {request!r}\n\n"
        f"Test steps performed, in order: {report.get('steps')}\n"
        f"JavaScript errors seen: {report.get('errors') or 'none'}\n\n"
        "The screenshots below are in order, each with a label. Look at them carefully. "
        "Find anything broken, glitchy, ugly, cut off, overlapping, unreadable, or not working as the page clearly intends "
        "(for a game or 3D object: does it still look right after the swipes?). Also answer what the user asked.\n\n"
        "Reply with JSON only: {\"looks_ok\": true|false, \"findings\": [\"short plain-English bullet\", ...], "
        "\"fix_instruction\": \"if anything needs fixing: a precise, self-contained instruction for a coding agent that will edit "
        f"{site}/index.html (name the functions/elements involved; explain the root cause if you can tell). Empty string if nothing to fix.\"}}\n\n"
        "Page source (may be truncated), for reference:\n" + code
    ),
}]
for s in report.get("shots", []):
    b64 = base64.b64encode(open(s["file"], "rb").read()).decode()
    content.append({"type": "text", "text": "Screenshot: " + s["label"]})
    content.append({"type": "image_url", "image_url": {"url": "data:image/png;base64," + b64}})


def call(model, json_mode):
    body = {
        "model": model,
        "messages": [{"role": "user", "content": content}],
        "max_tokens": 16000,  # it thinks before answering; leave room for both
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        "https://api.deepseek.com/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + os.environ["DEEPSEEK_API_KEY"], "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=180) as r:
        raw = r.read().decode(errors="ignore")
    print(f"vision raw reply ({model}, json_mode={json_mode}):", raw[:800])
    msg = json.loads(raw)["choices"][0]["message"]
    text = msg.get("content") or ""
    if not text and msg.get("reasoning_content"):
        print("vision: model ran out of room before answering (finish_reason=%s)" % json.loads(raw)["choices"][0].get("finish_reason"))
    start, end = text.find("{"), text.rfind("}")
    if start < 0:
        raise ValueError("no JSON in reply: " + text[:200])
    return json.loads(text[start:end + 1])


result, err = None, None
# Try JSON mode first, then plain mode (some vision setups return empty content in JSON mode)
for attempt, json_mode in enumerate([True, False, False]):
    try:
        result = call(os.environ.get("VISION_MODEL", "deepseek-flash"), json_mode)
        break
    except urllib.error.HTTPError as e:
        err = f"HTTP {e.code}: {e.read().decode(errors='ignore')[:300]}"
    except Exception as e:
        err = str(e)
    print("vision attempt failed:", err)
    time.sleep(4 * (attempt + 1))

if result is None:
    findings = ["I couldn't get DeepSeek to look at the screenshots (" + (err or "unknown error")[:200] + ")."]
    if report.get("errors"):
        findings += ["But the page reported these errors: " + "; ".join(report["errors"][:5])]
    result = {"looks_ok": None, "findings": findings, "fix_instruction": ""}

print("vision result:", json.dumps(result, indent=1))
if result.get("looks_ok") is True:
    lines = ["✅ Looks good."]
elif result.get("looks_ok") is False:
    lines = ["🔍 What I found:"]
else:
    lines = ["🔍 Test results (the picture review didn't run, so check the screenshots yourself):"]
lines += ["- " + f for f in result.get("findings", [])]
if report.get("errors"):
    lines += ["", "**JavaScript errors:**"] + ["- `" + e[:200] + "`" for e in report["errors"][:8]]
open(os.path.join(outdir, "review.md"), "w").write("\n".join(lines))
open(os.path.join(outdir, "fix.txt"), "w").write(result.get("fix_instruction") or "")
