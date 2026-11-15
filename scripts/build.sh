#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai
node --input-type=module <<'JS'
import fs from 'node:fs';
const html=fs.readFileSync('worker/studio.html','utf8');
fs.writeFileSync('worker/index.js','const HTML='+JSON.stringify(html)+';\n'+fs.readFileSync('worker/core.js','utf8'));
fs.copyFileSync('worker/index.js','dist/server/index.js');fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
JS
