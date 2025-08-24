// @ts-check
const { defineConfig, devices } = require('@playwright/test');

/**
 * @see https://playwright.dev/docs/test-configuration
 */
module.exports = defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 1,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: [
    ['html', { outputFolder: 'reports/html' }],
    ['json', { outputFile: 'reports/test-results.json' }],
    ['list']
  ],
  
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
    
    /* Take screenshot on failure */
    screenshot: 'only-on-failure',
    
    /* Record video on failure */
    video: 'retain-on-failure',
    
    /* Global test timeout */
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },

  /* Configure global test timeout */
  timeout: 30000,
  expect: {
    /* Global expect timeout */
    timeout: 10000,
    /* Visual regression testing threshold */
    threshold: 0.2,
    /* Screenshot comparison settings */
    toHaveScreenshot: {
      threshold: 0.2,
      mode: 'rgb',
      maxDiffPixels: 100
    },
    toMatchSnapshot: {
      threshold: 0.2,
      maxDiffPixels: 100
    }
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { 
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 }
      },
      testIgnore: '**/visual-regression.spec.js'
    },

    {
      name: 'firefox',
      use: { 
        ...devices['Desktop Firefox'],
        viewport: { width: 1920, height: 1080 }
      },
      testIgnore: '**/visual-regression.spec.js'
    },

    {
      name: 'webkit',
      use: { 
        ...devices['Desktop Safari'],
        viewport: { width: 1920, height: 1080 }
      },
      testIgnore: '**/visual-regression.spec.js'
    },

    /* OBS Browser Source Simulation */
    {
      name: 'obs-1920x1080',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) obs-studio/29.1.3 Chrome/103.0.5060.134 Safari/537.36',
        extraHTTPHeaders: {
          'X-OBS-Browser-Source': 'true'
        }
      },
      testIgnore: '**/visual-regression.spec.js'
    },

    {
      name: 'obs-1280x720',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) obs-studio/29.1.3 Chrome/103.0.5060.134 Safari/537.36',
        extraHTTPHeaders: {
          'X-OBS-Browser-Source': 'true'
        }
      },
      testIgnore: '**/visual-regression.spec.js'
    },

    /* Visual regression specific project */
    {
      name: 'visual-regression',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        /* Disable animations for consistent screenshots */
        reducedMotion: 'reduce'
      },
      testMatch: '**/visual-regression.spec.js'
    }
  ],



  /* Output directories */
  outputDir: 'test-results/',
  
  /* Configure web server for local testing */
  webServer: {
    command: 'node test-server.js',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 120000
  }
});
