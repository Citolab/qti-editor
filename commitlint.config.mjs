// Conventional commits, as in qti-components: the PR title becomes the squash commit, and the
// changelog and release notes read these types.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'body-max-line-length': [0]
  }
};
