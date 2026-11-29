import type { Scope } from '@babel/traverse';
import type * as t from '@babel/types';
import type {
  QraftModuleAccessOptions,
  QraftModuleAccessTraceEntry,
  QraftResolver,
} from '../resolvers/common.js';

export type FilterPattern = string | RegExp | Array<string | RegExp>;

export type FactoryCallbacksShape = 'all' | 'partial' | 'none';

export type ModuleExportTarget = {
  exportName: string;
  moduleSpecifier: string;
  callbacks?: FactoryCallbacksShape;
};

export type ReactContextTarget = {
  exportName: string;
  moduleSpecifier?: string;
  importExtension?: string;
};

export type ServicesTarget = {
  moduleSpecifierBase?: string;
  directory?: string;
  fileNamePostfix?: string;
  importExtension?: string;
};

export type OptionsFactoryTarget = {
  exportName: string;
  moduleSpecifier: string;
  importExtension?: string;
};

export type ServicesConfig = {
  moduleSpecifierBase: string;
  directory: string;
  fileNamePostfix: string;
  importExtension: string;
};

export type QraftClientFactoryEntrypointConfig = {
  kind: 'clientFactory';
  factory: ModuleExportTarget;
  services?: ServicesTarget;
  reactContext?: ReactContextTarget;
};

export type QraftPrecreatedClientEntrypointConfig = {
  kind: 'precreatedClient';
  client: ModuleExportTarget;
  factory: ModuleExportTarget;
  optionsFactory: OptionsFactoryTarget;
  services?: ServicesTarget;
};

export type QraftEntrypointConfig =
  | QraftClientFactoryEntrypointConfig
  | QraftPrecreatedClientEntrypointConfig;

export type DiagnosticsLevel = 'error' | 'warn' | 'off';

export type ImportTarget = {
  exportName: string;
  moduleSpecifier: string;
  importExtension?: string;
};

export type ReactContextConfig = {
  exportName: string;
  moduleSpecifier: string;
  importExtension: string;
};

export type RuntimeArgument = t.Expression | t.SpreadElement;

export type RuntimeInput =
  | { kind: 'none' }
  | { kind: 'context'; context: ReactContextConfig }
  | { kind: 'optionsExpression'; expression: RuntimeArgument }
  | { kind: 'callbacksOrOptionsExpression'; expression: RuntimeArgument }
  | { kind: 'optionsFactoryCall'; target: ImportTarget };

export type GeneratedFactoryEntrypoint = {
  kind: 'generatedFactory';
  key: string;
  factory: ImportTarget;
  services: ServicesConfig;
  reactContext: ReactContextConfig | null;
  factoryCallbacks: FactoryCallbacksShape;
};

export type PrecreatedClientEntrypoint = {
  kind: 'precreatedClient';
  key: string;
  client: ImportTarget;
  factory: ImportTarget;
  optionsFactory: ImportTarget;
  services: ServicesConfig;
};

export type ClientEntrypoint =
  | GeneratedFactoryEntrypoint
  | PrecreatedClientEntrypoint;

export type DiagnosticLayer =
  | 'gate'
  | 'entrypoint'
  | 'generated-metadata'
  | 'usage-collection';

export type DiagnosticReason = {
  layer: DiagnosticLayer;
  code: string;
  message: string;
  entrypointKey?: string;
  moduleAccessTrace?: QraftModuleAccessTraceEntry[];
};

export type QraftTreeShakeOptions = {
  entrypoints?: QraftEntrypointConfig[];
  resolve?: QraftResolver;
  /**
   * Advanced source-provider override. Normal bundler integrations provide
   * this automatically; use it only for virtual modules or custom
   * filesystems/source providers.
   */
  moduleAccess?: QraftModuleAccessOptions;
  include?: FilterPattern;
  exclude?: FilterPattern;
  diagnostics?: DiagnosticsLevel;
};

export type GeneratedClientInfo = {
  importerId: string;
  clientFile: string;
  servicesModuleSpecifierBase: string;
  servicesDir: string;
  servicesFileNamePostfix: string;
  servicesImportExtension: string;
  contextImportPath: string | null;
  contextName: string | null;
};

export type GeneratedClientMetadata = {
  entrypoint: ClientEntrypoint;
  factoryFile: string;
  factoryLoadId: string;
};

export type GeneratedMetadataResult = {
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>;
  reasons: DiagnosticReason[];
};

export type OperationImportInfo = {
  importPath: string;
  operationName: string;
  localName: string;
};

type EntrypointKeyCompatibility = Record<
  'entrypointKey',
  ClientEntrypoint['key']
>;

type GeneratedFactoryEntrypointKeyCompatibility = Record<
  'entrypointKey',
  GeneratedFactoryEntrypoint['key']
>;

export type ClientBinding = EntrypointKeyCompatibility & {
  bindingId: number;
  name: string;
  clientSourceKey: string;
  createImportPath: string;
  createImportLoadId: string;
  entrypoint: ClientEntrypoint;
  bindingNode: t.Node;
  declarationScope: Scope;
  runtimeInput: RuntimeInput;
  localInitPath?: import('@babel/traverse').NodePath<t.VariableDeclarator>;
  mode:
    | { type: 'none' }
    | { type: 'context' }
    | { type: 'options'; optionsExpression: RuntimeArgument }
    | {
        type: 'callbacksOrOptions';
        callbacksOrOptionsExpression: RuntimeArgument;
      }
    | {
        type: 'precreated';
        optionsImportPath: string;
        optionsExportName: string;
      };
};

export type WrapperHelperNames = {
  callbacksFunctionName: string;
  clientFunctionName: string;
};

export type OperationGroupRecord = {
  localClientName: string;
  wrapperHelperNames?: WrapperHelperNames;
  usageScopes: Scope[];
  usages: OperationUsage[];
};

export type OperationUsage = {
  client: ClientBinding;
  serviceName: string;
  operationName: string;
  callbackName: string;
  callbackLocalName: string;
  localClientName: string;
  wrapperHelperNames?: WrapperHelperNames;
  operationImport: OperationImportInfo;
  scopeKey: string;
};

export type InlineCallbackImportRequest = {
  createImportPath: string;
  createImportLoadId: string;
  entrypoint: GeneratedFactoryEntrypoint;
  runtimeInput:
    | { kind: 'none' }
    | { kind: 'optionsExpression'; expression: RuntimeArgument }
    | { kind: 'callbacksOrOptionsExpression'; expression: RuntimeArgument };
  serviceName: string;
  operationName: string;
  callbackName: string;
  callbackLocalName: string;
  operationImport: OperationImportInfo;
  wrapperHelperNames?: WrapperHelperNames;
  kind: 'callback';
};

export type InlineSchemaImportRequest = {
  createImportPath: string;
  serviceName: string;
  operationName: string;
  callbackName: 'schema';
  callbackLocalName: 'schema';
  operationImport: OperationImportInfo;
  kind: 'schema';
};

export type InlineImportRequest =
  | InlineCallbackImportRequest
  | InlineSchemaImportRequest;

export type SchemaUsage = {
  client: ClientBinding | null;
  sourceKey: string;
  serviceName: string;
  operationName: string;
  operationImport: OperationImportInfo;
  scopeKey: string;
};

export type CreateImportEntry = GeneratedFactoryEntrypointKeyCompatibility & {
  sourceSpecifier: string;
  factoryFile: string;
  factoryLoadId: string;
  entrypoint: GeneratedFactoryEntrypoint;
  bindingNode: t.Identifier;
};

export type RuntimeLocalNames = {
  api: string;
  react: string;
};

export type WrapperRuntimeKind = 'api' | 'react';

export type WrapperHelperDeclaration = {
  key: string;
  runtimeKind: WrapperRuntimeKind;
  callbacksFunctionName: string;
  callbacksTypeName: string;
  clientFunctionName: string;
  operationLocalName: string;
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>;
  context: {
    importPath: string;
    importName: string;
    localName: string | null;
  } | null;
};

export type TransformState = {
  ast: t.File;
  clients: ClientBinding[];
  namedUsages: OperationUsage[];
  inlineUsages: InlineImportRequest[];
  schemaUsages: SchemaUsage[];
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>;
  runtimeLocalNames: RuntimeLocalNames;
  createImports: Map<string, CreateImportEntry>;
};
