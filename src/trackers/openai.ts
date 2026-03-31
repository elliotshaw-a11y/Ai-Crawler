import OpenAI from 'openai';
import { AITracker } from './base';

export class OpenAITracker implements AITracker {
  readonly name = 'openai';
  private client: OpenAI;
  private model: string;

  constructor(
    apiKey?: string,
    model = 'gpt-4o'
  ) {
    if (!apiKey) {
      throw new Error(
        'Missing OPENAI_API_KEY. Add it to your .env file to use the OpenAI platform.'
      );
    }
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async query(prompt: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.choices[0]?.message?.content;
    if (!text) {
      throw new Error('OpenAI returned an empty response');
    }
    return text;
  }
}
