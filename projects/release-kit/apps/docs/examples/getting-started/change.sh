git switch --create two-sizes
echo "export const SIZES = ['small', 'large'];" > packages/widgets/index.js
git add --all
git commit --message "feat: add two sizes"
