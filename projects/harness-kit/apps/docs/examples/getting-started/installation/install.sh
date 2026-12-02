#!/bin/sh
# Installs harness-kit from GitHub Packages into the project in the current folder and checks that it runs. The
# project's .npmrc sends the @microeinhundert scope to GitHub Packages, and GITHUB_TOKEN holds a token that may read
# packages.
set -e

npm install --save-dev @microeinhundert/harness-kit
npx harness-kit --version
