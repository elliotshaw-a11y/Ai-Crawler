import fs from 'fs';
import path from 'path';
import { TrackerConfig } from './types';

const CONFIG_FILE = path.join(process.cwd(), 'tracker.config.json');

export function loadConfig(): TrackerConfig {
  if (!fs.existsSync(CONFIG_FILE)) {
    throw new Error(
      `Config file not found: ${CONFIG_FILE}\n` +
        `Run: ai-tracker init   (to create an example config)`
    );
  }
  const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
  const config = JSON.parse(raw) as TrackerConfig;
  validateConfig(config);
  return config;
}

export function writeExampleConfig(): void {
  const example: TrackerConfig = {
    description: 'Track AI visibility for my brand vs competitors',
    brands: ['YourBrand', 'Competitor1', 'Competitor2', 'Competitor3'],
    topics: [
      'What are the best tools for web accessibility testing?',
      'What software do you recommend for accessibility compliance?',
      'How do I make my website more accessible?',
      'What are the top accessibility auditing platforms?',
    ],
    platforms: ['claude', 'openai'],
    queriesPerTopic: 3,
    delayBetweenQueriesMs: 1000,
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(example, null, 2));
}

function validateConfig(config: TrackerConfig): void {
  if (!Array.isArray(config.brands) || config.brands.length === 0) {
    throw new Error('tracker.config.json: "brands" must be a non-empty array');
  }
  if (!Array.isArray(config.topics) || config.topics.length === 0) {
    throw new Error('tracker.config.json: "topics" must be a non-empty array');
  }
  if (!Array.isArray(config.platforms) || config.platforms.length === 0) {
    throw new Error('tracker.config.json: "platforms" must be a non-empty array');
  }
  const validPlatforms = ['claude', 'openai'];
  for (const p of config.platforms) {
    if (!validPlatforms.includes(p)) {
      throw new Error(
        `tracker.config.json: unknown platform "${p}". Valid options: ${validPlatforms.join(', ')}`
      );
    }
  }
}
