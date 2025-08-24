const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

/**
 * Comprehensive test runner for SF6 overlay project
 * Orchestrates the entire testing process including test execution and reporting
 * Server startup is handled by Playwright's webServer configuration
 */

class TestRunner {
  constructor(options = {}) {
    this.options = {
      serverPort: 3000,
      serverHost: 'localhost',
      outputDir: './test-results',
      reportsDir: './reports',
      screenshotsDir: './screenshots',
      verbose: false,
      ...options
    };
    
    this.server = null;
    this.testResults = {
      startTime: null,
      endTime: null,
      duration: 0,
      categories: {},
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0
      },
      artifacts: []
    };
  }

  /**
   * Run all test categories in sequence
   * @returns {Promise<Object>} Test results summary
   */
  async runAllTests() {
    console.log('🚀 Starting SF6 Overlay Test Suite');
    this.testResults.startTime = new Date();

    try {
      // Setup test environment
      await this.setupTestEnvironment();
      
      // Prepare test environment (server handled by Playwright)
      await this.prepareTestEnvironment();

      // Run test categories
      await this.runTestCategory('Basic Functionality', ['tests/drag-functionality.spec.js']);
      await this.runTestCategory('Visual Regression', ['tests/visual-regression.spec.js']);
      await this.runTestCategory('OBS Compatibility', ['tests/obs-compatibility.spec.js']);

      // Generate comprehensive reports
      await this.generateReports();

      // Performance analysis
      await this.generatePerformanceReport();

      console.log('✅ All tests completed successfully');
      
    } catch (error) {
      console.error('❌ Test execution failed:', error.message);
      throw error;
    } finally {
      // Clean up resources
      await this.cleanup();
      this.testResults.endTime = new Date();
      this.testResults.duration = this.testResults.endTime - this.testResults.startTime;
    }

    return this.testResults;
  }

  /**
   * Setup test environment and directories
   */
  async setupTestEnvironment() {
    console.log('📁 Setting up test environment...');
    
    // Create necessary directories
    const dirs = [
      this.options.outputDir,
      this.options.reportsDir,
      this.options.screenshotsDir,
      path.join(this.options.reportsDir, 'html'),
      path.join(this.options.reportsDir, 'json'),
      path.join(this.options.reportsDir, 'performance')
    ];

    for (const dir of dirs) {
      try {
        await fs.mkdir(dir, { recursive: true });
      } catch (error) {
        if (error.code !== 'EEXIST') {
          throw error;
        }
      }
    }

    // Clean previous test artifacts
    await this.cleanPreviousResults();
  }

  /**
   * Clean previous test results
   */
  async cleanPreviousResults() {
    try {
      const files = await fs.readdir(this.options.outputDir);
      for (const file of files) {
        await fs.unlink(path.join(this.options.outputDir, file));
      }
    } catch (error) {
      // Directory might not exist, ignore
    }
  }

  /**
   * Set up environment for tests (server is handled by Playwright webServer)
   */
  async prepareTestEnvironment() {
    console.log('🌐 Preparing test environment...');
    
    // Set BASE_URL if not already set
    if (!process.env.BASE_URL) {
      process.env.BASE_URL = `http://${this.options.serverHost}:${this.options.serverPort}`;
    }
    
    console.log(`📡 Using base URL: ${process.env.BASE_URL}`);
  }

  /**
   * Run a specific test category
   * @param {string} categoryName 
   * @param {string[]} testFiles 
   */
  async runTestCategory(categoryName, testFiles) {
    console.log(`\n🧪 Running ${categoryName} tests...`);
    
    const startTime = Date.now();
    const categoryResults = {
      name: categoryName,
      files: testFiles,
      startTime: new Date(),
      endTime: null,
      duration: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      output: '',
      artifacts: []
    };

    try {
      // Build Playwright command
      const playwrightArgs = [
        'npx', 'playwright', 'test',
        ...testFiles,
        `--output=${this.options.outputDir}`
      ];

      if (this.options.verbose) {
        playwrightArgs.push('--verbose');
      }

      // Execute tests
      const result = await this.executeCommand(playwrightArgs[0], playwrightArgs.slice(1));
      
      categoryResults.output = result.stdout + result.stderr;
      categoryResults.exitCode = result.exitCode;

      // Parse test results if JSON output is available
      await this.parseTestResults(categoryResults);

    } catch (error) {
      console.error(`❌ ${categoryName} tests failed:`, error.message);
      categoryResults.failed = 1;
      categoryResults.output = error.message;
    }

    categoryResults.endTime = new Date();
    categoryResults.duration = Date.now() - startTime;
    this.testResults.categories[categoryName] = categoryResults;

    // Update overall summary
    this.testResults.summary.total += categoryResults.passed + categoryResults.failed + categoryResults.skipped;
    this.testResults.summary.passed += categoryResults.passed;
    this.testResults.summary.failed += categoryResults.failed;
    this.testResults.summary.skipped += categoryResults.skipped;

    console.log(`✅ ${categoryName} completed: ${categoryResults.passed} passed, ${categoryResults.failed} failed`);
  }

  /**
   * Execute shell command and return result
   * @param {string} command 
   * @param {string[]} args 
   * @returns {Promise<Object>}
   */
  executeCommand(command, args) {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: true
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
        if (this.options.verbose) {
          console.log(data.toString());
        }
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
        if (this.options.verbose) {
          console.error(data.toString());
        }
      });

      child.on('close', (code) => {
        resolve({
          exitCode: code,
          stdout,
          stderr
        });
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  /**
   * Parse Playwright JSON test results from config output
   * @param {Object} categoryResults 
   */
  async parseTestResults(categoryResults) {
    try {
      // Look for JSON report from config
      const reportPath = path.join(this.options.reportsDir, 'test-results.json');
      
      // Check if report exists
      try {
        await fs.access(reportPath);
        const reportData = await fs.readFile(reportPath, 'utf8');
        const parsedReport = JSON.parse(reportData);

        // Extract test statistics
        if (parsedReport.stats) {
          categoryResults.passed = parsedReport.stats.passed || 0;
          categoryResults.failed = parsedReport.stats.failed || 0;
          categoryResults.skipped = parsedReport.stats.skipped || 0;
        }

        // Collect artifacts
        if (parsedReport.suites) {
          this.collectTestArtifacts(parsedReport.suites, categoryResults);
        }
      } catch (fileError) {
        // Report file might not exist yet, that's okay
        console.log('No JSON report found, parsing from output');
      }
    } catch (error) {
      console.warn('Could not parse test results:', error.message);
    }
  }

  /**
   * Collect test artifacts like screenshots and videos
   * @param {Array} suites 
   * @param {Object} categoryResults 
   */
  collectTestArtifacts(suites, categoryResults) {
    suites.forEach(suite => {
      if (suite.tests) {
        suite.tests.forEach(test => {
          if (test.results) {
            test.results.forEach(result => {
              if (result.attachments) {
                result.attachments.forEach(attachment => {
                  categoryResults.artifacts.push({
                    name: attachment.name,
                    path: attachment.path,
                    contentType: attachment.contentType,
                    testTitle: test.title
                  });
                });
              }
            });
          }
        });
      }

      // Recursively process nested suites
      if (suite.suites) {
        this.collectTestArtifacts(suite.suites, categoryResults);
      }
    });
  }

  /**
   * Generate comprehensive test reports
   */
  async generateReports() {
    console.log('📊 Generating comprehensive reports...');

    // Generate JSON summary report
    await this.generateJSONReport();
    
    // Generate HTML report
    await this.generateHTMLReport();
    
    // Generate markdown summary
    await this.generateMarkdownReport();
  }

  /**
   * Generate JSON report
   */
  async generateJSONReport() {
    const reportPath = path.join(this.options.reportsDir, 'json', 'test-summary.json');
    await fs.writeFile(reportPath, JSON.stringify(this.testResults, null, 2));
    console.log(`📄 JSON report saved: ${reportPath}`);
  }

  /**
   * Generate HTML report
   */
  async generateHTMLReport() {
    const htmlContent = this.generateHTMLContent();
    const reportPath = path.join(this.options.reportsDir, 'html', 'test-report.html');
    await fs.writeFile(reportPath, htmlContent);
    console.log(`🌐 HTML report saved: ${reportPath}`);
  }

  /**
   * Generate HTML content for the report
   * @returns {string}
   */
  generateHTMLContent() {
    const { summary, categories, startTime, endTime, duration } = this.testResults;
    
    return `
<!DOCTYPE html>
<html>
<head>
    <title>SF6 Overlay Test Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; }
        .header { text-align: center; margin-bottom: 30px; }
        .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .stat-card { background: #f8f9fa; padding: 20px; border-radius: 8px; text-align: center; }
        .stat-number { font-size: 2em; font-weight: bold; }
        .passed { color: #28a745; }
        .failed { color: #dc3545; }
        .skipped { color: #ffc107; }
        .category { margin-bottom: 30px; border: 1px solid #ddd; border-radius: 8px; overflow: hidden; }
        .category-header { background: #007bff; color: white; padding: 15px; }
        .category-content { padding: 20px; }
        .artifacts { margin-top: 15px; }
        .artifact { background: #e9ecef; padding: 10px; margin: 5px 0; border-radius: 4px; }
        pre { background: #f8f9fa; padding: 15px; border-radius: 4px; overflow-x: auto; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎮 SF6 Overlay Test Report</h1>
            <p>Generated on ${new Date().toLocaleString()}</p>
            <p>Duration: ${Math.round(duration / 1000)}s</p>
        </div>
        
        <div class="summary">
            <div class="stat-card">
                <div class="stat-number">${summary.total}</div>
                <div>Total Tests</div>
            </div>
            <div class="stat-card">
                <div class="stat-number passed">${summary.passed}</div>
                <div>Passed</div>
            </div>
            <div class="stat-card">
                <div class="stat-number failed">${summary.failed}</div>
                <div>Failed</div>
            </div>
            <div class="stat-card">
                <div class="stat-number skipped">${summary.skipped}</div>
                <div>Skipped</div>
            </div>
        </div>
        
        ${Object.values(categories).map(category => `
            <div class="category">
                <div class="category-header">
                    <h3>${category.name}</h3>
                    <small>Duration: ${Math.round(category.duration / 1000)}s</small>
                </div>
                <div class="category-content">
                    <p><strong>Files:</strong> ${category.files.join(', ')}</p>
                    <p><strong>Results:</strong> ${category.passed} passed, ${category.failed} failed, ${category.skipped} skipped</p>
                    
                    ${category.artifacts.length > 0 ? `
                        <div class="artifacts">
                            <h4>Artifacts:</h4>
                            ${category.artifacts.map(artifact => `
                                <div class="artifact">
                                    <strong>${artifact.name}</strong> - ${artifact.testTitle}<br>
                                    <small>${artifact.path}</small>
                                </div>
                            `).join('')}
                        </div>
                    ` : ''}
                    
                    ${category.output ? `
                        <details>
                            <summary>Test Output</summary>
                            <pre>${category.output}</pre>
                        </details>
                    ` : ''}
                </div>
            </div>
        `).join('')}
    </div>
</body>
</html>`;
  }

  /**
   * Generate markdown report
   */
  async generateMarkdownReport() {
    const { summary, categories, duration } = this.testResults;
    
    const markdown = `# SF6 Overlay Test Report

## Summary
- **Total Tests:** ${summary.total}
- **Passed:** ${summary.passed} ✅
- **Failed:** ${summary.failed} ❌
- **Skipped:** ${summary.skipped} ⏭️
- **Duration:** ${Math.round(duration / 1000)}s

## Test Categories

${Object.values(categories).map(category => `
### ${category.name}
- **Duration:** ${Math.round(category.duration / 1000)}s
- **Files:** ${category.files.join(', ')}
- **Results:** ${category.passed} passed, ${category.failed} failed, ${category.skipped} skipped

${category.artifacts.length > 0 ? `**Artifacts:** ${category.artifacts.length} files generated` : ''}
`).join('')}

---
*Report generated on ${new Date().toLocaleString()}*
`;

    const reportPath = path.join(this.options.reportsDir, 'README.md');
    await fs.writeFile(reportPath, markdown);
    console.log(`📝 Markdown report saved: ${reportPath}`);
  }

  /**
   * Generate performance analysis report
   */
  async generatePerformanceReport() {
    console.log('⚡ Generating performance analysis...');
    
    const performanceData = {
      testDuration: this.testResults.duration,
      categories: Object.values(this.testResults.categories).map(cat => ({
        name: cat.name,
        duration: cat.duration,
        testsPerSecond: (cat.passed + cat.failed) / (cat.duration / 1000)
      })),
      recommendations: []
    };

    // Generate performance recommendations
    performanceData.categories.forEach(category => {
      if (category.duration > 60000) { // Over 1 minute
        performanceData.recommendations.push(
          `Consider optimizing ${category.name} tests - duration exceeded 1 minute`
        );
      }
      if (category.testsPerSecond < 0.1) { // Less than 1 test per 10 seconds
        performanceData.recommendations.push(
          `${category.name} tests are running slowly - check for inefficient operations`
        );
      }
    });

    const reportPath = path.join(this.options.reportsDir, 'performance', 'analysis.json');
    await fs.writeFile(reportPath, JSON.stringify(performanceData, null, 2));
    console.log(`📈 Performance report saved: ${reportPath}`);
  }

  /**
   * Clean up resources
   */
  async cleanup() {
    console.log('🧹 Cleaning up resources...');
    
    // Archive old screenshots if needed
    await this.archiveArtifacts();
  }

  /**
   * Archive test artifacts
   */
  async archiveArtifacts() {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const archiveDir = path.join('archives', timestamp);
      
      // Move screenshots to archive if they exist
      try {
        await fs.access(this.options.screenshotsDir);
        await fs.mkdir(archiveDir, { recursive: true });
        await fs.rename(this.options.screenshotsDir, path.join(archiveDir, 'screenshots'));
        console.log(`📦 Screenshots archived to ${archiveDir}`);
      } catch (error) {
        // No screenshots to archive
      }
    } catch (error) {
      console.warn('Could not archive artifacts:', error.message);
    }
  }

  /**
   * Get exit code based on test results
   * @returns {number}
   */
  getExitCode() {
    return this.testResults.summary.failed > 0 ? 1 : 0;
  }
}

// CLI usage
if (require.main === module) {
  const args = process.argv.slice(2);
  const options = {
    verbose: args.includes('--verbose') || args.includes('-v'),
    serverPort: 3000
  };

  // Parse additional arguments
  const portIndex = args.indexOf('--port');
  if (portIndex !== -1 && args[portIndex + 1]) {
    options.serverPort = parseInt(args[portIndex + 1]);
  }

  const runner = new TestRunner(options);
  
  runner.runAllTests()
    .then((results) => {
      console.log('\n📋 Test Summary:');
      console.log(`Total: ${results.summary.total}`);
      console.log(`Passed: ${results.summary.passed}`);
      console.log(`Failed: ${results.summary.failed}`);
      console.log(`Duration: ${Math.round(results.duration / 1000)}s`);
      
      process.exit(runner.getExitCode());
    })
    .catch((error) => {
      console.error('\n💥 Test execution failed:', error);
      process.exit(1);
    });
}

module.exports = { TestRunner };
