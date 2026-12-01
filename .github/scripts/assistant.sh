#!/usr/bin/env bash
# Phone assistant.
#   MODE=work   : understand the comment, edit with DeepSeek, push. Many of these run in parallel.
#   MODE=deploy : deploy the latest main to Cloudflare. These run one at a time.
set -uo pipefail

R="$REPO"
N="$ISSUE"
RUN_URL="$SERVER_URL/$R/actions/runs/$RUN_ID"
MODEL="${AI_MODEL:-deepseek/deepseek-chat}"
OUT="${GITHUB_OUTPUT:-/dev/null}"

git config user.name "deepseek-bot"
git config user.email "deepseek-bot@users.noreply.github.com"

reply() { gh issue comment "$N" -R "$R" --body "$1" >/dev/null; }
finish_fail() { reply "$(printf '❌ %s\n\n[Run log](%s)' "$1" "$RUN_URL")"; echo "deploy=false" >> "$OUT"; exit 0; }
changed_folders() { # top-level site folders touched between two commits
  git diff --name-only "$1" "$2" | grep / | cut -d/ -f1 | sort -u | while read -r d; do
    [ -f "$d/index.html" ] && echo "$d"
  done
}

# ---------- Phone browser: screenshots + smoke tests (the user loves screenshots) ----------
site_url() { echo "https://$1.${WORKERS_SUBDOMAIN:-davidpayne2365}.workers.dev"; }
PW_READY=""
pw_setup() {
  [ -n "$PW_READY" ] && return 0
  { npm install --silent --no-audit --no-fund --prefix /tmp/pw playwright@1 \
    && /tmp/pw/node_modules/.bin/playwright install --with-deps chromium; } > /tmp/pw.log 2>&1 \
    || { tail -n 30 /tmp/pw.log >&2; return 1; }
  PW_READY=1
}
upload_png() { # $1 local png, $2 file name -> prints its public URL (stored on the "screenshots" branch)
  local i
  gh api "repos/$R/branches/screenshots" >/dev/null 2>&1 || \
    gh api "repos/$R/git/refs" -f ref=refs/heads/screenshots -f sha="$(git rev-parse HEAD)" >/dev/null 2>&1
  base64 -w0 "$1" > /tmp/up.b64
  for i in 1 2 3 4; do  # parallel runs may upload at the same moment; retry on conflict
    gh api -X PUT "repos/$R/contents/shots/$2" -f message="Screenshot $2" -f branch=screenshots \
      -F "content=@/tmp/up.b64" --jq .content.download_url 2>/dev/null && return 0
    sleep $((i * 2))
  done
  return 1
}
smoke() { # $1 site, $2 look|test -> results in /tmp/smoke-$1
  pw_setup || return 1
  rm -rf "/tmp/smoke-$1"
  NODE_PATH=/tmp/pw/node_modules node .github/scripts/smoke.cjs "$(site_url "$1")/?v=$RUN_ID" "/tmp/smoke-$1" "$2" >&2
  [ -f "/tmp/smoke-$1/report.json" ]
}
shots_md() { # $1 site -> <img> tags for that site's screenshots
  local f label u
  jq -r '.shots[] | .file + "\t" + .label' "/tmp/smoke-$1/report.json" | while IFS=$'\t' read -r f label; do
    local w=220
    [ "$label" = "Desktop" ] && w=460
    u=$(upload_png "$f" "$1-$RUN_ID-$(basename "$f")") && printf '<img src="%s" width="%s" alt="%s" title="%s"> ' "$u" "$w" "$label" "$label"
  done
  printf '
<sub>📱 Android phone · 🖥️ desktop (last picture)</sub>'
}
screenshot() { # $1 site -> picture of the live site, for deploy replies
  sleep 3  # give Cloudflare a moment to serve the new version
  smoke "$1" look || { echo "_(couldn't take a screenshot)_"; return 0; }
  shots_md "$1"
}

# =====================================================================
if [ "$MODE" = "work" ]; then
# =====================================================================

  # Conversation so far (context for "it", "that game", etc.)
  gh api --paginate "repos/$R/issues/$N/comments?per_page=100" \
    --jq '.[] | {id: .id, who: (if .user.type == "Bot" then "assistant" else "user" end), body: .body[0:1500]}' \
    | jq -s --argjson me "$COMMENT_ID" '[.[] | select(.id < $me)] | .[-14:]' > /tmp/history.json 2>/dev/null \
    || echo '[]' > /tmp/history.json

  python3 .github/scripts/router.py || finish_fail "I couldn't reach DeepSeek to understand that. Check that the DEEPSEEK_API_KEY secret is right and the account has credit, then try again."
  ACTION=$(cat /tmp/action)
  FOLDERS=$(cat /tmp/folders)
  INSTRUCTION=$(cat /tmp/instruction)
  echo "action=$ACTION folders=$FOLDERS"

  # Push, coping with other agents that pushed while we worked.
  # Returns 0 on success, 2 on a real edit conflict (caller redoes the work on fresh code).
  push_main() {
    local i
    for i in 1 2 3 4 5; do
      git push -q origin HEAD:main && return 0
      git fetch -q origin main
      if ! git rebase -q origin/main; then
        git rebase --abort
        return 2
      fi
    done
    return 1
  }

  if [ "$ACTION" = "test" ]; then
    SITE=${FOLDERS%% *}
    [ -n "$SITE" ] || finish_fail "Which site should I test?"
    smoke "$SITE" test || finish_fail "The phone test browser failed to start."
    python3 .github/scripts/vision.py "/tmp/smoke-$SITE" "$SITE" "$COMMENT_BODY" || true
    REVIEW=$(cat "/tmp/smoke-$SITE/review.md" 2>/dev/null || echo "(no review)")
    FIX=$(cat "/tmp/smoke-$SITE/fix.txt" 2>/dev/null || true)
    IMGS=$(shots_md "$SITE")
    if [ "$(cat /tmp/fixwanted)" = "true" ] && [ -n "$FIX" ]; then
      reply "$(printf '🧪 **Phone test of %s**\n\n%s\n\n%s\n\n🛠️ Fixing it now…' "$SITE" "$IMGS" "$REVIEW")"
      ACTION=change
      INSTRUCTION="$FIX"
    else
      HINT='Say "fix it" and I will fix what I found.'
      [ -z "$FIX" ] && HINT='Nothing obvious to fix.'
      grep -q "didn't run" "/tmp/smoke-$SITE/review.md" 2>/dev/null && HINT='Say "test it again" to retry the review.'
      reply "$(printf '🧪 **Phone test of %s**\n\n%s\n\n%s\n\n%s\n[Run log](%s)' "$SITE" "$IMGS" "$REVIEW" "$HINT" "$RUN_URL")"
      echo "deploy=false" >> "$OUT"
      exit 0
    fi
  fi

  case "$ACTION" in
    chat)
      reply "💬 $(cat /tmp/reply)"
      echo "deploy=false" >> "$OUT"
      ;;

    deploy)
      echo "deploy=true" >> "$OUT"
      echo "folders=$FOLDERS" >> "$OUT"
      echo "explicit=true" >> "$OUT"
      ;;

    undo)
      # Undo the most recent AI change (skip merges/reverts made by other runs)
      TARGET=$(git log -1 --format=%H --grep='^AI:' --grep='^feat' --grep='^fix' --grep='^chore' -E)
      TARGET=${TARGET:-$(git rev-parse HEAD)}
      LAST=$(git log -1 --pretty=%s "$TARGET")
      SITES=$(changed_folders "$TARGET~1" "$TARGET" | tr '\n' ' ')
      git revert --no-edit "$TARGET" || finish_fail "I couldn't undo \`$LAST\` automatically (later changes touched the same lines)."
      push_main || finish_fail "I undid it but couldn't push."
      reply "$(printf '↩️ Undid: `%s`. Deploying…' "$LAST")"
      echo "deploy=true" >> "$OUT"
      echo "folders=$SITES" >> "$OUT"
      ;;

    change)
      mapfile -t FILES < /tmp/files
      do_edit() {
        local attempt extra=""
        BEFORE=$(git rev-parse HEAD)
        for attempt in 1 2; do
          aider \
            --model "$MODEL" \
            --yes-always --no-check-update --no-show-model-warnings \
            --no-pretty --no-stream --no-gitignore \
            --message "$INSTRUCTION$extra" \
            "${FILES[@]}" 2>&1 | tee /tmp/aider.log
          git add -A
          git diff --cached --quiet || git commit -q -m "AI: ${INSTRUCTION:0:70}"
          [ "$(git rev-parse HEAD)" != "$BEFORE" ] && return 0
          extra=$'\n\nIMPORTANT: Your previous attempt made no file edits. Edit the provided files directly now using the required edit format. Do not ask questions.'
        done
        return 1
      }

      ORIG=$(git rev-parse HEAD)
      PUSHED=0
      for round in 1 2 3; do
        if ! do_edit; then
          SAID=$(grep -v -E '^(Tokens:|Aider v|Model:|Git repo:|Repo-map:|Scanning|Added |Warning|https://aider)' /tmp/aider.log | tail -n 12 | sed 's/^/> /')
          reply "$(printf '⚠️ I worked on **%s** but no files changed. DeepSeek said:\n\n%s\n\nTry rephrasing or adding detail. [Run log](%s)' "$FOLDERS" "$SAID" "$RUN_URL")"
          echo "deploy=false" >> "$OUT"
          exit 0
        fi
        NMINE=$(git rev-list --count "$BEFORE..HEAD")
        push_main; rc=$?
        if [ $rc = 0 ]; then PUSHED=1; break; fi
        if [ $rc = 2 ]; then
          # Another agent changed the same lines while we worked: redo on top of their version
          echo "Edit conflict with a parallel request; redoing on latest code (round $round)"
          git fetch -q origin main && git reset -q --hard origin/main
          continue
        fi
        break
      done
      [ $PUSHED = 1 ] || finish_fail "I made the change but couldn't push it (other requests kept changing the same code). Send it again."

      AFTER=$(git rev-parse HEAD)
      # This request's commits sit on top after the rebase
      MINE_FROM=$(git rev-parse "HEAD~$NMINE")
      STAT=$(git diff --stat "$MINE_FROM" "$AFTER" | tail -n 15)
      SITES=$(changed_folders "$MINE_FROM" "$AFTER" | tr '\n' ' ')
      reply "$(printf '✅ **%s**: %s\n\n```\n%s\n```\n[See changes](%s/%s/compare/%s...%s) · deploying now, live link coming…' \
        "$FOLDERS" "$INSTRUCTION" "$STAT" "$SERVER_URL" "$R" "${MINE_FROM:0:7}" "${AFTER:0:7}")"
      echo "deploy=true" >> "$OUT"
      echo "folders=$SITES" >> "$OUT"
      ;;
  esac
  exit 0
fi

# =====================================================================
# MODE=deploy  (runs one at a time, always from the newest main)
# =====================================================================
cf_diagnose() {
  local v a w CF=https://api.cloudflare.com/client/v4 H="Authorization: Bearer $CLOUDFLARE_API_TOKEN"
  v=$(curl -s -H "$H" "$CF/user/tokens/verify" | jq -r '.success')
  a=$(curl -s -H "$H" "$CF/accounts/$CLOUDFLARE_ACCOUNT_ID" | jq -r '.success')
  w=$(curl -s -H "$H" "$CF/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts" | jq -r '.success')
  if [ "$v" != "true" ]; then
    echo "The **Cloudflare API token** isn't valid (wrong value, expired, or deleted). Make a new one with the *Edit Cloudflare Workers* template and save it as the CLOUDFLARE_API_TOKEN secret."
  elif [ "$a" != "true" ]; then
    echo "The token works, but it **can't access the account ID** you saved. Either the CLOUDFLARE_ACCOUNT_ID secret is wrong (copy the 32-character ID from your dashboard URL), or the token was limited to a different account."
  elif [ "$w" != "true" ]; then
    echo "The token can see your account but **isn't allowed to deploy Workers**. Make a new token using the *Edit Cloudflare Workers* template with *Account Resources: All accounts*."
  else
    echo "The token and account look fine, so this may be a temporary Cloudflare problem. Say \"deploy\" to try again."
  fi
}

# What to deploy: what this request touched + anything changed since the last good deploy
SITES="$WORK_FOLDERS"
if [ "${EXPLICIT:-}" != "true" ] || [ -z "${WORK_FOLDERS// /}" ]; then
  if git rev-parse -q --verify refs/tags/last-deploy >/dev/null 2>&1 || git fetch -q origin tag last-deploy 2>/dev/null; then
    SITES="$SITES $(changed_folders last-deploy HEAD | tr '\n' ' ')"
  fi
fi
read -r -a SITES <<< "$(echo $SITES | tr ' ' '\n' | sort -u | tr '\n' ' ')"

if [ ${#SITES[@]} -eq 0 ]; then
  [ "${EXPLICIT:-}" = "true" ] && reply "🤷 Nothing new to deploy. Tell me which site if you want to redeploy one (e.g. \"deploy the snake game\")."
  exit 0
fi

MSG=""; OK=1
for f in "${SITES[@]}"; do
  [ -f "$f/index.html" ] || continue
  ok_one=0
  for attempt in 1 2; do
    if npx --yes wrangler@4 deploy --name "$f" --assets "./$f" \
         --compatibility-date 2026-11-01 > /tmp/wr.log 2>&1; then
      ok_one=1; break
    fi
    sleep 10
  done
  cat /tmp/wr.log
  if [ $ok_one = 1 ]; then
    url=$(grep -oE 'https://[A-Za-z0-9._-]+\.workers\.dev' /tmp/wr.log | tail -n1)
    MSG+="🌐 **$f** is live: ${url:-deployed}"$'\n'
    MSG+="$(screenshot "$f")"$'\n'
  else
    OK=0
    # Never publish the account ID (the repo and its issues are public)
    err=$(sed -E 's/\x1b\[[0-9;]*m//g; s/[0-9a-f]{32}/***/g' /tmp/wr.log | grep -A2 'ERROR' | head -4)
    MSG+="❌ **$f** didn't deploy."$'\n```\n'"$err"$'\n```\n'"$(cf_diagnose)"$'\n'
  fi
done

if [ $OK = 1 ]; then
  git tag -f last-deploy HEAD && git push -q -f origin refs/tags/last-deploy
fi
reply "$(printf '%s\n_Includes everything on main as of %s._ Say "undo" to roll back the last change. [Run log](%s)' \
  "$MSG" "$(git log -1 --format=%h)" "$RUN_URL")"
