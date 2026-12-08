# Git Workflow

## Commit Message Format
```
<type>: <description>

<optional body>
```

Types: feat, fix, refactor, docs, test, chore, perf, ci

Note: ECC-managed installs set `"includeCoAuthoredBy": false` in `~/.claude/settings.json`, so commits carry no `Co-Authored-By` trailer by default. To keep Claude attribution, set `"includeCoAuthoredBy": true` or configure `attribution`; ECC never overwrites an explicit choice.

## Pull Request Workflow

When creating PRs:
1. Analyze full commit history (not just latest commit)
2. Use `git diff [base-branch]...HEAD` to see all changes
3. Draft comprehensive PR summary
4. Include test plan with TODOs
5. Push with `-u` flag if new branch

> For the full development process (planning, TDD, code review) before git operations,
> see [development-workflow.md](./development-workflow.md).

## AI-YTA PR Guidelines

### PR Title Format
```
feat: add FFmpeg error handling for network timeouts
fix: correct video scoring algorithm
docs: update CLAUDE.md with ECC integration
```

### PR Description Template

```markdown
## Summary
Brief description of what this PR does.

## Changes
- List of changes made

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed (if applicable)

## Screenshots
(If UI changes)

## Checklist
- [ ] Code follows coding style
- [ ] Tests pass (80%+ coverage)
- [ ] Security review completed (if applicable)
- [ ] Documentation updated (if applicable)
```

### Video Processing PR Considerations

For video-related changes:
1. Test with sample media files
2. Verify FFmpeg command construction
3. Check error handling for corrupted files
4. Validate API call patterns