import Anthropic from '@anthropic-ai/sdk';
import { AITracker } from './base';

export class ClaudeTracker implements AITracker {
  readonly name = 'claude';
  private client: Anthropic;
  private model: string;

  constructor(
    apiKey?: string,
    model = 'claude-opus-4-6'
  ) {
    if (!apiKey) {
      throw new Error(
        'Missing ANTHROPIC_API_KEY. Add it to your .env file to use the Claude platform.'
      );
    }
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async query(prompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const block = response.content[0];
    if (block.type !== 'text') {
      throw new Error(`Claude returned an unexpected content type: ${block.type}`);
    }
    return block.text;
  }
}
