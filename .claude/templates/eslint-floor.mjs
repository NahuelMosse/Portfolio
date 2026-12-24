// The kit's lint floor for TypeScript and JavaScript. `kit lint-floor` runs it with `--no-inline-config` over the files a card
// changed, so neither the repo's eslint config nor a comment in the code can loosen it. A person edits this file, never the agent.
import tseslint from 'typescript-eslint';
import { readability } from './eslint-readability.mjs';

const JS_FILES = ['**/*.{js,mjs,cjs}'];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', '**/.claude/**', '**/.validation/**'] },
  ...tseslint.configs.strictTypeChecked,
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: process.cwd() } } },
  { files: JS_FILES, ...tseslint.configs.disableTypeChecked },
  {
    rules: {
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true }],
      'no-empty': 'error',
    },
  },
  { files: ['**/*.{ts,tsx,mts,cts}'], rules: { '@typescript-eslint/switch-exhaustiveness-check': 'error' } },
  ...readability,
);
