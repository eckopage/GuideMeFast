/** @type {import('jest').Config} */
module.exports = {
    testEnvironment: 'jsdom',
    transform: {
        '^.+\\.tsx?$': [
            'ts-jest',
            {
                tsconfig: {
                    target: 'ES2019',
                    module: 'CommonJS',
                    moduleResolution: 'node',
                    jsx: 'react-jsx',
                    esModuleInterop: true,
                    isolatedModules: true,
                },
            },
        ],
    },
    moduleNameMapper: {
        '\\.css$': '<rootDir>/src/__tests__/helpers/cssStub.ts',
    },
    setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
    testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
    collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/__tests__/**', '!src/**/*.d.ts', '!src/setupTests.ts'],
    coverageThreshold: {
        global: { statements: 80, branches: 70, functions: 80, lines: 80 },
    },
};
