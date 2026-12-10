const ARROW_MAPPING_OPTION_KEYS = new Set([
  'filter-callbacks',
  'operation-predefined-parameters',
  'operation-name-modifier',
]);

/**
 * Converts a parsed YAML configuration into command line arguments
 * @param config The parsed YAML configuration object
 * @returns Array of command line arguments
 */
export function parseConfigToArgs(config: Record<string, unknown>): string[] {
  const args: string[] = [];

  const isPrimitive = (val: unknown): val is string | number | boolean =>
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean';

  function flattenMapping(
    node: unknown,
    prefixKeys: string[],
    separator = ':',
    splitPrimitiveArrays = false
  ): string[] {
    const results: string[] = [];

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
      if (node.every((el) => isPrimitive(el))) {
        const primitives = node.filter(
          (el) => el !== null && el !== undefined
        ) as (string | number | boolean)[];
        if (splitPrimitiveArrays) {
          if (primitives.length === 0 && prefixKeys.length > 0) {
            results.push(`${prefixKeys.join(separator)}${separator}`);
          } else {
            for (const el of primitives) {
              results.push(
                `${prefixKeys.join(separator)}${separator}${el.toString()}`
              );
            }
          }
          return results;
        }

        const joined = primitives.map((el) => el.toString()).join(',');
        if (joined || (node.length === 0 && prefixKeys.length > 0)) {
          results.push(`${prefixKeys.join(separator)}${separator}${joined}`);
        }
        return results;
      }

      for (const el of node) {
        if (el == null) {
          continue;
        }
        results.push(
          ...flattenMapping(el, prefixKeys, separator, splitPrimitiveArrays)
        );
      }
      return results;
    }

    if (typeof node === 'object' && node !== null) {
      for (const [key, value] of Object.entries(node)) {
        results.push(
          ...flattenMapping(
            value,
            [...prefixKeys, key],
            separator,
            splitPrimitiveArrays
          )
        );
      }
      return results;
    }

    return results;
  }

  for (const [key, value] of Object.entries(config)) {
    const isArrowMappingOption = ARROW_MAPPING_OPTION_KEYS.has(key);
    const splitPrimitiveArrays = key === 'operation-name-modifier';
    const mappingSeparator = isArrowMappingOption ? ' => ' : ':';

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
      if (value.every((el) => isPrimitive(el))) {
        const primitives = value.filter(
          (el) => el !== null && el !== undefined
        ) as (string | number | boolean)[];
        args.push(`--${key}`, ...primitives.map((el) => el.toString()));
      } else {
        for (const el of value) {
          if (el == null) {
            continue;
          }
          if (typeof el === 'object') {
            const mappingPaths = flattenMapping(
              el,
              [],
              mappingSeparator,
              splitPrimitiveArrays
            );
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
          if (childValue.every((el) => isPrimitive(el))) {
            const primitives = childValue.filter(
              (el) => el !== null && el !== undefined
            ) as (string | number | boolean)[];
            if (isArrowMappingOption) {
              if (splitPrimitiveArrays) {
                if (primitives.length === 0) {
                  args.push(`--${key}`, `${childKey} => `);
                } else {
                  for (const el of primitives) {
                    args.push(`--${key}`, `${childKey} => ${el.toString()}`);
                  }
                }
              } else {
                const joined = primitives.map((el) => el.toString()).join(',');
                args.push(`--${key}`, `${childKey} => ${joined}`);
              }
            } else {
              const joined = primitives.map((el) => el.toString()).join(',');
              args.push(`--${key}`, childKey, joined);
            }
          } else {
            for (const el of childValue) {
              if (el == null) {
                continue;
              }
              if (typeof el === 'object') {
                const mappingPaths = flattenMapping(
                  el,
                  [childKey],
                  mappingSeparator,
                  splitPrimitiveArrays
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
              mappingSeparator,
              splitPrimitiveArrays
            );
            if (mappingPaths.length) {
              args.push(`--${key}`, ...mappingPaths);
            } else if (Object.keys(childValue).length === 0) {
              args.push(`--${key}`, `${childKey} => `);
            }
          } else {
            const mappingPaths = flattenMapping(childValue, []);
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
