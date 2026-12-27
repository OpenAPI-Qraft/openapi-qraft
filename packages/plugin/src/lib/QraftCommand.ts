import type {
  GenerationResult,
  PluginReporter,
  TaskReporter,
} from './cliPresenter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import type { OutputOptions } from './OutputOptions.js';
import { relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { Command, Option, ParseOptions } from 'commander';
import { configureQraftCommand } from './cliErrors.js';
import { createNoopTaskReporter } from './cliPresenter.js';
import {
  validateUniqueGeneratorFilePaths,
  writeGeneratorFiles,
} from './writeGeneratorFiles.js';

export interface QraftCommandOptions {
  defaultFileHeader?: string;
}

export interface RegisteredPluginAction<
  TActionOptions extends QraftCommandActionOptions = QraftCommandActionOptions,
> {
  name: string;
  callback: QraftCommandActionCallback<TActionOptions>;
}

export class QraftCommand<
  TActionOptions extends QraftCommandActionOptions = QraftCommandActionOptions,
> extends Command {
  protected readonly cwd: URL;
  protected registeredPluginActions: RegisteredPluginAction<TActionOptions>[] =
    [];

  constructor(name?: string, options?: QraftCommandOptions) {
    super(name);
    this.cwd = pathToFileURL(`${process.cwd()}/`);
    configureQraftCommand(this);

    this.option(
      '-o, --output-dir <path>',
      'Output directory for generated files'
    )
      .addOption(
        new Option(
          '-c, --clean',
          'Clean output directory before generating files'
        )
      )
      .addOption(
        new Option(
          '--file-header <string>',
          'Header to be added to the generated file (eg: /* eslint-disable */)'
        ).default(options?.defaultFileHeader ?? '')
      )
      .option(
        '--debug',
        'Show verbose output and full stack traces for errors'
      );
  }

  action(
    name: string,
    callback: QraftCommandActionCallback<TActionOptions>
  ): this;
  action(callback: QraftCommandActionCallback<TActionOptions>): this;
  /** @internal */
  action(fn: (this: this, ...args: any[]) => void | Promise<void>): this;
  action(
    nameOrCallback:
      | string
      | QraftCommandActionCallback<TActionOptions>
      | ((this: this, ...args: any[]) => void | Promise<void>),
    maybeCallback?: QraftCommandActionCallback<TActionOptions>
  ): this {
    if (typeof nameOrCallback === 'string') {
      if (!maybeCallback) {
        throw new Error('Action callback is required');
      }
      this.registerPluginAction(nameOrCallback, maybeCallback);
    } else {
      this.registerPluginAction(
        'plugin',
        nameOrCallback as QraftCommandActionCallback<TActionOptions>
      );
    }
    return this;
  }

  /**
   * Parses `argv`, executes all registered plugins with the provided `task`
   * reporter, writes generated files to disk, and returns the generation summary.
   *
   * @returns The generation summary, or `undefined` when no generation ran.
   */
  async execute(
    argv: readonly string[],
    parseOptions: ParseOptions | undefined,
    task: TaskReporter
  ): Promise<GenerationResult | undefined> {
    const { result } = await this.parseWithTask(argv, parseOptions, task);
    return result;
  }

  protected async executeAction(
    actionArgs: unknown[],
    task: TaskReporter
  ): Promise<GenerationResult | undefined> {
    const inputs = actionArgs.filter(
      (arg): arg is string => typeof arg === 'string'
    );
    const args = actionArgs.find((arg): arg is Record<string, any> =>
      Boolean(arg && typeof arg === 'object')
    );

    if (!args) throw new Error('Arguments object not found');

    const commandStart = performance.now();

    task.begin(this.getVersionTitle());

    const actionOptions = await this.prepareActionOptions(inputs, args, task);
    const generatedPlugins: {
      name: string;
      itemsToWrite: GeneratorFile[];
      generateDurationMs: number;
    }[] = [];

    for (let i = 0; i < this.registeredPluginActions.length; i += 1) {
      const { name, callback } = this.registeredPluginActions[i];
      const pluginStart = performance.now();

      task.step('Generating code...');

      const fileItems = await callback(actionOptions);

      const itemsToWrite =
        i === 0
          ? [
              { directory: actionOptions.output.dir, clean: false },
              ...fileItems,
            ]
          : fileItems;

      generatedPlugins.push({
        name,
        itemsToWrite,
        generateDurationMs: performance.now() - pluginStart,
      });
    }

    validateUniqueGeneratorFilePaths(
      generatedPlugins.flatMap(({ itemsToWrite }) => itemsToWrite)
    );

    let totalFilesWritten = 0;

    for (const { name, itemsToWrite, generateDurationMs } of generatedPlugins) {
      const writeStart = performance.now();
      const writtenCount = await writeGeneratorFiles({
        fileItems: itemsToWrite,
        reporter: task,
      });
      const writeDurationMs = performance.now() - writeStart;

      totalFilesWritten += writtenCount;
      task.pluginDone({
        name,
        filesCount: writtenCount,
        durationMs: Math.round(generateDurationMs + writeDurationMs),
      });
    }

    const durationMs = Math.round(performance.now() - commandStart);
    const relPath =
      relative(
        fileURLToPath(this.cwd),
        fileURLToPath(actionOptions.output.dir)
      ) || '.';

    return {
      filesWritten: totalFilesWritten,
      outputDir: relPath,
      durationMs,
    };
  }

  protected async prepareActionOptions(
    inputs: string[],
    args: Record<string, any>,
    task: TaskReporter
  ): Promise<TActionOptions> {
    const outputDir = normalizeOutputDirPath(args.outputDir);

    const baseOptions: QraftCommandActionOptions = {
      inputs,
      args,
      reporter: task,
      output: {
        dir: outputDir,
        clean: args.clean,
      },
    };

    return baseOptions as TActionOptions;
  }

  protected registerPluginAction(
    name: string,
    callback: QraftCommandActionCallback<TActionOptions>
  ) {
    this.registeredPluginActions.push({ name, callback });
    if (this.registeredPluginActions.length === 1) {
      this.installDefaultAction();
    }
  }

  private installDefaultAction(): void {
    super.action(async (...actionArgs: unknown[]) => {
      await this.executeAction(actionArgs, createNoopTaskReporter());
    });
  }

  option(
    flags: string,
    description?: string,
    defaultValue?: string | boolean | string[]
  ): this;
  option<T>(
    flags: string,
    description: string,
    parseArg: (value: string, previous: T) => T,
    defaultValue?: T
  ): this;
  /** @deprecated since v7, instead use choices or a custom function */
  option(
    flags: string,
    description: string,
    regexp: RegExp,
    defaultValue?: string | boolean | string[]
  ): this;
  option<T>(
    flags: string,
    description?: string,
    parseArg?:
      | ((value: string, previous: T) => T)
      | string
      | boolean
      | string[]
      | RegExp,
    defaultValue?: T
  ): this {
    if (
      this.findSimilarOption({
        flags,
        mandatory: false,
      })
    ) {
      return this;
    }

    return super.option(
      flags,
      // @ts-expect-error - Issues with overloading
      description,
      parseArg,
      defaultValue
    );
  }

  requiredOption(
    flags: string,
    description?: string,
    defaultValue?: string | boolean | string[]
  ): this;
  requiredOption<T>(
    flags: string,
    description: string,
    parseArg: (value: string, previous: T) => T,
    defaultValue?: T
  ): this;
  /** @deprecated since v7, instead use choices or a custom function */
  requiredOption(
    flags: string,
    description: string,
    regexp: RegExp,
    defaultValue?: string | boolean | string[]
  ): this;
  requiredOption<T>(
    flags: string,
    description?: string,
    regexpOrDefaultValue?:
      | string
      | boolean
      | string[]
      | RegExp
      | ((value: string, previous: T) => T),
    defaultValue?: string | boolean | string[]
  ): this {
    if (
      this.findSimilarOption({
        flags,
        mandatory: true,
      })
    ) {
      return this;
    }

    return super.requiredOption(
      flags,
      // @ts-expect-error - Issues with overloading
      description,
      regexpOrDefaultValue,
      defaultValue
    );
  }

  addOption(option: Option): this {
    if (
      this.findSimilarOption({
        flags: option.flags,
        mandatory: option.mandatory,
      })
    ) {
      return this;
    }

    return super.addOption(option);
  }

  async parseAsync(
    argv?: readonly string[],
    options?: ParseOptions
  ): Promise<this> {
    await this.parseWithTask(argv, options, createNoopTaskReporter());
    return this;
  }

  private async parseWithTask(
    argv: readonly string[] | undefined,
    parseOptions: ParseOptions | undefined,
    task: TaskReporter
  ): Promise<{ result: GenerationResult | undefined }> {
    const normalizedArgv = this.normalizeBooleanFalseArgs(argv, parseOptions);

    if (this.registeredPluginActions.length === 0) {
      await super.parseAsync(normalizedArgv, parseOptions);
      return { result: undefined };
    }

    let result: GenerationResult | undefined;

    super.action(async (...actionArgs: unknown[]) => {
      result = await this.executeAction(actionArgs, task);
    });

    try {
      await super.parseAsync(normalizedArgv, parseOptions);
    } finally {
      this.installDefaultAction();
    }

    return { result };
  }

  parse(argv?: readonly string[], options?: ParseOptions): this {
    return super.parse(this.normalizeBooleanFalseArgs(argv, options), options);
  }

  protected normalizeBooleanFalseArgs(
    argv?: readonly string[],
    options?: ParseOptions
  ): readonly string[] | undefined {
    if (!argv) return argv;

    const startIndex =
      options?.from === 'user'
        ? 0
        : options?.from === 'electron'
          ? (process as NodeJS.Process & { defaultApp?: boolean }).defaultApp
            ? 2
            : 1
          : 2;
    const normalized: string[] = [];
    let afterTerminator = false;
    let expectingRequiredArg = false;

    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];

      if (i < startIndex || afterTerminator) {
        normalized.push(arg);
        continue;
      }

      if (expectingRequiredArg) {
        normalized.push(arg);
        expectingRequiredArg = false;
        continue;
      }

      if (arg === '--') {
        afterTerminator = true;
        normalized.push(arg);
        continue;
      }

      if (arg.startsWith('--') && arg.endsWith('=false')) {
        const longFlag = arg.slice(0, -'=false'.length);
        const matchedOption = this.options.find(
          (option) => option.long === longFlag
        );

        // Strip `=false` emitted from Redocly YAML for plain boolean toggles, optional variadic options, and non-boolean choice options.
        if (
          matchedOption &&
          !matchedOption.required &&
          (!matchedOption.optional ||
            matchedOption.variadic ||
            (matchedOption.argChoices !== undefined &&
              !matchedOption.argChoices.includes('false')))
        ) {
          continue;
        }
      }

      if (arg.startsWith('-') && !arg.includes('=')) {
        const matchedOption = this.options.find(
          (option) => option.long === arg || option.short === arg
        );

        if (matchedOption?.required && !matchedOption.variadic) {
          expectingRequiredArg = true;
        }
      }

      normalized.push(arg);
    }

    return normalized;
  }

  protected getVersionTitle(): string {
    return 'Qraft';
  }

  protected findSimilarOption(option: { flags: string; mandatory: boolean }) {
    return findSimilarOption(option, this.options);
  }
}

export function normalizeOutputDirPath(outputDir: string): URL {
  const resolvedOutputDir = outputDir || '.';
  return pathToFileURL(
    resolvedOutputDir.endsWith(sep)
      ? resolvedOutputDir
      : `${resolvedOutputDir}${sep}`
  );
}

export interface QraftCommandActionOptions {
  inputs: string[];
  args: Record<string, any>;
  reporter: PluginReporter;
  output: OutputOptions;
}

export type QraftCommandActionCallback<
  TActionOptions extends QraftCommandActionOptions = QraftCommandActionOptions,
> = (options: TActionOptions) => Promise<GeneratorFile[]> | GeneratorFile[];

function findSimilarOption(
  {
    flags,
    mandatory,
  }: {
    flags: string;
    mandatory: boolean;
  },
  options: readonly Option[]
) {
  const newOptionParsedFlags = splitOptionFlags(flags);
  const optional = flags.includes('[');
  const required = flags.includes('<');
  const variadic = /\w\.\.\.[>\]]$/.test(flags);

  return options.find((existingOption) => {
    const existingOptionParsedFlags = splitOptionFlags(existingOption.flags);

    if (
      !(
        (existingOptionParsedFlags.longFlag !== undefined &&
          existingOptionParsedFlags.longFlag ===
            newOptionParsedFlags.longFlag) ||
        (existingOptionParsedFlags.shortFlag !== undefined &&
          existingOptionParsedFlags.shortFlag ===
            newOptionParsedFlags.shortFlag)
      )
    ) {
      return false;
    }

    if (
      existingOptionParsedFlags.longFlag !== undefined &&
      newOptionParsedFlags.longFlag !== undefined &&
      existingOptionParsedFlags.longFlag !== newOptionParsedFlags.longFlag
    ) {
      throw new Error(
        `Long flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}"`
      );
    }

    if (
      existingOptionParsedFlags.shortFlag !== undefined &&
      newOptionParsedFlags.shortFlag !== undefined &&
      existingOptionParsedFlags.shortFlag !== newOptionParsedFlags.shortFlag
    ) {
      throw new Error(
        `Short flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}"`
      );
    }

    if (required !== existingOption.required) {
      throw new Error(
        `Flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}" but with different required status`
      );
    }

    if (optional !== existingOption.optional) {
      throw new Error(
        `Flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}" but with different optional status`
      );
    }

    if (mandatory !== existingOption.mandatory) {
      throw new Error(
        `Flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}" but with different mandatory status`
      );
    }

    if (variadic !== existingOption.variadic) {
      throw new Error(
        `Flag ${flags} already exists in the option list with flags: "${existingOption.flags}" and description: "${existingOption.description}" but with different variadic status`
      );
    }

    return existingOption;
  });
}

export function splitOptionFlags(flags: string) {
  let shortFlag;
  let longFlag;

  const flagParts = flags.split(/[ |,]+/);

  if (flagParts.length > 1 && !/^[[<]/.test(flagParts[1]))
    shortFlag = flagParts.shift();

  longFlag = flagParts.shift();

  if (!shortFlag && /^-[^-]$/.test(longFlag ?? '')) {
    shortFlag = longFlag;
    longFlag = undefined;
  }

  return { shortFlag, longFlag };
}
