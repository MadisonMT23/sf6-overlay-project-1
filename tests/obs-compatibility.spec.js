const { test, expect } = require('@playwright/test');
const { 
  setupOverlayPage, 
  waitForOverlayReady, 
  performDrag,
  validatePosition,
  hideTestUI,
  captureOverlayScreenshot,
  loadTestConfiguration,
  saveCurrentState,
  resetToDefaults,
  expectElementVisible,
  expectNoConsoleErrors,
  expectPerformanceWithinLimits
} = require('./test-utils');

test.describe('OBS Compatibility Tests', () => {
  test.describe('OBS Environment Simulation', () => {
    test('should render correctly in OBS 1920x1080 browser source', async ({ page }) => {
      // Set viewport to match OBS browser source
      await page.setViewportSize({ width: 1920, height: 1080 });
      
      // Simulate OBS browser source headers  
      await page.setExtraHTTPHeaders({
        'X-OBS-Browser-Source': 'true'
      });
      
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Verify overlay elements are visible and positioned correctly
      await expectElementVisible(page, '[data-element="player1Name"]');
      await expectElementVisible(page, '[data-element="player2Name"]');
      await expectElementVisible(page, '[data-element="timer"]');
      
      // Test transparent background
      const backgroundColor = await page.evaluate(() => {
        return window.getComputedStyle(document.body).backgroundColor;
      });
      expect(backgroundColor).toMatch(/rgba?\(0,\s*0,\s*0,\s*0\)|transparent/);
      
      // Take screenshot for visual verification
      await hideTestUI(page);
      await captureOverlayScreenshot(page, 'obs-1920x1080-default');
    });

    test('should render correctly in OBS 1280x720 browser source', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      
      await page.setExtraHTTPHeaders({
        'X-OBS-Browser-Source': 'true'
      });
      
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Verify responsive layout at smaller resolution
      const overlayWidth = await page.evaluate(() => {
        const overlay = document.querySelector('.overlay-container');
        return overlay ? overlay.offsetWidth : 0;
      });
      
      expect(overlayWidth).toBeLessThanOrEqual(1280);
      
      // Elements should still be visible and functional
      await expectElementVisible(page, '[data-element="player1Name"]');
      await performDrag(page, '[data-element="player1Name"]', 50, 30);
      
      await hideTestUI(page);
      await captureOverlayScreenshot(page, 'obs-1280x720-default');
    });

    test('should handle different zoom levels and scaling factors', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      const zoomLevels = [0.5, 0.75, 1.0, 1.25, 1.5];
      
      for (const zoom of zoomLevels) {
        await page.evaluate((zoomLevel) => {
          document.body.style.zoom = zoomLevel;
        }, zoom);
        
        // Wait for layout to settle by checking element stability
        await page.waitForFunction(() => {
          const overlay = document.querySelector('.overlay-container');
          return overlay && overlay.getBoundingClientRect().width > 0;
        }, { timeout: 5000 });
        
        // Verify drag functionality still works at different zoom levels
        await performDrag(page, '[data-element="player1Name"]', 20, 20);
        
        const position = await page.evaluate((selector) => {
          const element = document.querySelector(selector);
          const rect = element.getBoundingClientRect();
          return { x: rect.left, y: rect.top };
        }, '[data-element="player1Name"]');
        
        // Position should be reasonable (not NaN or extreme values)
        expect(position.x).toBeGreaterThan(-1000);
        expect(position.x).toBeLessThan(3000);
        expect(position.y).toBeGreaterThan(-1000);
        expect(position.y).toBeLessThan(3000);
        
        // Reset zoom for next iteration
        await page.evaluate(() => {
          document.body.style.zoom = 1;
        });
      }
    });

    test('should work correctly in iframe context', async ({ page, baseURL }) => {
      // Create a test page with iframe to simulate OBS browser source
      const targetUrl = process.env.BASE_URL || baseURL || 'http://localhost:3000';
      await page.setContent(`
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { margin: 0; padding: 0; }
            iframe { width: 100%; height: 100vh; border: none; }
          </style>
        </head>
        <body>
          <iframe src="${targetUrl}" id="obs-iframe"></iframe>
        </body>
        </html>
      `);
      
      // Wait for iframe to load and be ready
      await page.waitForSelector('#obs-iframe');
      await page.waitForFunction(() => {
        const iframe = document.querySelector('#obs-iframe');
        return iframe && iframe.contentDocument && iframe.contentDocument.readyState === 'complete';
      }, { timeout: 10000 });
      
      // Switch to iframe context
      const iframe = page.frameLocator('#obs-iframe');
      
      // Verify overlay works in iframe
      await iframe.locator('[data-element="player1Name"]').waitFor({ state: 'visible' });
      
      // Test drag functionality in iframe
      await iframe.locator('[data-element="player1Name"]').dragTo(
        iframe.locator('[data-element="player1Name"]'),
        { targetPosition: { x: 50, y: 50 } }
      );
      
      // Verify position changed
      const position = await iframe.locator('[data-element="player1Name"]').evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return { x: rect.left, y: rect.top };
      });
      
      expect(position.x).toBeGreaterThan(40);
      expect(position.y).toBeGreaterThan(40);
    });
  });

  test.describe('Streaming Overlay Validation', () => {
    test('should maintain readability at streaming resolutions', async ({ page }) => {
      const streamingResolutions = [
        { width: 1920, height: 1080, name: '1080p' },
        { width: 1280, height: 720, name: '720p' },
        { width: 854, height: 480, name: '480p' }
      ];
      
      for (const resolution of streamingResolutions) {
        await page.setViewportSize(resolution);
        await setupOverlayPage(page);
        await waitForOverlayReady(page);
        
        // Check text readability
        const textElements = await page.locator('[data-element*="Name"], [data-element="timer"]').all();
        
        for (const element of textElements) {
          const fontSize = await element.evaluate((el) => {
            return window.getComputedStyle(el).fontSize;
          });
          
          const fontSizeNum = parseInt(fontSize);
          expect(fontSizeNum).toBeGreaterThanOrEqual(12); // Minimum readable size
        }
        
        // Verify geometric shapes are crisp
        const shapes = await page.locator('.parallelogram, .trapezoid').all();
        for (const shape of shapes) {
          const borderWidth = await shape.evaluate((el) => {
            return window.getComputedStyle(el).borderWidth;
          });
          
          expect(borderWidth).not.toBe('0px'); // Shapes should have visible borders
        }
        
        await captureOverlayScreenshot(page, `streaming-${resolution.name}`);
      }
    });

    test('should have good contrast and visibility on various backgrounds', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      const backgrounds = [
        { color: '#000000', name: 'black' },
        { color: '#FFFFFF', name: 'white' },
        { color: '#FF0000', name: 'red' },
        { color: '#00FF00', name: 'green' },
        { color: '#0000FF', name: 'blue' }
      ];
      
      for (const bg of backgrounds) {
        // Set background color to simulate different game scenes
        await page.evaluate((color) => {
          document.body.style.backgroundColor = color;
        }, bg.color);
        
        // Wait for background change to be applied
        await page.waitForFunction((expectedColor) => {
          return window.getComputedStyle(document.body).backgroundColor.includes(expectedColor.replace('#', ''));
        }, bg.color, { timeout: 1000 });
        
        // Verify text is still visible by checking computed styles
        const textElements = await page.locator('[data-element*="Name"]').all();
        
        for (const element of textElements) {
          const styles = await element.evaluate((el) => {
            const computed = window.getComputedStyle(el);
            return {
              color: computed.color,
              textShadow: computed.textShadow,
              backgroundColor: computed.backgroundColor
            };
          });
          
          // Elements should have text shadow or background for contrast
          expect(styles.textShadow !== 'none' || styles.backgroundColor !== 'rgba(0, 0, 0, 0)').toBeTruthy();
        }
        
        await hideTestUI(page);
        await captureOverlayScreenshot(page, `contrast-${bg.name}`);
      }
    });

    test('should not interfere with game capture regions', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Define common game capture regions (where overlay should avoid)
      const gameRegions = [
        { x: 0, y: 0, width: 400, height: 300 }, // Top-left UI area
        { x: 1520, y: 0, width: 400, height: 300 }, // Top-right UI area
        { x: 0, y: 780, width: 400, height: 300 }, // Bottom-left UI area
        { x: 1520, y: 780, width: 400, height: 300 } // Bottom-right UI area
      ];
      
      // Check that overlay elements can be positioned outside game regions
      for (let i = 0; i < gameRegions.length; i++) {
        const region = gameRegions[i];
        const safeX = region.x + region.width + 50; // 50px buffer
        const safeY = region.y + 50;
        
        await performDrag(page, '[data-element="player1Name"]', safeX, safeY);
        
        const position = await page.evaluate((selector) => {
          const element = document.querySelector(selector);
          const rect = element.getBoundingClientRect();
          return { x: rect.left, y: rect.top };
        }, '[data-element="player1Name"]');
        
        // Verify element can be positioned in safe areas
        expect(position.x).toBeGreaterThan(region.x + region.width);
      }
    });
  });

  test.describe('Performance in OBS Context', () => {
    test('should maintain acceptable CPU and memory usage', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Start performance monitoring
      await page.evaluate(() => {
        window.performanceMarks = [];
        performance.mark('test-start');
      });
      
      // Simulate typical overlay usage
      const operations = [
        () => performDrag(page, '[data-element="player1Name"]', 50, 30),
        () => performDrag(page, '[data-element="player2Name"]', -30, 40),
        () => page.click('#timer-reset'),
        () => page.click('#config-panel-toggle')
      ];
      
      for (const operation of operations) {
        await operation();
        await page.waitForTimeout(100);
      }
      
      // Measure performance
      const perfData = await page.evaluate(() => {
        performance.mark('test-end');
        performance.measure('test-duration', 'test-start', 'test-end');
        
        const measure = performance.getEntriesByName('test-duration')[0];
        return {
          duration: measure.duration,
          memory: performance.memory ? {
            used: performance.memory.usedJSHeapSize,
            total: performance.memory.totalJSHeapSize,
            limit: performance.memory.jsHeapSizeLimit
          } : null
        };
      });
      
      // Performance should be reasonable for streaming
      expect(perfData.duration).toBeLessThan(2000); // Operations under 2 seconds
      
      if (perfData.memory) {
        expect(perfData.memory.used).toBeLessThan(50 * 1024 * 1024); // Under 50MB
      }
    });

    test('should maintain smooth frame rate during animations', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Enable any animations
      await page.evaluate(() => {
        if (window.configManager) {
          window.configManager.updateSetting('enableAnimations', true);
        }
      });
      
      // Measure frame rate during drag operations
      await page.evaluate(() => {
        window.frameRateData = [];
        let lastTime = performance.now();
        
        function measureFrame() {
          const currentTime = performance.now();
          const delta = currentTime - lastTime;
          window.frameRateData.push(1000 / delta);
          lastTime = currentTime;
          
          if (window.frameRateData.length < 60) { // Measure for ~1 second
            requestAnimationFrame(measureFrame);
          }
        }
        
        requestAnimationFrame(measureFrame);
      });
      
      // Perform drag operation during measurement
      await performDrag(page, '[data-element="player1Name"]', 100, 100);
      
      // Wait for measurements to complete
      await page.waitForTimeout(1000);
      
      const frameRateData = await page.evaluate(() => window.frameRateData || []);
      
      if (frameRateData.length > 0) {
        const avgFrameRate = frameRateData.reduce((a, b) => a + b) / frameRateData.length;
        expect(avgFrameRate).toBeGreaterThan(30); // Maintain at least 30 FPS
      }
    });

    test('should handle long-running sessions without degradation', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      const initialMemory = await page.evaluate(() => 
        performance.memory?.usedJSHeapSize || 0
      );
      
      // Simulate long streaming session with periodic operations
      for (let i = 0; i < 20; i++) {
        // Perform various operations
        await performDrag(page, '[data-element="player1Name"]', 
          Math.random() * 20 - 10, 
          Math.random() * 20 - 10
        );
        
        if (i % 5 === 0) {
          // Occasionally toggle settings
          await page.click('#config-panel-toggle');
          await page.waitForTimeout(100);
          await page.click('#config-panel-toggle');
        }
        
        // Brief pause between operations
        await page.waitForTimeout(50);
      }
      
      // Check for performance degradation
      const finalMemory = await page.evaluate(() => 
        performance.memory?.usedJSHeapSize || 0
      );
      
      // Memory usage shouldn't grow excessively
      if (initialMemory > 0 && finalMemory > 0) {
        expect(finalMemory).toBeLessThan(initialMemory * 2);
      }
      
      // Verify functionality still works smoothly
      const dragStartTime = Date.now();
      await performDrag(page, '[data-element="player2Name"]', 50, 50);
      const dragEndTime = Date.now();
      
      expect(dragEndTime - dragStartTime).toBeLessThan(500); // Still responsive
    });
  });

  test.describe('Browser Source Specific Issues', () => {
    test('should handle CSS positioning in browser source context', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Test that elements maintain correct positioning
      const elements = ['[data-element="player1Name"]', '[data-element="player2Name"]'];
      
      for (const selector of elements) {
        await performDrag(page, selector, 100, 50);
        
        // Check multiple positioning methods
        const positioning = await page.evaluate((sel) => {
          const element = document.querySelector(sel);
          const computed = window.getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          
          return {
            position: computed.position,
            left: computed.left,
            top: computed.top,
            transform: computed.transform,
            boundingRect: { x: rect.x, y: rect.y }
          };
        }, selector);
        
        // Verify consistent positioning
        expect(positioning.position).toBe('absolute');
        expect(positioning.left).not.toBe('auto');
        expect(positioning.top).not.toBe('auto');
      }
    });

    test('should handle z-index and layering correctly', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Check z-index values for proper layering
      const elements = [
        '[data-element="player1Name"]',
        '[data-element="player2Name"]',
        '.control-panel',
        '.resize-handle'
      ];
      
      const zIndexes = [];
      
      for (const selector of elements) {
        const isVisible = await page.isVisible(selector);
        if (isVisible) {
          const zIndex = await page.evaluate((sel) => {
            const element = document.querySelector(sel);
            return window.getComputedStyle(element).zIndex;
          }, selector);
          
          zIndexes.push({ selector, zIndex: parseInt(zIndex) || 0 });
        }
      }
      
      // Verify reasonable z-index values (not extremely high)
      for (const item of zIndexes) {
        expect(item.zIndex).toBeLessThan(10000);
        expect(item.zIndex).toBeGreaterThanOrEqual(0);
      }
    });

    test('should maintain event propagation in embedded environment', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Test that events are properly handled
      let eventLog = [];
      
      await page.evaluate(() => {
        window.eventLog = [];
        
        // Monitor various events
        ['mousedown', 'mousemove', 'mouseup', 'click'].forEach(eventType => {
          document.addEventListener(eventType, (e) => {
            window.eventLog.push({
              type: eventType,
              target: e.target.tagName,
              timestamp: Date.now()
            });
          });
        });
      });
      
      // Perform drag operation
      await performDrag(page, '[data-element="player1Name"]', 50, 30);
      
      // Check that events were captured
      eventLog = await page.evaluate(() => window.eventLog);
      
      expect(eventLog.length).toBeGreaterThan(0);
      expect(eventLog.some(e => e.type === 'mousedown')).toBeTruthy();
      expect(eventLog.some(e => e.type === 'mouseup')).toBeTruthy();
    });
  });

  test.describe('Configuration Persistence', () => {
    test('should save and load settings in OBS browser source environment', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Modify settings
      const testConfig = {
        player1Name: 'Test Player 1',
        player2Name: 'Test Player 2',
        timerPosition: { x: 100, y: 50 }
      };
      
      await loadTestConfiguration(page, testConfig);
      
      // Save configuration
      await saveCurrentState(page);
      
      // Refresh page to simulate OBS browser source reload
      await page.reload();
      await waitForOverlayReady(page);
      
      // Verify settings were restored
      const restoredConfig = await page.evaluate(() => {
        return {
          player1Name: document.querySelector('[data-element="player1Name"]').textContent,
          player2Name: document.querySelector('[data-element="player2Name"]').textContent,
          timerPosition: {
            x: parseInt(document.querySelector('[data-element="timer"]').dataset.x || 0),
            y: parseInt(document.querySelector('[data-element="timer"]').dataset.y || 0)
          }
        };
      });
      
      expect(restoredConfig.player1Name).toBe(testConfig.player1Name);
      expect(restoredConfig.player2Name).toBe(testConfig.player2Name);
      expect(restoredConfig.timerPosition.x).toBe(testConfig.timerPosition.x);
      expect(restoredConfig.timerPosition.y).toBe(testConfig.timerPosition.y);
    });

    test('should handle localStorage limitations gracefully', async ({ page }) => {
      await setupOverlayPage(page);
      await waitForOverlayReady(page);
      
      // Test localStorage functionality
      const localStorageWorks = await page.evaluate(() => {
        try {
          localStorage.setItem('test', 'value');
          const retrieved = localStorage.getItem('test');
          localStorage.removeItem('test');
          return retrieved === 'value';
        } catch (e) {
          return false;
        }
      });
      
      if (!localStorageWorks) {
        // If localStorage is restricted, verify fallback behavior
        await performDrag(page, '[data-element="player1Name"]', 100, 50);
        
        // Should still function even without persistence
        const position = await page.evaluate((selector) => {
          const element = document.querySelector(selector);
          const rect = element.getBoundingClientRect();
          return { x: rect.left, y: rect.top };
        }, '[data-element="player1Name"]');
        
        expect(position.x).toBeGreaterThan(90);
        expect(position.y).toBeGreaterThan(40);
      }
    });
  });
});
