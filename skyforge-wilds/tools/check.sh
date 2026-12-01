#!/bin/bash
# Finds names that point at nothing and code nothing uses. Needs: npm i eslint@8 (in any folder) and ESLINT=<path to its bin/eslint>.
#   ESLINT=/path/node_modules/.bin/eslint tools/check.sh
# Then: node tools/check-imports.cjs (run from js/) checks that every import has a matching export;
#       node tools/drop-unused.cjs file.js name1 name2 removes unused top-level functions/consts (needs espree from the same npm i).
cd "$(dirname "$0")/../js" || exit 1
"${ESLINT:-eslint}" --no-eslintrc --env browser,es2022,worker --parser-options=ecmaVersion:2022,sourceType:module \
  --rule '{"no-undef":2,"no-unused-vars":[1,{"args":"none","vars":"all"}]}' -f unix main.js engine/*.js gen/*.js *.js
