---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
---
# TypeScript/JavaScript Testing

> This file extends [common/testing.md](../common/testing.md) with TypeScript/JavaScript specific content.

## E2E Testing

Use **Playwright** as the E2E testing framework for critical user flows:

```typescript
import { test, expect } from '@playwright/test'

test('video generation pipeline', async ({ page }) => {
  await page.goto('/generate')
  await page.fill('[data-testid="prompt-input"]', 'Test prompt')
  await page.click('[data-testid="generate-button"]')
  await expect(page.locator('[data-testid="video-preview"]')).toBeVisible()
})
```

## Unit Testing with Jest

```typescript
import { scoreVideoIdea } from '../../src/modules/ideas'

describe('scoreVideoIdea', () => {
  it('returns higher score for trending topics', () => {
    const idea = { topic: 'trending', hook: 'shocking' }
    const score = scoreVideoIdea(idea)
    expect(score).toBeGreaterThan(80)
  })
})
```

## Mocking External APIs

```typescript
import { generateScript } from '../../src/modules/script'

describe('generateScript', () => {
  beforeEach(() => {
    mockOpenAIClient = {
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{ message: { content: 'Mock script' } }]
          })
        }
      }
    }
  })

  it('calls OpenAI with correct parameters', async () => {
    await generateScript('Test prompt')
    expect(mockOpenAIClient.chat.completions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4',
        temperature: 0.7
      })
    )
  })
})
```

## FFmpeg Testing

Mock FFmpeg commands for fast CI tests:

```typescript
import { spawn } from 'child_process'

jest.mock('child_process', () => ({
  spawn: jest.fn().mockReturnValue({
    on: jest.fn().mockReturnThis(),
    stdout: { on: jest.fn().mockReturnThis() },
    stderr: { on: jest.fn().mockReturnThis() }
  })
}))

describe('video rendering', () => {
  it('builds correct FFmpeg args', () => {
    renderVideo(inputPath, outputPath)
    expect(spawn).toHaveBeenCalledWith(
      'ffmpeg',
      expect.arrayContaining(['-i', inputPath, '-vf', expect.any(String)])
    )
  })
})
```

## AI-YTA Testing Considerations

### Video Scoring Algorithm Tests
```typescript
test('scores trending topics higher', () => {
  const trendingIdea = createIdea({ topic: 'trending', hook: 'shocking' })
  const score = scoreIdea(trendingIdea)
  expect(score).toBeGreaterThan(80)
})
```

### Script Generation Tests
```typescript
test('generates scripts with proper structure', async () => {
  const script = await generateScript('funny cat video')
  expect(script).toContain('HOOK')
  expect(script).toContain('DEVELOPMENT')
  expect(script).toContain('CALL_TO_ACTION')
})
```

### CLI Command Tests
```typescript
import { exec } from 'child_process'

test('cli --help shows usage', async () => {
  const result = await exec('node cli.js --help')
  expect(result.stdout).toContain('Usage:')
})
```

## Agent Support

- **e2e-runner** - Playwright E2E testing specialist
- **tdd-guide** - Test-driven development guidance