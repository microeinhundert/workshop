#!/bin/sh
# Installs harness-kit from the npm registry into the project in the current folder and checks that it runs. It needs
# no .npmrc and no token.
set -e

npm install --save-dev @microeinhundert/harness-kit@2.0.0
npx harness-kit --version
