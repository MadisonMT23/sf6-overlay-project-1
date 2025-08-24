const { test, expect } = require('@playwright/test');
const { 
  setupOverlayPage, 
  waitForOverlayReady, 
  performDrag, 
  validatePosition, 
  getElementPosition,
  waitForDragComplete,
  expectElementVisible,
  expectPositionWithinTolerance,
  expectNoConsoleErrors
} = require('./test-utils');

test.describe('Drag Functionality Tests', () => {
  test.beforeEach(async ({ page }) => {
    await setupOverlayPage(page);
    await waitForOverlayReady(page);
  });

  test.describe('Basic Drag Operations', () => {
    test('should drag player nameplate with real mouse events', async ({ page }) => {
      // Get initial position
      const initialPos = await getElementPosition(page, '[data-element="player1Name"]');
      
      // Perform drag operation with real mouse events
      await performDrag(page, '[data-element="player1Name"]', 100, 50);
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      // Validate position change
      const finalPos = await getElementPosition(page, '[data-element="player1Name"]');
      
      expectPositionWithinTolerance(
        finalPos,
        { x: initialPos.x + 100, y: initialPos.y + 50 },
        2 // 2px tolerance
      );

      // Verify dataset values are updated
      const datasetX = await page.getAttribute('[data-element="player1Name"]', 'data-x');
      const datasetY = await page.getAttribute('[data-element="player1Name"]', 'data-y');
      
      expect(parseInt(datasetX)).toBeCloseTo(finalPos.x, 0);
      expect(parseInt(datasetY)).toBeCloseTo(finalPos.y, 0);
    });

    test('should respect drag boundaries and minimum visibility', async ({ page }) => {
      // Try to drag element off-screen
      await performDrag(page, '[data-element="player1Name"]', -2000, -2000);
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      const position = await getElementPosition(page, '[data-element="player1Name"]');
      
      // Element should remain partially visible
      expect(position.x).toBeGreaterThan(-100); // Allow partial off-screen
      expect(position.y).toBeGreaterThan(-50);
    });

    test('should maintain drag state persistence across multiple operations', async ({ page }) => {
      const moves = [
        { x: 50, y: 30 },
        { x: -25, y: 40 },
        { x: 75, y: -20 }
      ];
      
      let expectedX = 0, expectedY = 0;
      
      for (const move of moves) {
        await performDrag(page, '[data-element="player2Name"]', move.x, move.y);
        await waitForDragComplete(page, '[data-element="player2Name"]');
        
        expectedX += move.x;
        expectedY += move.y;
        
        const position = await getElementPosition(page, '[data-element="player2Name"]');
        expectPositionWithinTolerance(
          position,
          { x: expectedX, y: expectedY },
          3
        );
      }
    });
  });

  test.describe('Coordinate System Validation', () => {
    test('should maintain consistency between dataset values and CSS properties', async ({ page }) => {
      await performDrag(page, '[data-element="player1Name"]', 150, 80);
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      // Get values from different sources
      const datasetX = await page.getAttribute('[data-element="player1Name"]', 'data-x');
      const datasetY = await page.getAttribute('[data-element="player1Name"]', 'data-y');
      
      const cssLeft = await page.evaluate((selector) => {
        const element = document.querySelector(selector);
        return window.getComputedStyle(element).left;
      }, '[data-element="player1Name"]');
      
      const cssTop = await page.evaluate((selector) => {
        const element = document.querySelector(selector);
        return window.getComputedStyle(element).top;
      }, '[data-element="player1Name"]');
      
      // Parse CSS values (remove 'px')
      const cssX = parseInt(cssLeft);
      const cssY = parseInt(cssTop);
      
      expect(Math.abs(parseInt(datasetX) - cssX)).toBeLessThan(2);
      expect(Math.abs(parseInt(datasetY) - cssY)).toBeLessThan(2);
    });

    test('should handle coordinate calculations with different viewport sizes', async ({ page }) => {
      // Test with different viewport sizes
      const viewports = [
        { width: 1920, height: 1080 },
        { width: 1280, height: 720 },
        { width: 1366, height: 768 }
      ];
      
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(100); // Allow layout to settle
        
        const initialPos = await getElementPosition(page, '[data-element="player1Name"]');
        await performDrag(page, '[data-element="player1Name"]', 100, 50);
        await waitForDragComplete(page, '[data-element="player1Name"]');
        
        const finalPos = await getElementPosition(page, '[data-element="player1Name"]');
        
        // Position change should be consistent regardless of viewport
        expectPositionWithinTolerance(
          { x: finalPos.x - initialPos.x, y: finalPos.y - initialPos.y },
          { x: 100, y: 50 },
          3
        );
      }
    });

    test('should avoid rounding errors and precision loss', async ({ page }) => {
      // Perform many small movements to test precision
      const smallMoves = Array(20).fill({ x: 2.5, y: 1.7 });
      let cumulativeX = 0, cumulativeY = 0;
      
      for (const move of smallMoves) {
        await performDrag(page, '[data-element="player1Name"]', move.x, move.y);
        await waitForDragComplete(page, '[data-element="player1Name"]');
        
        cumulativeX += move.x;
        cumulativeY += move.y;
      }
      
      const finalPos = await getElementPosition(page, '[data-element="player1Name"]');
      const datasetX = await page.getAttribute('[data-element="player1Name"]', 'data-x');
      const datasetY = await page.getAttribute('[data-element="player1Name"]', 'data-y');
      
      // Check that precision is maintained within reasonable bounds
      expect(Math.abs(parseFloat(datasetX) - cumulativeX)).toBeLessThan(1);
      expect(Math.abs(parseFloat(datasetY) - cumulativeY)).toBeLessThan(1);
    });
  });

  test.describe('Visual Feedback Testing', () => {
    test('should show drag guides and highlights during operation', async ({ page }) => {
      // Start drag operation
      await page.hover('[data-element="player1Name"]');
      await page.mouse.down();
      
      // Check for visual feedback elements
      await expectElementVisible(page, '.drag-guide');
      await expectElementVisible(page, '.alignment-guide');
      
      // Move mouse to trigger guides
      await page.mouse.move(200, 100);
      await page.waitForTimeout(100);
      
      // Verify guides are still visible
      await expectElementVisible(page, '.drag-guide');
      
      // Complete drag
      await page.mouse.up();
      
      // Guides should disappear
      await page.waitForTimeout(200);
      const guidesVisible = await page.isVisible('.drag-guide');
      expect(guidesVisible).toBeFalsy();
    });

    test('should validate snap-to-grid visual alignment', async ({ page }) => {
      // Enable snap-to-grid if not already enabled
      await page.evaluate(() => {
        if (window.configManager) {
          window.configManager.updateSetting('snapToGrid', true);
          window.configManager.updateSetting('gridSize', 20);
        }
      });
      
      // Drag to a position that should snap
      await performDrag(page, '[data-element="player1Name"]', 97, 83); // Should snap to 100, 80
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      const position = await getElementPosition(page, '[data-element="player1Name"]');
      
      // Should snap to nearest grid point
      expect(position.x % 20).toBeLessThan(2);
      expect(position.y % 20).toBeLessThan(2);
    });
  });

  test.describe('Performance and Timing', () => {
    test('should complete drag operations within reasonable time', async ({ page }) => {
      const startTime = Date.now();
      
      await performDrag(page, '[data-element="player1Name"]', 200, 150);
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // Drag operation should complete within 1 second
      expect(duration).toBeLessThan(1000);
    });

    test('should handle rapid successive drag operations', async ({ page }) => {
      const rapidMoves = [
        { x: 20, y: 10 },
        { x: -10, y: 15 },
        { x: 30, y: -5 },
        { x: -15, y: 20 }
      ];
      
      const startTime = Date.now();
      
      for (const move of rapidMoves) {
        await performDrag(page, '[data-element="player2Name"]', move.x, move.y);
        // Minimal wait between operations
        await page.waitForTimeout(10);
      }
      
      await waitForDragComplete(page, '[data-element="player2Name"]');
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // All operations should complete quickly
      expect(duration).toBeLessThan(2000);
      
      // Verify no console errors occurred
      await expectNoConsoleErrors(page);
    });

    test('should not have memory leaks during repeated operations', async ({ page }) => {
      // Measure initial memory usage
      const initialMemory = await page.evaluate(() => performance.memory?.usedJSHeapSize || 0);
      
      // Perform many drag operations
      for (let i = 0; i < 50; i++) {
        await performDrag(page, '[data-element="player1Name"]', 
          Math.random() * 20 - 10, 
          Math.random() * 20 - 10
        );
        
        if (i % 10 === 0) {
          // Trigger garbage collection occasionally
          await page.evaluate(() => {
            if (window.gc) window.gc();
          });
        }
      }
      
      // Force garbage collection
      await page.evaluate(() => {
        if (window.gc) window.gc();
      });
      
      const finalMemory = await page.evaluate(() => performance.memory?.usedJSHeapSize || 0);
      
      // Memory should not increase significantly (allow for 50% increase)
      if (initialMemory > 0 && finalMemory > 0) {
        expect(finalMemory).toBeLessThan(initialMemory * 1.5);
      }
    });
  });

  test.describe('Integration Testing', () => {
    test('should work with resize handles without interference', async ({ page }) => {
      // First drag the element
      await performDrag(page, '[data-element="player1Name"]', 100, 50);
      await waitForDragComplete(page, '[data-element="player1Name"]');
      
      // Then test resize functionality
      const resizeHandle = '[data-element="player1Name"] .resize-handle';
      await expectElementVisible(page, resizeHandle);
      
      // Resize using proper mouse actions (not HTML5 drag and drop)
      const handleBox = await page.locator(resizeHandle).boundingBox();
      const handleCenterX = handleBox.x + handleBox.width / 2;
      const handleCenterY = handleBox.y + handleBox.height / 2;
      
      // Perform resize by dragging the handle
      await page.mouse.move(handleCenterX, handleCenterY);
      await page.mouse.down();
      await page.mouse.move(handleCenterX + 20, handleCenterY + 20);
      await page.mouse.up();
      
      // Wait for resize operation to complete
      await page.waitForTimeout(100);
      
      // Position should remain stable during resize
      const positionAfterResize = await getElementPosition(page, '[data-element="player1Name"]');
      expectPositionWithinTolerance(
        positionAfterResize,
        { x: 100, y: 50 },
        5
      );
    });

    test('should trigger auto-alignment after drag operations', async ({ page }) => {
      // Enable auto-alignment
      await page.evaluate(() => {
        if (window.configManager) {
          window.configManager.updateSetting('autoAlign', true);
        }
      });
      
      // Drag element close to another element
      await performDrag(page, '[data-element="player1Name"]', 150, 0);
      await performDrag(page, '[data-element="player2Name"]', 148, 30); // Close to player1
      
      await waitForDragComplete(page, '[data-element="player2Name"]');
      
      // Wait for auto-alignment to trigger
      await page.waitForTimeout(500);
      
      // Elements should be aligned
      const pos1 = await getElementPosition(page, '[data-element="player1Name"]');
      const pos2 = await getElementPosition(page, '[data-element="player2Name"]');
      
      expect(Math.abs(pos1.x - pos2.x)).toBeLessThan(5);
    });

    test('should save configuration with drag positions', async ({ page }) => {
      // Drag elements to specific positions
      await performDrag(page, '[data-element="player1Name"]', 200, 100);
      await performDrag(page, '[data-element="player2Name"]', 300, 150);
      
      await waitForDragComplete(page, '[data-element="player1Name"]');
      await waitForDragComplete(page, '[data-element="player2Name"]');
      
      // Save configuration
      await page.click('#save-config');
      await page.waitForTimeout(100);
      
      // Reload page
      await page.reload();
      await waitForOverlayReady(page);
      
      // Positions should be restored
      const pos1 = await getElementPosition(page, '[data-element="player1Name"]');
      const pos2 = await getElementPosition(page, '[data-element="player2Name"]');
      
      expectPositionWithinTolerance(pos1, { x: 200, y: 100 }, 3);
      expectPositionWithinTolerance(pos2, { x: 300, y: 150 }, 3);
    });
  });
});
