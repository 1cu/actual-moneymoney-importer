import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { analyzeCommits } from '@semantic-release/commit-analyzer';
import { generateNotes } from '@semantic-release/release-notes-generator';

const releaseConfig = JSON.parse(
    readFileSync(new URL('../../.releaserc.json', import.meta.url), 'utf8')
);

test('semantic-release keeps release rules focused on conventional SemVer gaps', () => {
    const commitAnalyzer = releaseConfig.plugins.find(plugin => {
        return (
            Array.isArray(plugin) &&
            plugin[0] === '@semantic-release/commit-analyzer'
        );
    });

    assert.ok(commitAnalyzer, 'commit analyzer plugin is configured');

    const [, options] = commitAnalyzer;
    assert.ok(Array.isArray(options.releaseRules));
    assert.deepEqual(options.releaseRules, [
        {
            type: 'refactor',
            release: 'patch',
        },
    ]);
});

const { plugins } = releaseConfig;
const optionsFor = name => plugins.find(([plugin]) => plugin === name)[1];
const context = message => ({
    cwd: process.cwd(),
    commits: [{ hash: 'abcdef1', message }],
    logger: { log() {} },
});

test('release config maps commit messages to release types', async () => {
    const options = optionsFor('@semantic-release/commit-analyzer');
    for (const [message, expected] of [
        ['fix!: x', 'major'],
        ['feat!: x', 'major'],
        ['fix(deps)!: x', 'major'],
        ['feat: x\n\nBREAKING CHANGE: y', 'major'],
        ['feat: x', 'minor'],
        ['fix: x', 'patch'],
        ['refactor: x', 'patch'],
        ['ci: x', null],
    ]) {
        assert.equal(
            await analyzeCommits(options, context(message)),
            expected,
            message
        );
    }
});

test('release notes list a ! commit as breaking change', async () => {
    const notes = await generateNotes(
        optionsFor('@semantic-release/release-notes-generator'),
        {
            ...context('fix(deps)!: drop old thing'),
            lastRelease: { gitTag: 'v1.0.0' },
            nextRelease: { gitTag: 'v2.0.0', version: '2.0.0' },
            options: { repositoryUrl: 'https://github.com/o/r' },
        }
    );
    assert.match(notes, /BREAKING CHANGES/);
    assert.match(notes, /drop old thing/);
});
