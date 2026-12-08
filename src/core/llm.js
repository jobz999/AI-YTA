/**
 * LLM utilities — wraps OpenAI client for script generation.
 *
 * This module is intentionally lightweight — heavy lifting lives in src/modules/script.js.
 */
import OpenAI from 'openai';
import { getConfig } from './config.js';

let client = null;

export function isLlmConfigured() {
  const config = getConfig();
  return Boolean(config.env?.openaiApiKey);
}

export async function generateWithLlm(prompt, opts = {}) {
  const config = getConfig();
  if (!config.env?.openaiApiKey) return null;

  if (!client) {
    client = new OpenAI({ apiKey: config.env.openaiApiKey });
  }

  const model = opts.model || 'gpt-4o-mini';
  const response = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: opts.maxTokens || 1000,
    temperature: opts.temperature || 0.7,
  });

  return response.choices[0]?.message?.content || null;
}