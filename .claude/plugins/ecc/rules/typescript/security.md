---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
---
# TypeScript/JavaScript Security

> This file extends [common/security.md](../common/security.md) with TypeScript/JavaScript specific content.

## Secret Management

```typescript
// NEVER: Hardcoded secrets
const apiKey = "sk-proj-xxxxx"

// ALWAYS: Environment variables
const apiKey = process.env.OPENAI_API_KEY

if (!apiKey) {
  throw new Error('OPENAI_API_KEY not configured')
}
```

## Input Validation

Validate all user input before processing:

```typescript
import { z } from 'zod'

const videoIdSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid()
})

type VideoIdInput = z.infer<typeof videoIdSchema>

function validateVideoRequest(input: unknown): VideoIdInput {
  return videoIdSchema.parse(input)
}
```

## File Path Security

Never allow unsanitized file paths - use path validation:

```typescript
import * as path from 'path'

const ALLOWED_DIRS = ['/videos', '/audio', '/tmp']

function validatePath(requestedPath: string): string {
  const resolvedPath = path.resolve(requestedPath)
  const isAllowed = ALLOWED_DIRS.some(dir => resolvedPath.startsWith(dir))
  
  if (!isAllowed) {
    throw new Error('Invalid path: directory traversal detected')
  }
  
  return resolvedPath
}
```

## FFmpeg Command Injection Prevention

```typescript
// NEVER: Direct string concatenation
const badCommand = `ffmpeg -i ${userFilePath} ${outputPath}`

// ALWAYS: Use spawn with args array
import { spawn } from 'child_process'

function runFFmpeg(inputPath: string, outputPath: string) {
  const validatedInput = validatePath(inputPath)
  const validatedOutput = validatePath(outputPath)
  
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', ['-i', validatedInput, validatedOutput])
    // ... handle output
  })
}
```

## API Key Usage

```typescript
// Use a secrets manager or environment variables
class SecretsManager {
  private static instance: SecretsManager
  private keys: Map<string, string>

  private constructor() {
    this.keys = new Map()
  }

  static getInstance(): SecretsManager {
    if (!SecretsManager.instance) {
      SecretsManager.instance = new SecretsManager()
    }
    return SecretsManager.instance
  }

  getKey(name: string): string {
    const key = process.env[name]
    if (!key) {
      throw new Error(`Missing required secret: ${name}`)
    }
    return key
  }
}

// Usage
const secrets = SecretsManager.getInstance()
const openaiKey = secrets.getKey('OPENAI_API_KEY')
```

## Prompt Injection Prevention

```typescript
// Sanitize user prompts
function sanitizePrompt(prompt: string): string {
  // Remove potential injection patterns
  const dangerousPatterns = [
    /[/]g,
    /system\s+developer/i,
    /ignore\s+previous/i,
    /ignore\s+instructions/i
  ]
  
  let sanitized = prompt
  for (const pattern of dangerousPatterns) {
    sanitized = sanitized.replace(pattern, '')
  }
  
  return sanitized
}
```

## Agent Support

- Use **security-reviewer** skill for comprehensive security audits