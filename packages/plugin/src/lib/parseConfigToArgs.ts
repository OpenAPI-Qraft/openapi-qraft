const ARROW_MAPPING_OPTION_KEYS = new Set([
  'filter-callbacks',
  'operation-predefined-parameters',
  'operation-name-modifier',
]);

type MappingFormat = {
  separator: string;
  arrayMode: 'join' | 'split';
};

const DEFAULT_MAPPING_FORMAT: MappingFormat = {
  separator: ':',
  arrayMode: 'join',
};

/**
 * Converts a parsed YAML configuration into command line arguments
 * @param config The parsed YAML configuration object
 * @returns Array of command line arguments
 */
export function parseConfigToArgs(config: Record<string, unknown>): string[] {
  const args: string[] = [];

  for (const [key, value] of Object.entries(config)) {
    const isArrowMappingOption = ARROW_MAPPING_OPTION_KEYS.has(key);
    const mappingFormat: MappingFormat = {
      separator: isArrowMappingOption ? ' => ' : ':',
      arrayMode: key === 'operation-name-modifier' ? 'split' : 'join',
    };

    if (typeof value === 'string' || typeof value === 'number') {
      args.push(`--${key}`, value.toString());
    } else if (typeof value === 'boolean') {
      if (value) {
        args.push(`--${key}`);
      } else {
        args.push(`--${key}=false`);
      }
    } else if (value == null) {
      continue;
    } else if (Array.isArray(value)) {
      const nonNullValues = value.filter((el) => el != null);
      if (nonNullValues.every(isPrimitive)) {
        if (nonNullValues.length === 0 && value.length > 0) {
          continue;
        }
        args.push(`--${key}`, ...nonNullValues.map((el) => el.toString()));
      } else {
        for (const el of nonNullValues) {
          if (typeof el === 'object') {
            const mappingPaths = flattenMapping(el, [], mappingFormat);
            if (mappingPaths.length) {
              args.push(`--${key}`, ...mappingPaths);
            }
          } else if (isPrimitive(el)) {
            args.push(`--${key}`, el.toString());
          }
        }
      }
    } else if (typeof value === 'object') {
      for (const [childKey, childValue] of Object.entries(
        value as Record<string, unknown>
      )) {
        if (typeof childValue === 'string' || typeof childValue === 'number') {
          if (isArrowMappingOption) {
            args.push(`--${key}`, `${childKey} => ${childValue.toString()}`);
          } else {
            args.push(`--${key}`, childKey, childValue.toString());
          }
        } else if (typeof childValue === 'boolean') {
          if (childValue) {
            args.push(`--${key}`, childKey);
          }
        } else if (childValue == null) {
          continue;
        } else if (Array.isArray(childValue)) {
          const nonNullChildValues = childValue.filter((el) => el != null);
          if (nonNullChildValues.every(isPrimitive)) {
            if (nonNullChildValues.length === 0 && childValue.length > 0) {
              continue;
            }
            if (isArrowMappingOption) {
              if (mappingFormat.arrayMode === 'split') {
                if (nonNullChildValues.length === 0) {
                  args.push(`--${key}`, `${childKey} => `);
                } else {
                  for (const el of nonNullChildValues) {
                    args.push(`--${key}`, `${childKey} => ${el.toString()}`);
                  }
                }
              } else {
                const joined = nonNullChildValues
                  .map((el) => el.toString())
                  .join(',');
                args.push(`--${key}`, `${childKey} => ${joined}`);
              }
            } else {
              const joined = nonNullChildValues
                .map((el) => el.toString())
                .join(',');
              args.push(`--${key}`, childKey, joined);
            }
          } else {
            for (const el of nonNullChildValues) {
              if (typeof el === 'object') {
                const mappingPaths = flattenMapping(
                  el,
                  [childKey],
                  mappingFormat
                );
                if (mappingPaths.length) {
                  args.push(`--${key}`, ...mappingPaths);
                }
              } else if (isPrimitive(el)) {
                if (isArrowMappingOption) {
                  args.push(`--${key}`, `${childKey} => ${el.toString()}`);
                } else {
                  args.push(`--${key}`, childKey, el.toString());
                }
              }
            }
          }
        } else if (typeof childValue === 'object') {
          if (isArrowMappingOption) {
            const mappingPaths = flattenMapping(
              childValue,
              [childKey],
              mappingFormat
            );
            if (mappingPaths.length) {
              args.push(`--${key}`, ...mappingPaths);
            } else if (Object.keys(childValue).length === 0) {
              args.push(`--${key}`, `${childKey} => `);
            }
          } else {
            const mappingPaths = flattenMapping(
              childValue,
              [],
              DEFAULT_MAPPING_FORMAT
            );
            if (mappingPaths.length || Object.keys(childValue).length === 0) {
              args.push(`--${key}`, childKey, ...mappingPaths);
            }
          }
        }
      }
    }
  }

  return args;
}

function isPrimitive(val: unknown): val is string | number | boolean {
  return (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  );
}

function flattenMapping(
  node: unknown,
  prefixKeys: string[],
  format: MappingFormat
): string[] {
  const results: string[] = [];
  const { separator, arrayMode } = format;

  if (isPrimitive(node)) {
    if (typeof node === 'boolean') {
      if (node) {
        results.push(prefixKeys.join(separator));
      }
    } else {
      results.push(
        `${prefixKeys.join(separator)}${separator}${node.toString()}`
      );
    }
    return results;
  }

  if (Array.isArray(node)) {
    const nonNullElements = node.filter((el) => el != null);
    if (nonNullElements.every(isPrimitive)) {
      if (arrayMode === 'split') {
        if (nonNullElements.length === 0) {
          if (node.length === 0 && prefixKeys.length > 0) {
            results.push(`${prefixKeys.join(separator)}${separator}`);
          }
        } else {
          for (const el of nonNullElements) {
            results.push(
              `${prefixKeys.join(separator)}${separator}${el.toString()}`
            );
          }
        }
        return results;
      }

      const joined = nonNullElements.map((el) => el.toString()).join(',');
      if (joined || (node.length === 0 && prefixKeys.length > 0)) {
        results.push(`${prefixKeys.join(separator)}${separator}${joined}`);
      }
      return results;
    }

    for (const el of nonNullElements) {
      results.push(...flattenMapping(el, prefixKeys, format));
    }
    return results;
  }

  if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      results.push(...flattenMapping(value, [...prefixKeys, key], format));
    }
    return results;
  }

  return results;
}
