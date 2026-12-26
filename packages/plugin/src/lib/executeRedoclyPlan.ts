import type { ParseOptions } from 'commander';
import type {
  CliPresenter,
  GenerationResult,
  TaskReporter,
} from './cliPresenter.js';
import type { RedoclyExecutionPlan } from './resolveRedoclyPlan.js';
import {
  formatCliError,
  isExpectedCliError,
  isSilentCommanderError,
  QraftCliError,
} from './cliErrors.js';
import { maybeEscapeShellArg } from './maybeEscapeShellArg.js';

export type RedoclyAPIRunner = (
  argv: string[],
  parseOptions: ParseOptions,
  task: TaskReporter
) => Promise<GenerationResult | undefined> | GenerationResult | undefined;

export type RedoclyAPIRunners = Partial<Record<string, RedoclyAPIRunner>>;

export interface ExecuteRedoclyPlanOptions {
  debug: boolean;
}

/**
 * Executes a resolved Redocly generation plan in single-API or parallel
 * multi-API mode, delegating all terminal presentation to `presenter`.
 *
 * @returns An array of per-API generation results in plan order.
 * @throws {QraftCliError} When one or more APIs fail to generate.
 */
export async function executeRedoclyPlan(
  plan: RedoclyExecutionPlan,
  runners: RedoclyAPIRunners,
  presenter: CliPresenter,
  options: ExecuteRedoclyPlanOptions
): Promise<Array<GenerationResult | undefined>> {
  const { debug } = options;

  if (plan.skippedApiNames.length > 0) {
    presenter.info(
      formatSkippedApisMessage(
        plan.skippedApiNames,
        plan.configKeysLabel,
        debug
      )
    );
  }

  const scheduledEntries = plan.entries.flatMap((entry) => {
    const runner: RedoclyAPIRunner | undefined = runners[entry.configKey];
    return runner ? [{ ...entry, runner }] : [];
  });

  if (scheduledEntries.length === 0) {
    return [];
  }

  if (scheduledEntries.length === 1) {
    const [entry] = scheduledEntries;

    if (debug) {
      presenter.info(formatDebugCommandDump(entry.apiName, entry.argv));
    }

    try {
      const result = await presenter.runSingle(
        { subtitle: `${plan.relativeConfigPath} → ${entry.apiName}` },
        (task) =>
          Promise.resolve(entry.runner(entry.argv, { from: 'user' }, task))
      );
      return [result];
    } catch (error) {
      if (isExpectedCliError(error)) {
        if (error.exitCode === 0) {
          return [];
        }

        if (isSilentCommanderError(error)) {
          throw error;
        }
      }

      const exitCode =
        isExpectedCliError(error) && error.exitCode > 0 ? error.exitCode : 1;

      throw new QraftCliError(
        `Failed to generate API client for "${entry.apiName}":\n${formatCliError(error, { debug })}`,
        {
          code: 'ERR_REDOCLY_GENERATION_FAILED',
          exitCode,
        }
      );
    }
  }

  const groupBarrier = createConfigKeyGroupBarrier(scheduledEntries);

  const { results, errors, durationMs } = await presenter.runBatch(
    scheduledEntries,
    async (item, task) => {
      if (groupBarrier) {
        await groupBarrier.waitForPreviousGroup(item.configKey);
      }

      try {
        if (debug) {
          task.info(formatDebugCommandDump(item.apiName, item.argv));
        }
        return await item.runner(item.argv, { from: 'user' }, task);
      } finally {
        groupBarrier?.markItemComplete(item.configKey);
      }
    }
  );

  if (errors.length > 0) {
    const exitCode = Math.max(
      1,
      ...errors.map(({ error }) =>
        isExpectedCliError(error) && error.exitCode > 0 ? error.exitCode : 1
      )
    );
    const succeededCount = results.filter(
      (result) => result !== undefined
    ).length;

    throw new QraftCliError(
      `Generated ${succeededCount} of ${scheduledEntries.length} APIs (${errors.length} failed, ${durationMs}ms)`,
      { code: 'ERR_REDOCLY_GENERATION_FAILED', exitCode }
    );
  }

  return results;
}

function createConfigKeyGroupBarrier(
  entries: ReadonlyArray<{ configKey: string }>
) {
  const groupByKey = new Map<
    string,
    {
      index: number;
      remaining: number;
      done: Promise<void>;
      resolve: () => void;
    }
  >();

  for (const entry of entries) {
    const existing = groupByKey.get(entry.configKey);
    if (existing) {
      existing.remaining += 1;
      continue;
    }

    let resolve!: () => void;
    const done = new Promise<void>((res) => {
      resolve = res;
    });

    groupByKey.set(entry.configKey, {
      index: groupByKey.size,
      remaining: 1,
      done,
      resolve,
    });
  }

  if (groupByKey.size <= 1) {
    return undefined;
  }

  const groups = Array.from(groupByKey.values());

  return {
    async waitForPreviousGroup(configKey: string): Promise<void> {
      const group = groupByKey.get(configKey);
      if (!group || group.index === 0) {
        return;
      }
      await groups[group.index - 1].done;
    },
    markItemComplete(configKey: string): void {
      const group = groupByKey.get(configKey);
      if (!group) {
        return;
      }
      group.remaining -= 1;
      if (group.remaining === 0) {
        group.resolve();
      }
    },
  };
}

function formatSkippedApisMessage(
  apiNames: readonly string[],
  configKeysLabel: string,
  debug: boolean
): string {
  const count = apiNames.length;
  const apiWord = count === 1 ? 'API' : 'APIs';

  if (debug) {
    return `Skipped ${count} ${apiWord} without ${configKeysLabel}: ${apiNames.join(', ')}`;
  }

  return `Skipped ${count} ${apiWord} without ${configKeysLabel} (use --debug to list)`;
}

function formatDebugCommandDump(
  apiName: string,
  argv: readonly string[]
): string {
  const [document = '', ...restArgv] = argv;
  const formattedArgs = restArgv
    .map((arg) => (arg.startsWith('--') ? arg : maybeEscapeShellArg(arg)))
    .join(' ');

  return `Generating API client for ${apiName} with the following parameters:\nbin ${document}${formattedArgs ? ` ${formattedArgs}` : ''}`;
}
