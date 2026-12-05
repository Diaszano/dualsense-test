import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED_TYPES = [
  'feat',
  'fix',
  'refactor',
  'docs',
  'test',
  'chore',
  'hotfix',
  'ci',
  'build',
  'perf',
  'style',
  'revert',
];

const BRANCH_PATTERN = new RegExp(`^(${ALLOWED_TYPES.join('|')})/[a-z0-9]+(?:-[a-z0-9]+)*$`);

/**
 * Validates whether a git branch name follows Conventional Branches.
 * @param {string} branch
 * @param {{ isCI?: boolean }} [options]
 * @returns {{ valid: boolean; reason?: string }}
 */
export function validateBranchName(branch, { isCI = false } = {}) {
  const trimmed = (branch ?? '').trim();

  if (!trimmed) {
    return { valid: false, reason: 'Branch name is empty.' };
  }

  if (trimmed === 'HEAD') {
    return { valid: true };
  }

  if (trimmed === 'main' || trimmed === 'master') {
    return {
      valid: false,
      reason: `Direct commits to "${trimmed}" are not allowed. Create a feature branch (e.g., feat/my-feature, fix/my-bug).`,
    };
  }

  if (isCI && trimmed.startsWith('dependabot/')) {
    return { valid: true };
  }

  if (!BRANCH_PATTERN.test(trimmed)) {
    return {
      valid: false,
      reason: [
        `Invalid branch name: "${trimmed}".`,
        `Expected format: <type>/<kebab-case-description> (e.g., feat/add-test, fix/stick-drift).`,
        `Allowed types: ${ALLOWED_TYPES.join(', ')}.`,
      ].join('\n'),
    };
  }

  return { valid: true };
}

function getBranchFromEnvOrGit() {
  const argBranch = process.argv[2];
  if (argBranch) return argBranch;

  if (process.env.BRANCH_NAME) return process.env.BRANCH_NAME;
  if (process.env.GITHUB_HEAD_REF) return process.env.GITHUB_HEAD_REF;

  return execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
}

const isMainModule =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMainModule) {
  const branch = getBranchFromEnvOrGit();
  const isCI = process.env.CI === 'true';
  const result = validateBranchName(branch, { isCI });

  if (!result.valid) {
    console.error(result.reason);
    process.exit(1);
  }

  if (branch.trim() === 'HEAD') {
    console.log('Detached HEAD detected; skipping branch name check.');
  } else {
    console.log(`Branch "${branch.trim()}" is valid.`);
  }
}
