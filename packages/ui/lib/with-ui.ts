import sharedConfig from '@extension/tailwindcss-config';
import deepmerge from 'deepmerge';
import type { Config } from 'tailwindcss';

export const withUI = (tailwindConfig: Config): Config =>
  deepmerge(deepmerge(tailwindConfig, sharedConfig as Config), {
    content: [],
  });
