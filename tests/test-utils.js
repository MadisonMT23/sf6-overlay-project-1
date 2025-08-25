const { expect } = require('@playwright/test');

/**
 * Test utilities for SF6 overlay testing
 * Provides helper functions for common testing operations
 */

/**
 * Page Setup Utilities
 */

/**
 * Navigate to overlay and wait for initialization
 * @param {import('@playwright/test').Page} page 
 */
async function setupOverlayPage(page) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.waitForSelector('.overlay-container', { timeout: 10000 });
}

/**
 * Wait for all managers to be initialized
 * @param {import('@playwright/test').Page} page 
 */
async function waitForOverlayReady(page) {
  await page.waitForFunction(() => {
    return window.dragManager && 
           window.resizeManager && 
           window.controlPanel && 
           window.alignmentManager && 
           (window.configurationManager || window.configManager) &&
           document.readyState === 'complete';
  }, { timeout: 15000 });
  
  // Wait for any initial animations to complete
  await page.waitForTimeout(200);
}

/**
 * Reset overlay to default configuration
 * @param {import('@playwright/test').Page} page 
 */
async function resetOverlayState(page) {
  await page.evaluate(() => {
    const configManager = window.configurationManager || window.configManager;
    if (configManager && configManager.resetToDefaults) {
      configManager.resetToDefaults();
    }
    
    // Reset all draggable elements to default positions
    const draggableElements = document.querySelectorAll('[data-element]');
    draggableElements.forEach(element => {
      element.style.left = '';
      element.style.top = '';
      element.style.transform = '';
      element.dataset.x = '0';
      element.dataset.y = '0';
    });
  });
  
  await page.waitForTimeout(100);
}

/**
 * Configure overlay for testing environment
 * @param {import('@playwright/test').Page} page 
 */
async function enableTestMode(page) {
  await page.evaluate(() => {
    // Disable animations for consistent testing
    document.body.style.setProperty('--animation-duration', '0s');
    document.body.style.setProperty('--transition-duration', '0s');
    
    // Add test mode class
    document.body.classList.add('test-mode');
    
    // Enable test flags if available
    const configManager = window.configurationManager || window.configManager;
    if (configManager && configManager.setTestMode) {
      configManager.setTestMode(true);
    }
  });
}

/**
 * Drag Testing Helpers
 */

/**
 * Execute precise drag operations with real mouse events
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector - Element selector to drag
 * @param {number} deltaX - Horizontal movement in pixels
 * @param {number} deltaY - Vertical movement in pixels
 * @param {Object} options - Additional options
 */
async function performDrag(page, selector, deltaX, deltaY, options = {}) {
  const element = page.locator(selector);
  await element.waitFor({ state: 'visible' });
  
  // Get element bounding box and use left side to avoid resize handles
  const boundingBox = await element.boundingBox();
  const startX = boundingBox.x + 20; // 20px from left edge to avoid resize handles
  const startY = boundingBox.y + boundingBox.height / 2;
  
  const endX = startX + deltaX;
  const endY = startY + deltaY;
  
  // Perform drag with real mouse events
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  
  if (options.smooth) {
    // Smooth movement with multiple steps
    const steps = options.steps || 10;
    for (let i = 1; i <= steps; i++) {
      const x = startX + (deltaX * i / steps);
      const y = startY + (deltaY * i / steps);
      await page.mouse.move(x, y);
      await page.waitForTimeout(10);
    }
  } else {
    await page.mouse.move(endX, endY);
  }
  
  await page.mouse.up();
  
  // Allow drag completion processing
  await page.waitForTimeout(50);
}

/**
 * Verify element positions with tolerance
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector 
 * @param {number} expectedX 
 * @param {number} expectedY 
 * @param {number} tolerance 
 */
async function validatePosition(page, selector, expectedX, expectedY, tolerance = 2) {
  const position = await getElementPosition(page, selector);
  
  expect(Math.abs(position.x - expectedX)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(position.y - expectedY)).toBeLessThanOrEqual(tolerance);
}

/**
 * Get current element coordinates
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector 
 * @returns {Promise<{x: number, y: number}>}
 */
async function getElementPosition(page, selector) {
  return await page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) throw new Error(`Element not found: ${sel}`);
    
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left,
      y: rect.top,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2
    };
  }, selector);
}

/**
 * Wait for drag operation to finish completely
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector 
 */
async function waitForDragComplete(page, selector) {
  // Wait for position to stabilize by checking data-x/y attributes
  let previousPosition = null;
  let stableCount = 0;
  const requiredStableChecks = 2;
  
  while (stableCount < requiredStableChecks) {
    const currentPosition = await page.evaluate((sel) => {
      const element = document.querySelector(sel);
      if (!element) return null;
      
      return {
        x: parseInt(element.dataset.x || 0),
        y: parseInt(element.dataset.y || 0),
        rect: element.getBoundingClientRect()
      };
    }, selector);
    
    if (!currentPosition) {
      throw new Error(`Element not found: ${selector}`);
    }
    
    if (previousPosition && 
        currentPosition.x === previousPosition.x && 
        currentPosition.y === previousPosition.y &&
        Math.abs(currentPosition.rect.x - previousPosition.rect.x) < 1 &&
        Math.abs(currentPosition.rect.y - previousPosition.rect.y) < 1) {
      stableCount++;
    } else {
      stableCount = 0;
    }
    
    previousPosition = currentPosition;
    await page.waitForTimeout(50); // Check every 50ms
  }
  
  // Additional small wait for any final positioning
  await page.waitForTimeout(50);
}

/**
 * Visual Testing Utilities
 */

/**
 * Take standardized screenshots for testing
 * @param {import('@playwright/test').Page} page 
 * @param {string} name - Screenshot name
 * @param {Object} options - Screenshot options
 * @param {Object} testInfo - Test info from Playwright test context (optional)
 */
async function captureOverlayScreenshot(page, name, options = {}, testInfo = null) {
  // Ensure consistent screenshot conditions
  await page.evaluate(() => {
    // Hide cursor effects
    document.body.style.cursor = 'none';
    
    // Remove any hover states
    const hovered = document.querySelectorAll(':hover');
    hovered.forEach(el => {
      el.blur();
    });
  });
  
  await page.waitForTimeout(100);
  
  // If testInfo is provided, use test.info().attach() for better integration
  if (testInfo) {
    const screenshot = await page.screenshot({
      fullPage: options.fullPage || false,
      clip: options.clip,
      ...options
    });
    
    await testInfo.attach(`screenshot-${name}`, {
      body: screenshot,
      contentType: 'image/png'
    });
    
    return screenshot;
  } else {
    // Fallback to saving to screenshots directory
    const fs = require('fs').promises;
    const path = require('path');
    
    // Ensure screenshots directory exists
    const screenshotsDir = 'screenshots';
    try {
      await fs.mkdir(screenshotsDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
    
    const screenshotOptions = {
      path: path.join(screenshotsDir, `${name}.png`),
      fullPage: options.fullPage || false,
      clip: options.clip,
      ...options
    };
    
    return await page.screenshot(screenshotOptions);
  }
}

/**
 * Compare against baseline images
 * @param {import('@playwright/test').Page} page 
 * @param {string} baselineName 
 */
async function compareVisualState(page, baselineName) {
  return await expect(page).toHaveScreenshot(`${baselineName}.png`);
}

/**
 * Add visual markers for debugging
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector 
 */
async function highlightElement(page, selector) {
  await page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (element) {
      element.style.outline = '2px solid red';
      element.style.backgroundColor = 'rgba(255, 0, 0, 0.1)';
    }
  }, selector);
}

/**
 * Hide test panels for clean screenshots
 * @param {import('@playwright/test').Page} page 
 */
async function hideTestUI(page) {
  await page.evaluate(() => {
    // Hide common test UI elements
    const testElements = [
      '.control-panel',
      '.debug-panel',
      '.test-controls',
      '[data-testid]',
      '.resize-handle'
    ];
    
    testElements.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        el.style.display = 'none';
      });
    });
  });
}

/**
 * Configuration Helpers
 */

/**
 * Get configuration manager with consistent naming
 * @param {import('@playwright/test').Page} page 
 * @returns {Promise<Object>}
 */
async function getConfigManager(page) {
  return await page.evaluate(() => {
    return window.configurationManager || window.configManager || null;
  });
}

/**
 * Execute a function on the configuration manager regardless of naming
 * @param {import('@playwright/test').Page} page 
 * @param {Function} operation - Function to execute with config manager
 * @returns {Promise<any>}
 */
async function withConfigManager(page, operation) {
  return await page.evaluate((operationStr) => {
    const configManager = window.configurationManager || window.configManager;
    if (!configManager) {
      throw new Error('Configuration manager not found');
    }
    const operationFunc = new Function('configManager', operationStr);
    return operationFunc(configManager);
  }, operation.toString());
}

/**
 * Apply test-specific settings
 * @param {import('@playwright/test').Page} page 
 * @param {Object} config 
 */
async function loadTestConfiguration(page, config) {
  await page.evaluate((configuration) => {
    const configManager = window.configurationManager || window.configManager;
    if (configManager && configManager.updateSetting) {
      Object.keys(configuration).forEach(key => {
        configManager.updateSetting(key, configuration[key]);
      });
    }
    
    // Apply configuration to DOM elements
    if (configuration.player1Name) {
      const p1Element = document.querySelector('[data-element="player1Name"]');
      if (p1Element) p1Element.textContent = configuration.player1Name;
    }
    
    if (configuration.player2Name) {
      const p2Element = document.querySelector('[data-element="player2Name"]');
      if (p2Element) p2Element.textContent = configuration.player2Name;
    }
    
    if (configuration.timerPosition) {
      const timerElement = document.querySelector('[data-element="timer"]');
      if (timerElement) {
        timerElement.style.left = configuration.timerPosition.x + 'px';
        timerElement.style.top = configuration.timerPosition.y + 'px';
        timerElement.dataset.x = configuration.timerPosition.x;
        timerElement.dataset.y = configuration.timerPosition.y;
      }
    }
  }, config);
  
  await page.waitForTimeout(100);
}

/**
 * Capture current overlay configuration
 * @param {import('@playwright/test').Page} page 
 * @returns {Promise<Object>}
 */
async function saveCurrentState(page) {
  return await page.evaluate(() => {
    const state = {};
    
    // Capture element positions
    const draggableElements = document.querySelectorAll('[data-element]');
    draggableElements.forEach(element => {
      const elementId = element.dataset.element;
      const rect = element.getBoundingClientRect();
      
      state[elementId] = {
        x: parseInt(element.dataset.x || 0),
        y: parseInt(element.dataset.y || 0),
        text: element.textContent,
        visible: !element.hidden && element.style.display !== 'none'
      };
    });
    
    // Save to localStorage if available
    try {
      localStorage.setItem('testState', JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save to localStorage:', e);
    }
    
    return state;
  });
}

/**
 * Check UI sync with settings
 * @param {import('@playwright/test').Page} page 
 */
async function validateConfigurationSync(page) {
  return await page.evaluate(() => {
    let isSync = true;
    const issues = [];
    
    // Check that UI reflects configuration state
    const configManager = window.configurationManager || window.configManager;
    if (configManager && configManager.getAllSettings) {
      const settings = configManager.getAllSettings();
      
      Object.keys(settings).forEach(key => {
        const uiElement = document.querySelector(`[data-setting="${key}"]`);
        if (uiElement) {
          const uiValue = uiElement.checked !== undefined ? uiElement.checked : uiElement.value;
          if (uiValue !== settings[key]) {
            isSync = false;
            issues.push(`Setting ${key}: UI=${uiValue}, Config=${settings[key]}`);
          }
        }
      });
    }
    
    return { isSync, issues };
  });
}

/**
 * Reset all settings to default values
 * @param {import('@playwright/test').Page} page 
 */
async function resetToDefaults(page) {
  await page.evaluate(() => {
    // Clear localStorage
    try {
      localStorage.clear();
    } catch (e) {
      console.warn('Could not clear localStorage:', e);
    }
    
    // Reset configuration manager
    const configManager = window.configurationManager || window.configManager;
    if (configManager && configManager.resetToDefaults) {
      configManager.resetToDefaults();
    }
    
    // Reset element positions
    const draggableElements = document.querySelectorAll('[data-element]');
    draggableElements.forEach(element => {
      element.style.left = '';
      element.style.top = '';
      element.style.transform = '';
      element.dataset.x = '0';
      element.dataset.y = '0';
    });
    
    // Reset visibility
    const hiddenElements = document.querySelectorAll('[style*="display: none"]');
    hiddenElements.forEach(element => {
      element.style.display = '';
    });
  });
  
  await page.waitForTimeout(200);
}

/**
 * Console Message Capturing
 */

/**
 * Create a console message capture fixture
 * @param {import('@playwright/test').Page} page 
 * @returns {Promise<Object>} Console capture object with methods
 */
async function createConsoleCapture(page) {
  const messages = [];
  
  // Set up console listener
  page.on('console', (msg) => {
    messages.push({
      type: msg.type(),
      text: msg.text(),
      location: msg.location(),
      timestamp: Date.now()
    });
  });
  
  // Set up page error listener
  page.on('pageerror', (error) => {
    messages.push({
      type: 'error',
      text: error.message,
      location: { url: page.url(), lineNumber: 0, columnNumber: 0 },
      timestamp: Date.now(),
      stack: error.stack
    });
  });
  
  return {
    getMessages: () => [...messages],
    getErrors: () => messages.filter(msg => msg.type === 'error'),
    getWarnings: () => messages.filter(msg => msg.type === 'warning'),
    clear: () => { messages.length = 0; },
    hasErrors: () => messages.some(msg => msg.type === 'error'),
    hasWarnings: () => messages.some(msg => msg.type === 'warning')
  };
}

/**
 * Assertion Utilities
 */

/**
 * Assert element visibility with better error messages
 * @param {import('@playwright/test').Page} page 
 * @param {string} selector 
 */
async function expectElementVisible(page, selector) {
  const element = page.locator(selector);
  await expect(element).toBeVisible({ timeout: 5000 });
}

/**
 * Position assertions with tolerance
 * @param {Object} actual - Actual position {x, y}
 * @param {Object} expected - Expected position {x, y}
 * @param {number} tolerance - Allowed deviation in pixels
 */
function expectPositionWithinTolerance(actual, expected, tolerance = 2) {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(tolerance);
}

/**
 * Validate clean console output using console capture
 * @param {Object} consoleCapture - Console capture object from createConsoleCapture
 */
function expectNoConsoleErrors(consoleCapture) {
  const errors = consoleCapture.getErrors();
  if (errors.length > 0) {
    const errorMessages = errors.map(err => `${err.text} (${err.location.url}:${err.location.lineNumber})`).join('\n');
    throw new Error(`Found ${errors.length} console errors:\n${errorMessages}`);
  }
}

/**
 * Legacy expectNoConsoleErrors that works with page (deprecated)
 * @param {import('@playwright/test').Page} page 
 */
async function expectNoConsoleErrorsLegacy(page) {
  const logs = await page.evaluate(() => {
    return window.testLogs || [];
  });
  
  const errors = logs.filter(log => log.type === 'error');
  expect(errors).toHaveLength(0);
}

/**
 * Performance assertions
 * @param {import('@playwright/test').Page} page 
 * @param {Function} operation - Operation to measure
 * @param {number} maxTime - Maximum allowed time in ms
 */
async function expectPerformanceWithinLimits(page, operation, maxTime) {
  const startTime = Date.now();
  await operation();
  const endTime = Date.now();
  
  const duration = endTime - startTime;
  expect(duration).toBeLessThanOrEqual(maxTime);
}

/**
 * Advanced Testing Utilities
 */

/**
 * Simulate rapid user interactions
 * @param {import('@playwright/test').Page} page 
 * @param {Array} operations - Array of operation functions
 */
async function simulateRapidInteractions(page, operations) {
  for (const operation of operations) {
    await operation();
    await page.waitForTimeout(10); // Minimal delay
  }
}

/**
 * Monitor performance during operations
 * @param {import('@playwright/test').Page} page 
 * @param {Function} operation 
 * @returns {Promise<Object>} Performance metrics
 */
async function measurePerformance(page, operation) {
  // Start performance monitoring
  await page.evaluate(() => {
    window.performanceStart = {
      memory: performance.memory ? performance.memory.usedJSHeapSize : 0,
      time: performance.now()
    };
  });
  
  // Execute operation
  await operation();
  
  // Collect performance data
  return await page.evaluate(() => {
    const end = {
      memory: performance.memory ? performance.memory.usedJSHeapSize : 0,
      time: performance.now()
    };
    
    return {
      duration: end.time - window.performanceStart.time,
      memoryDelta: end.memory - window.performanceStart.memory,
      currentMemory: end.memory
    };
  });
}

/**
 * Verify accessibility compliance
 * @param {import('@playwright/test').Page} page 
 */
async function checkAccessibility(page) {
  return await page.evaluate(() => {
    const issues = [];
    
    // Check for missing alt attributes
    const images = document.querySelectorAll('img:not([alt])');
    if (images.length > 0) {
      issues.push(`${images.length} images missing alt attributes`);
    }
    
    // Check for proper heading structure
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    let lastLevel = 0;
    headings.forEach(heading => {
      const level = parseInt(heading.tagName.slice(1));
      if (level > lastLevel + 1) {
        issues.push(`Heading level jump from h${lastLevel} to h${level}`);
      }
      lastLevel = level;
    });
    
    // Check for interactive elements without proper roles
    const interactive = document.querySelectorAll('div[onclick], span[onclick]');
    interactive.forEach(element => {
      if (!element.getAttribute('role')) {
        issues.push('Interactive element without proper role');
      }
    });
    
    return issues;
  });
}

/**
 * Get the current skew angle value for a specific element
 * @param {import('@playwright/test').Page} page 
 * @param {string} elementType - 'nameplate', 'scorePlate', or 'roundNameplate'
 * @returns {Promise<string>} The current skew angle value
 */
async function getSkewAngle(page, elementType) {
  const cssPropertyMap = {
    nameplate: '--nameplate-skew-angle',
    scorePlate: '--scoreplate-skew-angle',
    roundNameplate: '--round-nameplate-skew-angle'
  };
  
  const cssProperty = cssPropertyMap[elementType];
  if (!cssProperty) {
    throw new Error(`Invalid element type: ${elementType}`);
  }
  
  return await page.evaluate((property) => {
    return getComputedStyle(document.documentElement).getPropertyValue(property).trim();
  }, cssProperty);
}

/**
 * Get the current clip-path value for the round nameplate
 * @param {import('@playwright/test').Page} page 
 * @returns {Promise<string>} The current clip-path value
 */
async function getRoundNameplateClipPath(page) {
  return await page.evaluate(() => {
    const roundNameplate = document.querySelector('.round-nameplate');
    return roundNameplate ? roundNameplate.style.clipPath : '';
  });
}

/**
 * Verify that a clip-path creates a valid trapezoid shape
 * @param {string} clipPath - The clip-path CSS value
 * @returns {boolean} True if the clip-path is valid
 */
function validateTrapezoidClipPath(clipPath) {
  if (!clipPath || !clipPath.includes('polygon(')) {
    return false;
  }
  
  // Extract percentage values - handle both integer and decimal percentages
  // The format is polygon(x1% y1%, x2% y2%, x3% y3%, x4% y4%)
  const percentages = clipPath.match(/(\d+\.?\d*)%/g);
  if (!percentages || percentages.length !== 8) { // 4 points * 2 coordinates each = 8
    return false;
  }
  
  // Verify all values are within 0-100%
  for (const percentage of percentages) {
    const value = parseFloat(percentage);
    if (value < 0 || value > 100) {
      return false;
    }
  }
  
  return true;
}

/**
 * Wait for skew angle changes to be applied
 * @param {import('@playwright/test').Page} page 
 * @param {string} elementType - 'nameplate', 'scorePlate', or 'roundNameplate'
 * @param {string} expectedValue - The expected skew angle value
 * @param {number} timeout - Timeout in milliseconds (default: 1000)
 */
async function waitForSkewAngleChange(page, elementType, expectedValue, timeout = 1000) {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    const currentValue = await getSkewAngle(page, elementType);
    if (currentValue === expectedValue) {
      return;
    }
    await page.waitForTimeout(50);
  }
  
  throw new Error(`Skew angle did not change to ${expectedValue} within ${timeout}ms`);
}

module.exports = {
  // Page Setup
  setupOverlayPage,
  waitForOverlayReady,
  resetOverlayState,
  enableTestMode,
  
  // Drag Testing
  performDrag,
  validatePosition,
  getElementPosition,
  waitForDragComplete,
  
  // Visual Testing
  captureOverlayScreenshot,
  compareVisualState,
  highlightElement,
  hideTestUI,
  
  // Configuration
  getConfigManager,
  withConfigManager,
  loadTestConfiguration,
  saveCurrentState,
  validateConfigurationSync,
  resetToDefaults,
  
  // Console Capture
  createConsoleCapture,
  
  // Assertions
  expectElementVisible,
  expectPositionWithinTolerance,
  expectNoConsoleErrors,
  expectNoConsoleErrorsLegacy,
  expectPerformanceWithinLimits,
  
  // Advanced
  simulateRapidInteractions,
  measurePerformance,
  checkAccessibility,
  
  // Skew Functionality
  getSkewAngle,
  getRoundNameplateClipPath,
  validateTrapezoidClipPath,
  waitForSkewAngleChange
};
