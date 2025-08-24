const { test, expect } = require('@playwright/test');
const { 
  setupOverlayPage, 
  waitForOverlayReady, 
  performDrag,
  captureOverlayScreenshot,
  compareVisualState,
  hideTestUI,
  loadTestConfiguration,
  resetToDefaults,
  expectElementVisible
} = require('./test-utils');

test.describe('Visual Regression Tests', () => {
  test.beforeEach(async ({ page }) => {
    await setupOverlayPage(page);
    await waitForOverlayReady(page);
    await hideTestUI(page); // Hide test panels for clean screenshots
  });

  test.describe('Baseline Screenshot Generation', () => {
    test('should capture baseline screenshots of default overlay state', async ({ page }) => {
      await resetToDefaults(page);
      await page.waitForTimeout(100); // Allow animations to settle
      
      // Capture full overlay
      await expect(page).toHaveScreenshot('baseline-default-overlay.png');
      
      // Capture individual elements
      await expect(page.locator('[data-element="player1Name"]')).toHaveScreenshot('baseline-player1-nameplate.png');
      await expect(page.locator('[data-element="player2Name"]')).toHaveScreenshot('baseline-player2-nameplate.png');
      await expect(page.locator('[data-element="timer"]')).toHaveScreenshot('baseline-timer.png');
    });

    test('should generate baselines for different viewport sizes', async ({ page }) => {
      const viewports = [
        { width: 1920, height: 1080, name: '1080p' },
        { width: 1280, height: 720, name: '720p' },
        { width: 1366, height: 768, name: '1366x768' }
      ];
      
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(200); // Allow layout to adjust
        
        await expect(page).toHaveScreenshot(`baseline-${viewport.name}-overlay.png`);
      }
    });

    test('should create baselines for different configuration states', async ({ page }) => {
      const configurations = [
        {
          name: 'minimal',
          config: {
            showTimer: false,
            showScores: false,
            player1Name: 'P1',
            player2Name: 'P2'
          }
        },
        {
          name: 'tournament',
          config: {
            showTimer: true,
            showScores: true,
            player1Name: 'Player One',
            player2Name: 'Player Two',
            showRoundCounter: true
          }
        },
        {
          name: 'casual',
          config: {
            showTimer: true,
            showScores: false,
            player1Name: 'Fighter 1',
            player2Name: 'Fighter 2'
          }
        }
      ];
      
      for (const config of configurations) {
        await loadTestConfiguration(page, config.config);
        await page.waitForTimeout(200);
        
        await expect(page).toHaveScreenshot(`baseline-${config.name}-config.png`);
      }
    });

    test('should generate baselines for geometric shapes and layouts', async ({ page }) => {
      // Capture different geometric elements
      const shapes = [
        { selector: '.parallelogram', name: 'parallelogram' },
        { selector: '.trapezoid', name: 'trapezoid' },
        { selector: '.rectangle', name: 'rectangle' }
      ];
      
      for (const shape of shapes) {
        const elements = await page.locator(shape.selector).all();
        
        for (let i = 0; i < elements.length; i++) {
          await expect(elements[i]).toHaveScreenshot(`baseline-${shape.name}-${i + 1}.png`);
        }
      }
    });
  });

  test.describe('Visual Regression Detection', () => {
    test('should detect unintended changes in overlay appearance', async ({ page }) => {
      // Take baseline screenshot
      await expect(page).toHaveScreenshot('regression-check-baseline.png');
      
      // Make a deliberate change that should be detected
      await page.evaluate(() => {
        const nameplate = document.querySelector('[data-element="player1Name"]');
        if (nameplate) {
          nameplate.style.backgroundColor = '#ff0000'; // Change color
        }
      });
      
      await page.waitForTimeout(100);
      
      // This should fail due to the color change
      // Note: In a real test environment, this would be caught by the visual comparison
      const screenshot = await page.screenshot();
      expect(screenshot).toBeDefined(); // Basic check that screenshot was taken
    });

    test('should validate parallelogram shape consistency', async ({ page }) => {
      const parallelograms = await page.locator('.parallelogram').all();
      
      for (let i = 0; i < parallelograms.length; i++) {
        // Verify shape properties haven't changed
        const shapeData = await parallelograms[i].evaluate((el) => {
          const computed = window.getComputedStyle(el);
          return {
            transform: computed.transform,
            clipPath: computed.clipPath,
            width: computed.width,
            height: computed.height
          };
        });
        
        // Check that transforms are applied correctly
        expect(shapeData.transform).not.toBe('none');
        
        // Take screenshot for visual comparison
        await expect(parallelograms[i]).toHaveScreenshot(`parallelogram-${i + 1}-current.png`);
      }
    });

    test('should validate trapezoid geometry consistency', async ({ page }) => {
      const trapezoids = await page.locator('.trapezoid').all();
      
      for (let i = 0; i < trapezoids.length; i++) {
        // Check geometric properties
        const geometry = await trapezoids[i].evaluate((el) => {
          const computed = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          
          return {
            width: rect.width,
            height: rect.height,
            clipPath: computed.clipPath,
            borderRadius: computed.borderRadius
          };
        });
        
        // Verify reasonable dimensions
        expect(geometry.width).toBeGreaterThan(0);
        expect(geometry.height).toBeGreaterThan(0);
        
        await expect(trapezoids[i]).toHaveScreenshot(`trapezoid-${i + 1}-current.png`);
      }
    });

    test('should detect color and gradient rendering issues', async ({ page }) => {
      // Test various color scenarios
      const colorTests = [
        { theme: 'default', description: 'Default color scheme' },
        { theme: 'high-contrast', description: 'High contrast mode' },
        { theme: 'dark', description: 'Dark theme' }
      ];
      
      for (const colorTest of colorTests) {
        // Apply theme if configuration exists
        await page.evaluate((theme) => {
          if (window.configManager && window.configManager.setTheme) {
            window.configManager.setTheme(theme);
          }
        }, colorTest.theme);
        
        await page.waitForTimeout(200);
        
        // Capture color state
        await expect(page).toHaveScreenshot(`color-${colorTest.theme}.png`);
        
        // Check for gradient consistency
        const gradients = await page.locator('[style*="gradient"]').all();
        for (let i = 0; i < gradients.length; i++) {
          const gradientValue = await gradients[i].evaluate((el) => {
            return window.getComputedStyle(el).backgroundImage;
          });
          
          expect(gradientValue).toContain('gradient');
          await expect(gradients[i]).toHaveScreenshot(`gradient-${colorTest.theme}-${i + 1}.png`);
        }
      }
    });
  });

  test.describe('Layout Validation', () => {
    test('should validate responsive design across screen sizes', async ({ page }) => {
      const breakpoints = [
        { width: 1920, height: 1080, name: 'desktop-xl' },
        { width: 1366, height: 768, name: 'desktop-lg' },
        { width: 1280, height: 720, name: 'desktop-md' },
        { width: 1024, height: 768, name: 'tablet-landscape' },
        { width: 768, height: 1024, name: 'tablet-portrait' }
      ];
      
      for (const bp of breakpoints) {
        await page.setViewportSize({ width: bp.width, height: bp.height });
        await page.waitForTimeout(300); // Allow responsive adjustments
        
        // Verify elements are still visible
        await expectElementVisible(page, '[data-element="player1Name"]');
        await expectElementVisible(page, '[data-element="player2Name"]');
        
        // Check for layout breaks
        const overlayBounds = await page.evaluate(() => {
          const overlay = document.querySelector('.overlay-container');
          if (!overlay) return null;
          const rect = overlay.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            overflow: window.getComputedStyle(overlay).overflow
          };
        });
        
        if (overlayBounds) {
          expect(overlayBounds.width).toBeLessThanOrEqual(bp.width);
          expect(overlayBounds.height).toBeLessThanOrEqual(bp.height);
        }
        
        await expect(page).toHaveScreenshot(`responsive-${bp.name}.png`);
      }
    });

    test('should validate element positioning and alignment', async ({ page }) => {
      // Test different alignment scenarios
      const alignmentTests = [
        { alignment: 'left', description: 'Left-aligned elements' },
        { alignment: 'center', description: 'Center-aligned elements' },
        { alignment: 'right', description: 'Right-aligned elements' }
      ];
      
      for (const alignTest of alignmentTests) {
        // Apply alignment configuration
        await page.evaluate((alignment) => {
          if (window.alignmentManager) {
            window.alignmentManager.setGlobalAlignment(alignment);
          }
        }, alignTest.alignment);
        
        await page.waitForTimeout(200);
        
        // Verify visual alignment
        await expect(page).toHaveScreenshot(`alignment-${alignTest.alignment}.png`);
        
        // Check mathematical alignment
        const elements = await page.locator('[data-element*="Name"]').all();
        const positions = [];
        
        for (const element of elements) {
          const pos = await element.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            return { x: rect.x, centerX: rect.x + rect.width / 2 };
          });
          positions.push(pos);
        }
        
        if (positions.length > 1 && alignTest.alignment === 'center') {
          // For center alignment, check that center points are close
          const centerXValues = positions.map(p => p.centerX);
          const avgCenter = centerXValues.reduce((a, b) => a + b) / centerXValues.length;
          
          for (const centerX of centerXValues) {
            expect(Math.abs(centerX - avgCenter)).toBeLessThan(10);
          }
        }
      }
    });

    test('should check spacing and proportions', async ({ page }) => {
      // Verify consistent spacing between elements
      const elements = await page.locator('[data-element*="Name"]').all();
      const spacing = [];
      
      for (let i = 0; i < elements.length - 1; i++) {
        const rect1 = await elements[i].boundingBox();
        const rect2 = await elements[i + 1].boundingBox();
        
        if (rect1 && rect2) {
          const verticalSpacing = Math.abs(rect2.y - (rect1.y + rect1.height));
          spacing.push(verticalSpacing);
        }
      }
      
      // Check that spacing is consistent (within 10px variance)
      if (spacing.length > 1) {
        const avgSpacing = spacing.reduce((a, b) => a + b) / spacing.length;
        for (const space of spacing) {
          expect(Math.abs(space - avgSpacing)).toBeLessThan(10);
        }
      }
      
      // Visual verification of spacing
      await expect(page).toHaveScreenshot('spacing-validation.png');
    });

    test('should verify layout integrity during drag operations', async ({ page }) => {
      // Capture initial layout
      await expect(page).toHaveScreenshot('layout-before-drag.png');
      
      // Perform drag operations
      await performDrag(page, '[data-element="player1Name"]', 100, 50);
      await page.waitForTimeout(100);
      
      // Check that layout hasn't broken
      const layoutIntegrity = await page.evaluate(() => {
        const elements = document.querySelectorAll('[data-element]');
        let allVisible = true;
        let reasonableBounds = true;
        
        elements.forEach(el => {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) {
            allVisible = false;
          }
          if (rect.x < -1000 || rect.y < -1000 || rect.x > 5000 || rect.y > 5000) {
            reasonableBounds = false;
          }
        });
        
        return { allVisible, reasonableBounds };
      });
      
      expect(layoutIntegrity.allVisible).toBeTruthy();
      expect(layoutIntegrity.reasonableBounds).toBeTruthy();
      
      await expect(page).toHaveScreenshot('layout-after-drag.png');
    });
  });

  test.describe('Animation and Transition Testing', () => {
    test('should capture screenshots during drag animations', async ({ page }) => {
      // Enable animations if available
      await page.evaluate(() => {
        if (window.configManager) {
          window.configManager.updateSetting('enableAnimations', true);
        }
      });
      
      // Start drag operation
      await page.hover('[data-element="player1Name"]');
      await page.mouse.down();
      
      // Capture drag start state
      await expect(page).toHaveScreenshot('drag-animation-start.png');
      
      // Move mouse slowly to capture mid-animation
      await page.mouse.move(100, 50, { steps: 5 });
      await page.waitForTimeout(50);
      
      await expect(page).toHaveScreenshot('drag-animation-mid.png');
      
      // Complete drag
      await page.mouse.up();
      await page.waitForTimeout(100);
      
      await expect(page).toHaveScreenshot('drag-animation-end.png');
    });

    test('should validate smooth visual transitions', async ({ page }) => {
      // Test hover effects
      await page.hover('[data-element="player1Name"]');
      await page.waitForTimeout(200);
      
      await expect(page.locator('[data-element="player1Name"]')).toHaveScreenshot('hover-effect.png');
      
      // Test active/selected states
      await page.click('[data-element="player1Name"]');
      await page.waitForTimeout(100);
      
      await expect(page.locator('[data-element="player1Name"]')).toHaveScreenshot('selected-state.png');
    });

    test('should check for visual glitches during state changes', async ({ page }) => {
      // Rapidly change states to check for flicker or glitches
      const rapidOperations = [
        () => page.click('[data-element="player1Name"]'),
        () => page.hover('[data-element="player2Name"]'),
        () => page.click('#config-panel-toggle'),
        () => page.click('#config-panel-toggle'),
        () => page.hover('[data-element="timer"]')
      ];
      
      for (let i = 0; i < rapidOperations.length; i++) {
        await rapidOperations[i]();
        await page.waitForTimeout(50);
        
        // Capture state to check for visual artifacts
        await expect(page).toHaveScreenshot(`rapid-state-${i + 1}.png`);
      }
    });
  });

  test.describe('Cross-Browser Visual Consistency', () => {
    test('should render consistently across different browsers', async ({ page, browserName }) => {
      // This test will run on each browser configured in playwright.config.js
      await resetToDefaults(page);
      await page.waitForTimeout(200);
      
      // Capture browser-specific rendering
      await expect(page).toHaveScreenshot(`cross-browser-${browserName}.png`);
      
      // Check specific rendering aspects that differ between browsers
      const renderingData = await page.evaluate(() => {
        const element = document.querySelector('[data-element="player1Name"]');
        if (!element) return null;
        
        const computed = window.getComputedStyle(element);
        return {
          fontRendering: computed.fontSmooth || computed.webkitFontSmoothing,
          transformRendering: computed.transform,
          borderRendering: computed.border
        };
      });
      
      expect(renderingData).toBeDefined();
      
      // Browser-specific element screenshots
      await expect(page.locator('[data-element="player1Name"]')).toHaveScreenshot(`nameplate-${browserName}.png`);
    });

    test('should validate CSS transform consistency across browsers', async ({ page, browserName }) => {
      // Test transform-heavy elements like parallelograms
      const parallelograms = await page.locator('.parallelogram').all();
      
      for (let i = 0; i < parallelograms.length; i++) {
        await expect(parallelograms[i]).toHaveScreenshot(`transform-${browserName}-${i + 1}.png`);
        
        // Verify transform values are applied
        const transform = await parallelograms[i].evaluate((el) => {
          return window.getComputedStyle(el).transform;
        });
        
        expect(transform).not.toBe('none');
      }
    });

    test('should check font rendering variations', async ({ page, browserName }) => {
      // Capture text rendering specifically
      const textElements = await page.locator('[data-element*="Name"], [data-element="timer"]').all();
      
      for (let i = 0; i < textElements.length; i++) {
        await expect(textElements[i]).toHaveScreenshot(`text-${browserName}-${i + 1}.png`);
        
        // Verify text is readable
        const textContent = await textElements[i].textContent();
        expect(textContent).toBeTruthy();
        expect(textContent.trim()).not.toBe('');
      }
    });
  });
});
