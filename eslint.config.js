import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
    {
        ignores: ['dist/**', 'site-dist/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx}'],
        plugins: { react, 'react-hooks': reactHooks },
        languageOptions: {
            globals: { ...globals.browser },
        },
        settings: { react: { version: 'detect' } },
        rules: {
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/consistent-type-imports': 'error',

            'react/jsx-uses-vars': 'error',
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',

            'no-console': 'warn',
            'prefer-const': 'error',
            'no-var': 'error',
            'object-shorthand': 'error',
            eqeqeq: ['error', 'always'],
            curly: ['error', 'all'],
            'no-eval': 'error',
            'no-implied-eval': 'error',
            'no-new-func': 'error',
        },
    },
    {
        files: ['**/__tests__/**', '**/*.test.{ts,tsx}', 'src/setupTests.ts', 'tests/**'],
        languageOptions: {
            globals: { ...globals.browser, ...globals.jest, ...globals.node },
        },
        rules: {
            'no-console': 'off',
        },
    },
    {
        files: ['*.{js,mjs,cjs}', 'scripts/**/*.{js,mjs}', 'playwright.config.ts'],
        languageOptions: {
            globals: { ...globals.node },
        },
        rules: {
            'no-console': 'off',
            '@typescript-eslint/no-require-imports': 'off',
        },
    },
    {
        files: ['examples/**/*.{js,mjs}', 'site/**/*.js', 'tests/e2e/pages/**'],
        languageOptions: {
            globals: { ...globals.browser },
        },
    },
);
