import { ARGOCD_READ_ONLY, defineConfig, HELM_READ_ONLY, KUBECTL_READ_ONLY } from '@microeinhundert/harness-kit';

/**
 * kubectl, helm and argocd kept read-only: reading verbs pass, anything that changes a cluster is denied.
 */
export default defineConfig({
  permissions: {
    deny: [...KUBECTL_READ_ONLY, ...HELM_READ_ONLY, ...ARGOCD_READ_ONLY],
  },
  policies: [],
});
