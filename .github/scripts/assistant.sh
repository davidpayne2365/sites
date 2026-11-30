#!/usr/bin/env bash
# Phone assistant: understands a plain-English comment, edits code with DeepSeek,
# and deploys the changed sites to Cloudflare right away.
set -uo pipefail

R="$REPO"
N="$ISSUE"
RUN_URL="$SERVER_URL/$R/actions/runs/$RUN_ID"
MODEL="${AI_MODEL:-deepseek/deepseek-chat}"

git config user.name "deepseek-bot"
git config user.email "deepseek-bot@users.noreply.github.com"

reply() { gh issue comment "$N" -R "$R" --body "$1" >/dev/null; }
finish_fail() { reply "$(printf '❌ %s\n\n[Run log](%s)' "$1" "$RUN_URL")"; exit 0; }  # already told the user

# ---------- 1. Conversation so far (gives the AI context) ----------
gh api --paginate "repos/$R/issues/$N/comments?per_page=100" \
  --jq '.[] | {who: (if .user.type == "Bot" then "assistant" else "user" end), body: .body[0:1500]}' \
  | jq -s '.[-15:-1]' > /tmp/history.json 2>/dev/null || echo '[]' > /tmp/history.json

# ---------- 2. Figure out what the user wants ----------
python3 .github/scripts/router.py || finish_fail "I couldn't reach DeepSeek to understand that. Check that the DEEPSEEK_API_KEY secret is right and the account has credit, then try again."
ACTION=$(cat /tmp/action)
read -r -a FOLDERS <<< "$(cat /tmp/folders)"
INSTRUCTION=$(cat /tmp/instruction)
echo "action=$ACTION folders=${FOLDERS[*]:-}"

# ---------- Cloudflare deploy (with retry + plain-English diagnosis) ----------
DEPLOY_MSG=""
DEPLOY_OK=1
cf_diagnose() {
  local v a w CF=https://api.cloudflare.com/client/v4 H="Authorization: Bearer $CLOUDFLARE_API_TOKEN"
  v=$(curl -s -H "$H" "$CF/user/tokens/verify" | jq -r '.success')
  a=$(curl -s -H "$H" "$CF/accounts/$CLOUDFLARE_ACCOUNT_ID" | jq -r '.success')
  w=$(curl -s -H "$H" "$CF/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts" | jq -r '.success')
  if [ "$v" != "true" ]; then
    echo "The **Cloudflare API token** isn't valid (wrong value, expired, or deleted). Make a new one with the *Edit Cloudflare Workers* template and save it as the CLOUDFLARE_API_TOKEN secret."
  elif [ "$a" != "true" ]; then
    echo "The token works, but it **can't access the account ID** you saved. Either the CLOUDFLARE_ACCOUNT_ID secret is wrong (copy the 32-character ID from your dashboard URL), or the token was limited to a different account. Make a new token with *Account Resources: All accounts*."
  elif [ "$w" != "true" ]; then
    echo "The token can see your account but **isn't allowed to deploy Workers**. Make a new token using the *Edit Cloudflare Workers* template (it includes *Workers Scripts: Edit*), with *Account Resources: All accounts*, and save it as the CLOUDFLARE_API_TOKEN secret."
  elif grep -q 'No access\|Authentication error\|10000' /tmp/wr.log; then
    echo "The token can list Workers but was refused when uploading. Recreate it with the *Edit Cloudflare Workers* template, *Account Resources: All accounts* and *Zone Resources: All zones*, and save it as the CLOUDFLARE_API_TOKEN secret."
  else
    echo "The token and account ID look fine, so this may be a temporary Cloudflare problem. Say \"deploy\" to try again."
  fi
}
deploy() {
  local f url err attempt ok_one
  DEPLOY_MSG=""; DEPLOY_OK=1
  for f in "$@"; do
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
      DEPLOY_MSG+="🌐 **$f** is live: ${url:-deployed}"$'\n'
    else
      DEPLOY_OK=0
      # Never publish the account ID (the repo and its issues are public)
      err=$(sed -E 's/\x1b\[[0-9;]*m//g; s/[0-9a-f]{32}/***/g' /tmp/wr.log | grep -A2 'ERROR' | head -4)
      DEPLOY_MSG+="❌ **$f** didn't deploy."$'\n```\n'"$err"$'\n```\n'"$(cf_diagnose)"$'\n'
    fi
  done
  if [ $DEPLOY_OK = 1 ] && [ -n "$DEPLOY_MSG" ]; then
    git tag -f last-deploy HEAD && git push -q -f origin refs/tags/last-deploy
  fi
}
changed_folders() { # top-level folders touched between two commits
  git diff --name-only "$1" "$2" | grep / | cut -d/ -f1 | sort -u | while read -r d; do
    [ -f "$d/index.html" ] && echo "$d"
  done
}
push_main() {
  git push -q origin HEAD:main && return 0
  git pull -q --rebase origin main && git push -q origin HEAD:main
}

case "$ACTION" in
  chat)
    reply "💬 $(cat /tmp/reply)"
    ;;

  undo)
    LAST=$(git log -1 --pretty=%s)
    git revert --no-edit HEAD || finish_fail "I couldn't undo the last change automatically."
    push_main || finish_fail "I undid it but couldn't push."
    mapfile -t SITES < <(changed_folders HEAD~1 HEAD)
    deploy "${SITES[@]}"
    reply "$(printf '↩️ Undid: `%s`\n\n%s\n[Run log](%s)' "$LAST" "$DEPLOY_MSG" "$RUN_URL")"
    ;;

  deploy)
    if [ ${#FOLDERS[@]} -eq 0 ]; then
      if git rev-parse -q --verify refs/tags/last-deploy >/dev/null; then
        mapfile -t FOLDERS < <(changed_folders last-deploy HEAD)
      fi
    fi
    if [ ${#FOLDERS[@]} -eq 0 ]; then
      reply "🤷 Nothing new to deploy. Tell me which site if you want to redeploy one (e.g. \"deploy the tetris game\")."
      exit 0
    fi
    deploy "${FOLDERS[@]}"
    reply "$(printf '🚀 Deploy\n\n%s\n[Run log](%s)' "$DEPLOY_MSG" "$RUN_URL")"
    ;;

  change)
    mapfile -t FILES < /tmp/files
    BEFORE=$(git rev-parse HEAD)
    EXTRA=""
    for attempt in 1 2; do
      aider \
        --model "$MODEL" \
        --yes-always --no-check-update --no-show-model-warnings \
        --no-pretty --no-stream --no-gitignore \
        --message "$INSTRUCTION$EXTRA" \
        "${FILES[@]}" 2>&1 | tee /tmp/aider.log
      git add -A
      git diff --cached --quiet || git commit -q -m "AI: ${INSTRUCTION:0:70}"
      [ "$(git rev-parse HEAD)" != "$BEFORE" ] && break
      EXTRA=$'\n\nIMPORTANT: Your previous attempt made no file edits. Edit the provided files directly now using the required edit format. Do not ask questions.'
    done

    if [ "$(git rev-parse HEAD)" = "$BEFORE" ]; then
      SAID=$(grep -v -E '^(Tokens:|Aider v|Model:|Git repo:|Repo-map:|Scanning|Added |Warning|https://aider)' /tmp/aider.log | tail -n 12)
      reply "$(printf '⚠️ I worked on **%s** but no files changed. DeepSeek said:\n\n> %s\n\nTry rephrasing or adding detail. [Run log](%s)' "${FOLDERS[*]}" "$(echo "$SAID" | sed ':a;N;$!ba;s/\n/\n> /g')" "$RUN_URL")"
      exit 0
    fi

    push_main || finish_fail "I made the change but couldn't push it to GitHub."
    AFTER=$(git rev-parse HEAD)
    STAT=$(git diff --stat "$BEFORE" "$AFTER" | tail -n 15)
    mapfile -t SITES < <(changed_folders "$BEFORE" "$AFTER")
    deploy "${SITES[@]}"
    reply "$(printf '✅ **%s**: %s\n\n```\n%s\n```\n%s\n[See changes](%s/%s/compare/%s...%s) · [Run log](%s)\n\nSay \"undo\" to roll it back.' \
      "${FOLDERS[*]}" "$INSTRUCTION" "$STAT" "$DEPLOY_MSG" "$SERVER_URL" "$R" "${BEFORE:0:7}" "${AFTER:0:7}" "$RUN_URL")"
    ;;
esac
