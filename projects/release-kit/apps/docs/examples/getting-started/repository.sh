mkdir acme && cd acme
git init --initial-branch=main
npm init --yes
npm pkg set type=module "workspaces[0]=packages/*"
npm init --yes --scope=@acme --workspace packages/widgets
npm pkg set repository.type=git repository.url=git+https://github.com/acme/widgets.git --workspace @acme/widgets
node --version > .node-version
echo node_modules > .gitignore
