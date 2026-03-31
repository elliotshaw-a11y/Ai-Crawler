#!/usr/bin/env node

import 'dotenv/config';
import { Command } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

import { loadConfig, writeExampleConfig } from './config';
import { analyzeBrandMentions } from './analyzer';
import { createTracker } from './trackers';
import { saveRun, loadRuns, loadRunsSince } from './storage';
import { generateReport } from './reporter';
import { QueryResult, RunSummary, TrackingRun } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function bar(value: number, max = 100, width = 10): string {
  const filled = Math.round((value / max) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

// ---------------------------------------------------------------------------
// CLI setup
// ---------------------------------------------------------------------------

const program = new Command();

program
  .name('ai-tracker')
  .description('Track AI visibility and share of voice for your brand')
  .version('1.0.0');

// ─── INIT ────────────────────────────────────────────────────────────────────

program
  .command('init')
  .description('Create a starter tracker.config.json in the current directory')
  .action(() => {
    const configPath = path.join(process.cwd(), 'tracker.config.json');
    if (fs.existsSync(configPath)) {
      console.log(chalk.yellow('tracker.config.json already exists. Delete it first to reinitialise.'));
      return;
    }
    writeExampleConfig();
    console.log(chalk.green('✓ Created tracker.config.json'));
    console.log(chalk.gray('  Edit the file with your brands, topics, and platforms, then run:'));
    console.log(chalk.cyan('  ai-tracker track'));
  });

// ─── TRACK ───────────────────────────────────────────────────────────────────

program
  .command('track')
  .description('Run a new AI visibility tracking session')
  .option('-p, --platforms <list>', 'Comma-separated platforms to query (e.g. claude,openai)')
  .option('-q, --queries <n>', 'Queries per topic (overrides config)')
  .option('--dry-run', 'Preview what would be queried without calling any API')
  .action(async (options) => {
    const config = loadConfig();

    if (options.platforms) {
      config.platforms = (options.platforms as string)
        .split(',')
        .map((p: string) => p.trim()) as Array<'claude' | 'openai'>;
    }

    const queriesPerTopic =
      options.queries != null
        ? parseInt(options.queries, 10)
        : (config.queriesPerTopic ?? 1);

    const delay = config.delayBetweenQueriesMs ?? 1000;

    console.log(chalk.bold('\n🤖  AI Visibility Tracker'));
    console.log(chalk.gray('─'.repeat(55)));
    console.log(`  Tracking:   ${chalk.cyan(config.brands.join(', '))}`);
    console.log(`  Topics:     ${chalk.yellow(String(config.topics.length))} topics`);
    console.log(`  Platforms:  ${chalk.magenta(config.platforms.join(', '))}`);
    console.log(`  Queries/topic: ${queriesPerTopic}`);
    console.log(chalk.gray('─'.repeat(55)));

    if (options.dryRun) {
      console.log(chalk.yellow('\n[DRY RUN] Would query:'));
      for (const platform of config.platforms) {
        for (const topic of config.topics) {
          for (let i = 0; i < queriesPerTopic; i++) {
            console.log(
              chalk.gray(
                `  [${platform}] "${topic.slice(0, 60)}${topic.length > 60 ? '…' : ''}" (${i + 1}/${queriesPerTopic})`
              )
            );
          }
        }
      }
      console.log(
        `\nTotal queries: ${config.platforms.length * config.topics.length * queriesPerTopic}`
      );
      return;
    }

    const runId = uuidv4();
    const results: QueryResult[] = [];
    const failedCount = { value: 0 };

    for (const platform of config.platforms) {
      let tracker;
      try {
        tracker = createTracker(platform);
      } catch (err) {
        console.log(chalk.red(`\n✗ Skipping ${platform}: ${(err as Error).message}`));
        continue;
      }

      console.log(chalk.bold(`\n  ▸ ${platform.toUpperCase()}`));

      for (const topic of config.topics) {
        for (let q = 0; q < queriesPerTopic; q++) {
          const suffix = queriesPerTopic > 1 ? chalk.gray(` (${q + 1}/${queriesPerTopic})`) : '';
          const label = `"${topic.slice(0, 55)}${topic.length > 55 ? '…' : ''}"${suffix}`;
          process.stdout.write(`    ${chalk.gray('→')} ${label} `);

          try {
            const response = await tracker.query(topic);
            const brandMentions = analyzeBrandMentions(response, config.brands);
            const mentionedBrands = brandMentions.map((m) => m.brand);

            const result: QueryResult = {
              id: uuidv4(),
              platform,
              topic,
              prompt: topic,
              response,
              responseLength: response.length,
              brandMentions,
              mentionedBrands,
              totalBrandMentions: brandMentions.reduce((sum, m) => sum + m.count, 0),
              timestamp: new Date().toISOString(),
              runId,
            };

            results.push(result);

            if (mentionedBrands.length > 0) {
              console.log(chalk.green(`✓ ${mentionedBrands.join(', ')}`));
            } else {
              console.log(chalk.gray('✓ (no tracked brands mentioned)'));
            }
          } catch (err) {
            console.log(chalk.red(`✗ ${(err as Error).message}`));
            failedCount.value++;
          }

          // Respect delay between requests
          if (q < queriesPerTopic - 1 || topic !== config.topics[config.topics.length - 1]) {
            await sleep(delay);
          }
        }
      }
    }

    // ── Build run summary ──────────────────────────────────────────────────
    const platformBreakdown: Record<string, number> = {};
    const brandMentionTotals: Record<string, number> = {};
    for (const brand of config.brands) brandMentionTotals[brand] = 0;

    for (const result of results) {
      platformBreakdown[result.platform] =
        (platformBreakdown[result.platform] ?? 0) + 1;
      for (const mention of result.brandMentions) {
        brandMentionTotals[mention.brand] =
          (brandMentionTotals[mention.brand] ?? 0) + mention.count;
      }
    }

    const summary: RunSummary = {
      totalQueries: results.length + failedCount.value,
      successfulQueries: results.length,
      failedQueries: failedCount.value,
      platformBreakdown,
      topicCount: config.topics.length,
      brandMentionTotals,
    };

    const run: TrackingRun = {
      id: runId,
      timestamp: new Date().toISOString(),
      config,
      results,
      summary,
    };

    const savedPath = saveRun(run);

    // ── Quick summary table ────────────────────────────────────────────────
    console.log(chalk.bold('\n📊  Quick Summary'));
    console.log(chalk.gray('─'.repeat(55)));
    console.log(
      `  Queries: ${chalk.green(String(results.length))} succeeded` +
        (failedCount.value > 0 ? chalk.red(` / ${failedCount.value} failed`) : '')
    );

    const grandTotal = Object.values(brandMentionTotals).reduce(
      (s, n) => s + n,
      0
    );

    if (grandTotal > 0) {
      const table = new Table({
        head: [
          chalk.white('Brand'),
          chalk.white('Mentions'),
          chalk.white('Visibility'),
          chalk.white('Share of Voice'),
        ],
        style: { head: [], border: [] },
        colWidths: [22, 12, 18, 18],
      });

      const sorted = [...config.brands].sort(
        (a, b) => brandMentionTotals[b] - brandMentionTotals[a]
      );

      for (const brand of sorted) {
        const mentions = brandMentionTotals[brand];
        const withBrand = results.filter((r) => r.mentionedBrands.includes(brand)).length;
        const visibility =
          results.length > 0
            ? Math.round((withBrand / results.length) * 100)
            : 0;
        const sov =
          grandTotal > 0 ? Math.round((mentions / grandTotal) * 100) : 0;

        const sovColor =
          sov >= 30 ? chalk.green : sov >= 10 ? chalk.yellow : chalk.red;

        table.push([
          brand,
          String(mentions),
          `${visibility}%  ${bar(visibility)}`,
          sovColor(`${sov}%`),
        ]);
      }

      console.log(table.toString());
    } else {
      console.log(chalk.yellow('  No tracked brands were mentioned in any response.'));
    }

    console.log(chalk.green(`\n  ✓ Saved → ${savedPath}`));
    console.log(chalk.gray('  Run `ai-tracker report` to see trends across multiple runs.\n'));
  });

// ─── REPORT ──────────────────────────────────────────────────────────────────

program
  .command('report')
  .description('Generate a Share of Voice / AI Visibility report')
  .option('-n, --runs <n>', 'Analyse the N most recent runs', '10')
  .option('-d, --days <n>', 'Analyse runs from the past N days')
  .option('--json', 'Output raw JSON instead of a formatted table')
  .option('-o, --output <file>', 'Save the report to a file')
  .action((options) => {
    const runs =
      options.days != null
        ? (() => {
            const since = new Date();
            since.setDate(since.getDate() - parseInt(options.days, 10));
            return loadRunsSince(since);
          })()
        : loadRuns(parseInt(options.runs, 10));

    if (runs.length === 0) {
      console.log(
        chalk.yellow('\nNo tracking runs found. Run `ai-tracker track` first.\n')
      );
      return;
    }

    const report = generateReport(runs);

    if (options.json) {
      const json = JSON.stringify(report, null, 2);
      if (options.output) {
        fs.writeFileSync(options.output, json);
        console.log(chalk.green(`Report saved to ${options.output}`));
      } else {
        console.log(json);
      }
      return;
    }

    // ── Header ─────────────────────────────────────────────────────────────
    console.log(chalk.bold('\n📊  AI Visibility & Share of Voice Report'));
    console.log(chalk.gray('─'.repeat(65)));
    console.log(
      `  Generated:  ${new Date(report.generatedAt).toLocaleString()}`
    );
    console.log(
      `  Period:     ${new Date(report.period.from).toLocaleDateString()} → ` +
        `${new Date(report.period.to).toLocaleDateString()}`
    );
    console.log(
      `  Runs:       ${report.runsAnalyzed}  │  Queries: ${report.totalQueries}`
    );
    console.log(`  Platforms:  ${report.platforms.join(', ')}`);

    // ── Brand rankings ──────────────────────────────────────────────────────
    console.log(chalk.bold('\n  🏆  Brand Rankings'));
    const rankTable = new Table({
      head: [
        chalk.white('#'),
        chalk.white('Brand'),
        chalk.white('Mentions'),
        chalk.white('AI Visibility'),
        chalk.white('Share of Voice'),
        chalk.white('Avg Position'),
      ],
      style: { head: [], border: [] },
      colWidths: [5, 20, 12, 22, 20, 16],
    });

    const medals = ['🥇', '🥈', '🥉'];

    report.brands.forEach((brand, idx) => {
      const rank = medals[idx] ?? String(idx + 1);
      const visColor =
        brand.visibilityRate >= 60
          ? chalk.green
          : brand.visibilityRate >= 30
          ? chalk.yellow
          : chalk.red;
      const sovColor =
        brand.shareOfVoice >= 30
          ? chalk.green
          : brand.shareOfVoice >= 10
          ? chalk.yellow
          : chalk.red;

      const posStr =
        brand.avgFirstPosition >= 0
          ? `${brand.avgFirstPosition}% in`
          : '—';

      rankTable.push([
        rank,
        chalk.bold(brand.brand),
        String(brand.totalMentions),
        visColor(`${brand.visibilityRate}%  ${bar(brand.visibilityRate)}`),
        sovColor(`${brand.shareOfVoice}%`),
        posStr,
      ]);
    });

    console.log(rankTable.toString());

    // ── Platform breakdown (only if >1 platform) ────────────────────────────
    if (report.platforms.length > 1) {
      console.log(chalk.bold('\n  📡  Platform Breakdown (Visibility Rate)'));
      for (const brand of report.brands) {
        console.log(`\n    ${chalk.cyan(brand.brand)}`);
        for (const [platform, stats] of Object.entries(brand.platformBreakdown)) {
          const visStr = `${stats.visibilityRate}%`;
          console.log(
            `      ${platform.padEnd(10)} ${bar(stats.visibilityRate)} ${visStr.padStart(5)}` +
              chalk.gray(` (${stats.mentions} mentions / ${stats.queries} queries)`)
          );
        }
      }
    }

    // ── Topic breakdown ─────────────────────────────────────────────────────
    console.log(chalk.bold('\n  📝  Top Brand per Topic'));
    const topicTable = new Table({
      head: [chalk.white('Topic'), chalk.white('Top Brand'), chalk.white('Visibility')],
      style: { head: [], border: [] },
      colWidths: [50, 20, 14],
    });

    for (const topic of report.topics) {
      const top = report.brands
        .map((b) => ({
          brand: b.brand,
          rate: b.topicBreakdown[topic]?.visibilityRate ?? 0,
        }))
        .sort((a, b) => b.rate - a.rate)[0];

      topicTable.push([
        topic.length > 48 ? topic.slice(0, 48) + '…' : topic,
        top?.brand ?? '—',
        top ? `${top.rate}%` : '—',
      ]);
    }

    console.log(topicTable.toString());

    if (options.output) {
      fs.writeFileSync(options.output, JSON.stringify(report, null, 2));
      console.log(chalk.green(`\n  Report also saved to ${options.output}`));
    }

    console.log('');
  });

// ─── LIST ────────────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List saved tracking runs')
  .option('-n, --runs <n>', 'Number of runs to show', '10')
  .action((options) => {
    const runs = loadRuns(parseInt(options.runs, 10));

    if (runs.length === 0) {
      console.log(chalk.yellow('\nNo tracking runs found.\n'));
      return;
    }

    console.log(chalk.bold('\n📋  Recent Tracking Runs'));
    const table = new Table({
      head: [
        chalk.white('Run ID'),
        chalk.white('Timestamp'),
        chalk.white('Platforms'),
        chalk.white('Queries'),
        chalk.white('Top Brand'),
      ],
      style: { head: [], border: [] },
      colWidths: [12, 22, 16, 10, 24],
    });

    for (const run of runs) {
      const top = Object.entries(run.summary.brandMentionTotals).sort(
        ([, a], [, b]) => b - a
      )[0];
      table.push([
        run.id.slice(0, 8),
        new Date(run.timestamp).toLocaleString(),
        run.config.platforms.join(', '),
        `${run.summary.successfulQueries}/${run.summary.totalQueries}`,
        top ? `${top[0]} (${top[1]})` : '—',
      ]);
    }

    console.log(table.toString());
    console.log('');
  });

// ─── Parse ───────────────────────────────────────────────────────────────────

program.parse(process.argv);
