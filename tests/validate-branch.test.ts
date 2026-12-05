import { describe, expect, test } from 'bun:test';
import { validateBranchName } from '../scripts/validate-branch.mjs';

describe('validateBranchName', () => {
  test('accepts valid conventional branches', () => {
    const validBranches = [
      'feat/add-test',
      'fix/stick-drift',
      'chore/ci-precommit-release',
      'hotfix/hid-offset',
      'refactor/viewer-scene',
      'docs/readme',
      'test/calibration-edge-cases',
      'ci/add-release',
      'build/astro-7',
      'perf/bundle-size',
      'style/header-spacing',
      'revert/old-calc',
    ];

    for (const branch of validBranches) {
      expect(validateBranchName(branch)).toEqual({ valid: true });
    }
  });

  test('blocks direct commits to protected branches', () => {
    for (const branch of ['main', 'master']) {
      const result = validateBranchName(branch);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain(`Direct commits to "${branch}" are not allowed`);
    }
  });

  test('rejects invalid branch formats', () => {
    const invalidBranches = [
      'feature/foo',
      'bugfix/bar',
      'feat/UpperCase',
      'feat/under_score',
      'feat/',
      'feat/a--b',
      'feat/-leading',
      'random-branch',
      '',
    ];

    for (const branch of invalidBranches) {
      const result = validateBranchName(branch);
      expect(result.valid).toBe(false);
    }
  });

  test('allows detached HEAD', () => {
    expect(validateBranchName('HEAD')).toEqual({ valid: true });
  });

  test('allows dependabot branches only in CI', () => {
    expect(validateBranchName('dependabot/bun/astro-7.5.0', { isCI: true })).toEqual({
      valid: true,
    });
    expect(validateBranchName('dependabot/bun/astro-7.5.0', { isCI: false }).valid).toBe(false);
  });
});
