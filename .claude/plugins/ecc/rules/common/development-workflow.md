# Development Workflow

> This file extends [common/git-workflow.md](./git-workflow.md) with the full feature development process that happens before git operations.

The Feature Implementation Workflow describes the development pipeline: research, planning, TDD, code review, and then committing to git.

## Feature Implementation Workflow

0. **Research & Reuse** _(mandatory before any new implementation)_
   - **GitHub code search first:** Run `gh search repos` and `gh search code` to find existing implementations, templates, and patterns before writing anything new.
   - **Library docs second:** Use vendor docs to confirm API behavior, package usage, and version-specific details before implementing.
   - **Check package registries:** Search npm, PyPI, crates.io, and other registries before writing utility code. Prefer battle-tested libraries over hand-rolled solutions.
   - **Search for adaptable implementations:** Look for open-source projects that solve 80%+ of the problem and can be forked, ported, or wrapped.
   - Prefer adopting or porting a proven approach over writing net-new code when it meets the requirement.

1. **Plan First**
   - Use **planner** agent to create implementation plan
   - Generate planning docs before coding: PRD, architecture, system_design, tech_doc, task_list
   - Identify dependencies and risks
   - Break down into phases

2. **TDD Approach**
   - Use **tdd-guide** agent
   - Write tests first (RED)
   - Implement to pass tests (GREEN)
   - Refactor (IMPROVE)
   - Verify 80%+ coverage

3. **Code Review**
   - Use **code-reviewer** agent immediately after writing code
   - Address CRITICAL and HIGH issues
   - Fix MEDIUM issues when possible

4. **Commit & Push**
   - Detailed commit messages
   - Follow conventional commits format
   - See [git-workflow.md](./git-workflow.md) for commit message format and PR process

5. **Pre-Review Checks**
   - Verify all automated checks (CI/CD) are passing
   - Resolve any merge conflicts
   - Ensure branch is up to date with target branch
   - Only request review after these checks pass

## AI-YTA Development Workflow

### Video Generation Features
1. Research: Check OpenAI API docs, FFmpeg CLI options
2. Plan: Define video pipeline architecture
3. TDD: Write tests for scoring algorithm first
4. Implement: Build script generation and video rendering
5. Review: Security check for prompt injection risks

### CLI Command Extensions
1. Research: Existing Commander.js patterns in AI-YTA
2. Plan: Define new command structure
3. TDD: Write command tests with mocked API calls
4. Implement: Add command to CLI
5. Review: Check error handling and help text

### API Integration Features
1. Research: OpenAI SDK best practices
2. Plan: Rate limiting strategy, error handling
3. TDD: Mock API responses, test retry logic
4. Implement: Add retry, timeout, rate limit handling
5. Review: Verify credentials are secure