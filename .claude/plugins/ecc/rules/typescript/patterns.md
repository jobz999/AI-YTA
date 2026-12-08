---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
---
# TypeScript/JavaScript Patterns

> This file extends [common/patterns.md](../common/patterns.md) with TypeScript/JavaScript specific content.

## API Response Format

Use a consistent envelope for all API responses:

```typescript
interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  meta?: {
    total: number
    page: number
    limit: number
  }
}

// Usage
async function fetchVideoIdeas(): Promise<ApiResponse<VideoIdea[]>> {
  try {
    const response = await fetch('/api/ideas')
    const data = await response.json()
    return { success: true, data }
  } catch (error) {
    return { success: false, error: 'Failed to fetch ideas' }
  }
}
```

## Repository Pattern

Encapsulate data access behind a consistent interface:

```typescript
interface Repository<T> {
  findAll(filters?: Filters): Promise<T[]>
  findById(id: string): Promise<T | null>
  create(data: CreateDto): Promise<T>
  update(id: string, data: UpdateDto): Promise<T>
  delete(id: string): Promise<void>
}
```

## AI-YTA Specific Patterns

### Config Repository Pattern

```typescript
interface ConfigRepository {
  loadAISettings(): Promise<AISettings>
  saveVideoConfig(config: VideoConfig): Promise<void>
  getVideoPaths(): Promise<string[]>
}

class LocalConfigRepository implements ConfigRepository {
  async loadAISettings(): Promise<AISettings> {
    // Load from environment or config file
    return {
      apiKey: process.env.OPENAI_API_KEY!,
      model: process.env.OPENAI_MODEL || 'gpt-4',
      maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '4000')
    }
  }
  
  async saveVideoConfig(config: VideoConfig): Promise<void> {
    // Save to file
  }
}
```

### Service Pattern for AI Operations

```typescript
interface AIService {
  generateIdeas(prompt: string, count: number): Promise<VideoIdea[]>
  generateScript(idea: VideoIdea): Promise<string>
  scoreIdea(idea: VideoIdea): Promise<number>
}

class OpenAIVideoService implements AIService {
  private client: OpenAI
  
  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey })
  }
  
  async generateIdeas(prompt: string, count: number): Promise<VideoIdea[]> {
    // Implementation
  }
}
```

### Command Pattern for CLI

```typescript
interface Command {
  name: string
  description: string
  execute(args: string[]): Promise<void>
}

class GenerateCommand implements Command {
  name = 'generate'
  description = 'Generate video ideas'
  
  async execute(args: string[]): Promise<void> {
    // Implementation
  }
}
```

### Pipeline Pattern for Video Processing

```typescript
interface VideoProcessor {
  process(input: VideoSource): Promise<ProcessedVideo>
}

class FFmpegProcessor implements VideoProcessor {
  async process(input: VideoSource): Promise<ProcessedVideo> {
    // Step 1: Trim
    // Step 2: Apply effects
    // Step 3: Add text overlay
    // Step 4: Export
  }
}
```

## Discriminated Union Pattern

For handling different video types:

```typescript
type VideoType = 'shorts' | 'reel' | 'standard'

interface VideoConfig {
  type: VideoType
  duration: number
  format: OutputFormat
}

function processVideo(config: VideoConfig): void {
  switch (config.type) {
    case 'shorts':
      // 60 seconds max
      break
    case 'reel':
      // Vertical format
      break
    case 'standard':
      // Standard format
      break
  }
}
```

## Branded Types for Validation

```typescript
interface ValidatedIdea {
  readonly __brand: unique symbol
  readonly title: string
  readonly score: number
}

function validateIdea(idea: VideoIdea): ValidatedIdea | null {
  if (idea.score > 0 && idea.title.length > 0) {
    return {
      __brand: Symbol('ValidatedIdea') as never,
      title: idea.title,
      score: idea.score
    }
  }
  return null
}
```