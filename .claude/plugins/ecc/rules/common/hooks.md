# Hooks System

## Hook Types

- **PreToolUse**: Before tool execution (validation, parameter modification)
- **PostToolUse**: After tool execution (auto-format, checks)
- **Stop**: When session ends (final verification)

## Auto-Accept Permissions

Use with caution:
- Enable for trusted, well-defined plans
- Disable for exploratory work
- Never use dangerously-skip-permissions flag
- Configure `permissions.allow` rules in `~/.claude/settings.json` (or a project's `.claude/settings.json`) instead

## TodoWrite Best Practices

Use TodoWrite tool to:
- Track progress on multi-step tasks
- Verify understanding of instructions
- Enable real-time steering
- Show granular implementation steps

Todo list reveals:
- Out of order steps
- Missing items
- Extra unnecessary items
- Wrong granularity
- Misinterpreted requirements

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

### console.log Check

Warn about console.log statements:

```json
{
  "matcher": ["**/*.{ts,tsx,js,jsx}"],
  "condition": {
    "contains": ["console.log"]
  },
  "command": "echo 'Warning: console.log found in file - remove before commit'"
}
```

## TypeScript/JavaScript Specific Hooks

Configure in `~/.claude/settings.json`:

- **Prettier**: Auto-format JS/TS files after edit
- **TypeScript check**: Run `tsc` after editing `.ts`/`.tsx` files
- **console.log warning**: Warn about `console.log` in edited files

## Hook Configuration

Add the following to your project's `.claude/settings.json` to enable ECC hooks:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "**/*.{ts,tsx,js,jsx}",
        "command": "npx prettier --write {{path}}"
      },
      {
        "matcher": ["**/*.{ts,tsx}"],
        "command": "npx tsc --noEmit {{path}}"
      },
      {
        "matcher": "**/*.{ts,tsx,js,jsx}",
        "condition": {
          "contains": "console.log"
        },
        "command": "echo 'Warning: console.log found - remove before commit'"
      }
    ]
  }
}
```