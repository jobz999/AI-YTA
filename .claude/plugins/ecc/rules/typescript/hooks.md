---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
---
# TypeScript/JavaScript Hooks

> This file extends [common/hooks.md](../common/hooks.md) with TypeScript/JavaScript specific content.

## PostToolUse Hooks

Configure in `~/.claude/settings.json`:

- **Prettier**: Auto-format JS/TS files after edit
- **TypeScript check**: Run `tsc` after editing `.ts`/`.tsx` files
- **console.log warning**: Warn about `console.log` in edited files

## Stop Hooks

- **console.log audit**: Check all modified files for `console.log` before session ends
- **lint check**: Run ESLint on changed files

## TypeScript-Specific Hook Configuration

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "**/*.{ts,tsx,js,jsx}",
        "command": "npm run lint -- --fix"
      },
      {
        "matcher": "**/*.{ts,tsx}",
        "command": "npx tsc --noEmit"
      },
      {
        "matcher": "**/*.{ts,tsx,js,jsx}",
        "condition": {
          "contains": "console.log"
        },
        "command": "echo 'Warning: console.log found in file'"
      }
    ]
  }
}
```

## AI-YTA Hook Recommendations

### FFmpeg Command Security Hook

Check for potential command injection in FFmpeg-related code:

```json
{
  "matcher": ["**/*.js", "**/*.ts"],
  "condition": {
    "contains": ["spawn", "exec", "ffmpeg"],
    "not_contains": ["validatePath", "sanitize"]
  },
  "command": "echo 'Warning: FFmpeg command execution detected - ensure paths are validated'"
}
```

### OpenAI API Key Exposure Hook

Detect hardcoded API keys:

```json
{
  "matcher": ["**/*.{ts,tsx,js,jsx}"],
  "condition": {
    "contains": ["sk-", "OPENAI_API_KEY", "api_key"]
  },
  "command": "echo 'Warning: Potential API key hardcoded - use environment variables'"
}
```