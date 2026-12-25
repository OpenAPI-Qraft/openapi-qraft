import type { CliReporter } from './cliReporter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import type { OutputOptions } from './OutputOptions.js';
import { relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import c from 'ansi-colors';
import { Command, Option, ParseOptions } from 'commander';
import { configureQraftCommand } from './cliErrors.js';
import { createTerminalReporter } from './cliReporter.js';
import { writeGeneratorFiles } from './writeGeneratorFiles.js';

export interface QraftCommandOptions {
  defaultFileHeader?: string;
  reporter?: CliReporter;
  debug?: boolean;
  isMultiApi?: boolean;
}

export interface QraftCommandExecutionResult {
  filesWritten: number;
  outputDir: string;
  durationMs: number;
}

export class QraftCommand<
  TActionOptions extends QraftCommandActionOptions = QraftCommandActionOptions,
> extends Command {
  protected readonly cwd: URL;
  protected readonly debug: boolean;
  protected readonly isMultiApi: boolean;
  protected registeredPluginActions: QraftCommandActionCallback<TActionOptions>[] =
    [];

  private _reporter: CliReporter | undefined;
  private _lastResult: QraftCommandExecutionResult | undefined;

  constructor(name?: string, options?: QraftCommandOptions) {
    super(name);
    this.cwd = pathToFileURL(`${process.cwd()}/`);
    this._reporter = options?.reporter;
    this.debug = Boolean(options?.debug);
    this.isMultiApi = Boolean(options?.isMultiApi);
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

  protected get reporter(): CliReporter {
    this._reporter ??= createTerminalReporter();
    return this._reporter;
  }

  get lastResult(): QraftCommandExecutionResult | undefined {
    return this._lastResult;
  }

  action(callback: QraftCommandActionCallback<TActionOptions>): this {
    this.registerPluginAction(callback);
    return super.action(this.actionCallback.bind(this));
  }

  async actionCallback(...actionArgs: any[]): Promise<void> {
    const inputs = actionArgs.filter(
      (arg) => typeof arg === 'string'
    ) as string[];
    const args = actionArgs.find(
      (arg) => arg && typeof arg === 'object'
    ) as Record<string, any>;

    if (!args) throw new Error('Arguments object not found');

    const reporter = this.reporter;
    const commandStart = performance.now();

    if (!this.isMultiApi) {
      this.logVersion(inputs, args);
    }

    reporter.start('Initializing...');

    try {
      const actionOptions = await this.prepareActionOptions(inputs, args);
      let totalFilesWritten = 0;

      for (const pluginAction of this.registeredPluginActions) {
        reporter.start('Generating code...');

        const fileItems = await new Promise<GeneratorFile[]>(
          (resolve, reject) => {
            pluginAction(actionOptions, resolve).catch(reject);
          }
        );

        const itemsToWrite =
          this.registeredPluginActions.indexOf(pluginAction) === 0
            ? [
                { directory: actionOptions.output.dir, clean: false },
                ...fileItems,
              ]
            : fileItems;

        totalFilesWritten += await writeGeneratorFiles({
          fileItems: itemsToWrite,
          reporter,
        });
      }

      const durationMs = Math.round(performance.now() - commandStart);
      const relPath =
        relative(
          fileURLToPath(this.cwd),
          fileURLToPath(actionOptions.output.dir)
        ) || '.';

      this._lastResult = {
        filesWritten: totalFilesWritten,
        outputDir: relPath,
        durationMs,
      };

      if (!this.isMultiApi) {
        reporter.succeed(
          c.green(
            `Generated ${totalFilesWritten} ${totalFilesWritten === 1 ? 'file' : 'files'} in ${relPath}`
          ) + ` ${c.dim(`(${durationMs}ms)`)}`
        );
      } else {
        reporter.stop();
      }
    } catch (error) {
      reporter.stop();
      throw error;
    }
  }

  protected async prepareActionOptions(
    inputs: string[],
    args: Record<string, any>
  ): Promise<TActionOptions> {
    const outputDir = normalizeOutputDirPath(args.outputDir);

    return {
      inputs,
      args,
      reporter: this.reporter,
      output: {
        dir: outputDir,
        clean: args.clean,
      },
    } as TActionOptions;
  }

  protected registerPluginAction(
    callback: QraftCommandActionCallback<TActionOptions>
  ) {
    this.registeredPluginActions.push(callback);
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

  parseAsync(argv?: readonly string[], options?: ParseOptions): Promise<this> {
    return super.parseAsync(
      this.normalizeBooleanFalseArgs(argv, options),
      options
    );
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
      options?.from === 'user' ? 0 : options?.from === 'electron' ? 1 : 2;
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

  protected logVersion(inputs?: string[], args?: Record<string, any>) {
    const title = this.getVersionTitle();
    if (typeof args?.redocly === 'string' && inputs?.[0]) {
      this.reporter.info(
        `${c.bold(title)} ${c.dim(`(${args.redocly} → ${inputs[0]})`)}`
      );
      return;
    }

    this.reporter.info(c.bold(title));
  }

  protected findSimilarOption(option: { flags: string; mandatory: boolean }) {
    return findSimilarOption(option, this.options);
  }
}

export function normalizeOutputDirPath(outputDir: string): URL {
  return pathToFileURL(
    outputDir.endsWith(sep) ? outputDir : `${outputDir}${sep}`
  );
}

export interface QraftCommandActionOptions {
  inputs: string[];
  args: Record<string, any>;
  reporter: CliReporter;
  output: OutputOptions;
}

export type QraftCommandActionCallback<
  TActionOptions extends QraftCommandActionOptions = QraftCommandActionOptions,
> = (
  options: TActionOptions,
  resolve: (files: GeneratorFile[]) => void
) => Promise<void>;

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
