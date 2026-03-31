import { AITracker } from './base';
import { ClaudeTracker } from './claude';
import { OpenAITracker } from './openai';

export function createTracker(platform: string): AITracker {
  switch (platform) {
    case 'claude':
      return new ClaudeTracker(process.env.ANTHROPIC_API_KEY);
    case 'openai':
      return new OpenAITracker(process.env.OPENAI_API_KEY);
    default:
      throw new Error(
        `Unknown platform: "${platform}". Supported: claude, openai`
      );
  }
}

export { AITracker, ClaudeTracker, OpenAITracker };
