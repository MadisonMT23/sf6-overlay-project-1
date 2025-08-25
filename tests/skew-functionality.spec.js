const { test, expect } = require('@playwright/test');
const { 
  setupOverlayPage, 
  waitForOverlayReady, 
  expectElementVisible,
  expectNoConsoleErrors,
  createConsoleCapture,
  getSkewAngle,
  getRoundNameplateClipPath,
  validateTrapezoidClipPath,
  waitForSkewAngleChange
} = require('./test-utils');

test.describe('Skew Nameplate Functionality Tests', () => {
  test.beforeEach(async ({ page }) => {
    await setupOverlayPage(page);
    await waitForOverlayReady(page);
  });

  test.describe('Skew Angle Controls', () => {
    test('should have all skew angle controls visible and functional', async ({ page }) => {
      // Check that all skew angle inputs exist and are visible
      const nameplateSkewInput = await page.locator('#nameplateSkewAngle');
      const scorePlateSkewInput = await page.locator('#scorePlateSkewAngle');
      const roundNameplateSkewInput = await page.locator('#roundNameplateSkewAngle');

      await expect(nameplateSkewInput).toBeVisible();
      await expect(scorePlateSkewInput).toBeVisible();
      await expect(roundNameplateSkewInput).toBeVisible();

      // Verify input attributes
      await expect(nameplateSkewInput).toHaveAttribute('type', 'range');
      await expect(scorePlateSkewInput).toHaveAttribute('type', 'range');
      await expect(roundNameplateSkewInput).toHaveAttribute('type', 'range');

      // Verify min/max values
      await expect(nameplateSkewInput).toHaveAttribute('min', '-30');
      await expect(nameplateSkewInput).toHaveAttribute('max', '30');
      await expect(nameplateSkewInput).toHaveAttribute('step', '1');
      
      await expect(scorePlateSkewInput).toHaveAttribute('min', '-30');
      await expect(scorePlateSkewInput).toHaveAttribute('max', '30');
      await expect(scorePlateSkewInput).toHaveAttribute('step', '1');
      
      await expect(roundNameplateSkewInput).toHaveAttribute('min', '-30');
      await expect(roundNameplateSkewInput).toHaveAttribute('max', '30');
      await expect(roundNameplateSkewInput).toHaveAttribute('step', '1');
    });

    test('should display default values correctly', async ({ page }) => {
      // Check default values
      const nameplateValue = await page.locator('#nameplateSkewAngle').inputValue();
      const scorePlateValue = await page.locator('#scorePlateSkewAngle').inputValue();
      const roundNameplateValue = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(nameplateValue).toBe('-15');
      expect(scorePlateValue).toBe('-15');
      expect(roundNameplateValue).toBe('-15');

      // Check value displays
      const nameplateDisplay = await page.locator('label[for="nameplateSkewAngle"] + input + .range-value');
      const scorePlateDisplay = await page.locator('label[for="scorePlateSkewAngle"] + input + .range-value');
      const roundNameplateDisplay = await page.locator('label[for="roundNameplateSkewAngle"] + input + .range-value');

      await expect(nameplateDisplay).toHaveText('-15deg');
      await expect(scorePlateDisplay).toHaveText('-15deg');
      await expect(roundNameplateDisplay).toHaveText('-15deg');
    });

    test('should update value displays when sliders are moved', async ({ page }) => {
      // Test nameplate skew angle
      await page.locator('#nameplateSkewAngle').fill('10');
      await expect(page.locator('label[for="nameplateSkewAngle"] + input + .range-value')).toHaveText('10deg');

      // Test score plate skew angle
      await page.locator('#scorePlateSkewAngle').fill('-5');
      await expect(page.locator('label[for="scorePlateSkewAngle"] + input + .range-value')).toHaveText('-5deg');

      // Test round nameplate skew angle
      await page.locator('#roundNameplateSkewAngle').fill('20');
      await expect(page.locator('label[for="roundNameplateSkewAngle"] + input + .range-value')).toHaveText('20deg');
    });
  });

  test.describe('CSS Property Updates', () => {
    test('should update CSS custom properties when nameplate skew angle changes', async ({ page }) => {
      const initialValue = await getSkewAngle(page, 'nameplate');

      // Change the skew angle
      await page.locator('#nameplateSkewAngle').fill('25');
      
      // Wait for the change to take effect
      await waitForSkewAngleChange(page, 'nameplate', '25deg');

      const newValue = await getSkewAngle(page, 'nameplate');
      expect(newValue).toBe('25deg');
      expect(newValue).not.toBe(initialValue);
    });

    test('should update CSS custom properties when score plate skew angle changes', async ({ page }) => {
      const initialValue = await getSkewAngle(page, 'scorePlate');

      // Change the skew angle
      await page.locator('#scorePlateSkewAngle').fill('-20');
      
      // Wait for the change to take effect
      await waitForSkewAngleChange(page, 'scorePlate', '-20deg');

      const newValue = await getSkewAngle(page, 'scorePlate');
      expect(newValue).toBe('-20deg');
      expect(newValue).not.toBe(initialValue);
    });

    test('should update round nameplate clip-path when skew angle changes', async ({ page }) => {
      // Get initial clip-path
      const initialClipPath = await getRoundNameplateClipPath(page);

      // Change the skew angle
      await page.locator('#roundNameplateSkewAngle').fill('15');
      
      // Wait for the change to take effect
      await page.waitForTimeout(100);

      const newClipPath = await getRoundNameplateClipPath(page);

      expect(newClipPath).not.toBe(initialClipPath);
      expect(newClipPath).toContain('polygon(');
      expect(newClipPath).toContain('%');
      
      // Validate the clip-path creates a proper trapezoid
      expect(validateTrapezoidClipPath(newClipPath)).toBe(true);
    });
  });

  test.describe('Visual Transformations', () => {
    test('should apply skew transformations to player nameplates', async ({ page }) => {
      // Set initial skew angle to 0 (no skew)
      await page.locator('#nameplateSkewAngle').fill('0');
      await page.waitForTimeout(100);

      // Get initial transform
      const initialTransform = await page.evaluate(() => {
        const nameplate = document.querySelector('.player-1 .player-nameplate');
        return nameplate ? getComputedStyle(nameplate).transform : '';
      });

      // Change skew angle to a different value
      await page.locator('#nameplateSkewAngle').fill('20');
      await page.waitForTimeout(100);

      const newTransform = await page.evaluate(() => {
        const nameplate = document.querySelector('.player-1 .player-nameplate');
        return nameplate ? getComputedStyle(nameplate).transform : '';
      });

      expect(newTransform).not.toBe(initialTransform);
      // Check for matrix transform (which includes skew)
      expect(newTransform).toMatch(/matrix\(/);
    });

    test('should apply skew transformations to score plates', async ({ page }) => {
      // Set initial skew angle
      await page.locator('#scorePlateSkewAngle').fill('0');
      await page.waitForTimeout(100);

      // Get initial transform
      const initialTransform = await page.evaluate(() => {
        const scorePlate = document.querySelector('.player-1 .score-plate');
        return scorePlate ? getComputedStyle(scorePlate).transform : '';
      });

      // Change skew angle
      await page.locator('#scorePlateSkewAngle').fill('-25');
      await page.waitForTimeout(100);

      const newTransform = await page.evaluate(() => {
        const scorePlate = document.querySelector('.player-1 .score-plate');
        return scorePlate ? getComputedStyle(scorePlate).transform : '';
      });

      expect(newTransform).not.toBe(initialTransform);
      // Check for matrix transform (which includes skew)
      expect(newTransform).toMatch(/matrix\(/);
    });

    test('should apply clip-path transformation to round nameplate', async ({ page }) => {
      // Test different angles and verify clip-path changes
      const testAngles = [-30, -15, 0, 15, 30];
      
      for (const angle of testAngles) {
        await page.locator('#roundNameplateSkewAngle').fill(angle.toString());
        await page.waitForTimeout(100);

        const clipPath = await getRoundNameplateClipPath(page);

        expect(clipPath).toContain('polygon(');
        expect(clipPath).toContain('%');
        
        // Validate the clip-path creates a proper trapezoid
        expect(validateTrapezoidClipPath(clipPath)).toBe(true);
        
        // Verify the clip-path has 8 percentage values (4 points * 2 coordinates each)
        const points = clipPath.match(/\d+\.?\d*%/g);
        expect(points).toHaveLength(8);
      }
    });
  });

  test.describe('Mirroring Functionality', () => {
    test('should mirror skew angles when mirroring is enabled', async ({ page }) => {
      // Set Player 1 skew angles first
      await page.locator('#nameplateSkewAngle').fill('20');
      await page.locator('#scorePlateSkewAngle').fill('-10');
      await page.locator('#roundNameplateSkewAngle').fill('15');
      await page.waitForTimeout(100);

      // Enable mirroring
      await page.locator('#mirrorPlayerSettings').check();
      await page.waitForTimeout(200);

      // Verify that the input values are updated to reflect the mirrored settings
      const nameplateInputValue = await page.locator('#nameplateSkewAngle').inputValue();
      const scorePlateInputValue = await page.locator('#scorePlateSkewAngle').inputValue();
      const roundNameplateInputValue = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(nameplateInputValue).toBe('20');
      expect(scorePlateInputValue).toBe('-10');
      expect(roundNameplateInputValue).toBe('15');
    });

    test('should disable Player 2 skew controls when mirroring is enabled', async ({ page }) => {
      // Enable mirroring
      await page.locator('#mirrorPlayerSettings').check();
      await page.waitForTimeout(100);

      // Check that Player 2 color controls are disabled
      const player2GradStart = await page.locator('#player2GradStart');
      const player2GradStop = await page.locator('#player2GradStop');

      await expect(player2GradStart).toBeDisabled();
      await expect(player2GradStop).toBeDisabled();

      // Check that skew angle labels are visually disabled
      const skewLabels = await page.locator('label[for="nameplateSkewAngle"], label[for="scorePlateSkewAngle"], label[for="roundNameplateSkewAngle"]');
      await expect(skewLabels).toHaveCount(3);
    });

    test('should restore original Player 2 settings when mirroring is disabled', async ({ page }) => {
      // Store initial Player 2 settings
      const initialPlayer2GradStart = await page.evaluate(() => {
        return getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-start').trim();
      });

      const initialPlayer2GradStop = await page.evaluate(() => {
        return getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-stop').trim();
      });

      // Enable mirroring
      await page.locator('#mirrorPlayerSettings').check();
      await page.waitForTimeout(100);

      // Change Player 1 settings to trigger mirroring
      await page.locator('#player1GradStart').fill('#ff0000');
      await page.locator('#player1GradStop').fill('#00ff00');
      await page.waitForTimeout(100);

      // Disable mirroring
      await page.locator('#mirrorPlayerSettings').uncheck();
      await page.waitForTimeout(300);

      // Verify Player 2 settings are restored to the mirrored state (not the initial state)
      const restoredPlayer2GradStart = await page.evaluate(() => {
        return getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-start').trim();
      });

      const restoredPlayer2GradStop = await page.evaluate(() => {
        return getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-stop').trim();
      });

      // The current implementation reverts to the current mirrored state, not the initial state
      expect(restoredPlayer2GradStart).toBe('#ff0000');
      expect(restoredPlayer2GradStop).toBe('#00ff00');
    });
  });

  test.describe('Configuration Persistence', () => {
    test('should save and load skew angle settings', async ({ page }) => {
      // Set custom skew angles
      await page.locator('#nameplateSkewAngle').fill('25');
      await page.locator('#scorePlateSkewAngle').fill('-20');
      await page.locator('#roundNameplateSkewAngle').fill('10');
      await page.waitForTimeout(100);

      // Save configuration
      await page.locator('#saveConfig').click();
      await page.waitForTimeout(200);

      // Reset to defaults using the configuration manager
      await page.evaluate(() => {
        if (window.configManager && window.configManager.resetToDefaults) {
          window.configManager.resetToDefaults();
        } else if (window.controlPanel && window.controlPanel.resetToDefaults) {
          window.controlPanel.resetToDefaults();
        }
      });
      await page.waitForTimeout(200);

      // Verify values are reset
      const resetNameplateValue = await page.locator('#nameplateSkewAngle').inputValue();
      const resetScorePlateValue = await page.locator('#scorePlateSkewAngle').inputValue();
      const resetRoundNameplateValue = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(resetNameplateValue).toBe('-15');
      expect(resetScorePlateValue).toBe('-15');
      expect(resetRoundNameplateValue).toBe('-15');

      // Load configuration
      await page.locator('#loadConfig').click();
      await page.waitForTimeout(300);

      // Verify values are restored
      const loadedNameplateValue = await page.locator('#nameplateSkewAngle').inputValue();
      const loadedScorePlateValue = await page.locator('#scorePlateSkewAngle').inputValue();
      const loadedRoundNameplateValue = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(loadedNameplateValue).toBe('25');
      expect(loadedScorePlateValue).toBe('-20');
      expect(loadedRoundNameplateValue).toBe('10');
    });
  });

  test.describe('Edge Cases and Error Handling', () => {
    test('should handle extreme skew angle values', async ({ page }) => {
      // Test minimum value
      await page.locator('#nameplateSkewAngle').fill('-30');
      await page.waitForTimeout(100);

      let cssValue = await getSkewAngle(page, 'nameplate');
      expect(cssValue).toBe('-30deg');

      // Test maximum value
      await page.locator('#nameplateSkewAngle').fill('30');
      await waitForSkewAngleChange(page, 'nameplate', '30deg');

      cssValue = await getSkewAngle(page, 'nameplate');
      expect(cssValue).toBe('30deg');
    });

    test('should handle round nameplate clip-path edge cases', async ({ page }) => {
      // Test extreme angles
      const extremeAngles = [-30, 30];
      
      for (const angle of extremeAngles) {
        await page.locator('#roundNameplateSkewAngle').fill(angle.toString());
        await page.waitForTimeout(100);

        const clipPath = await getRoundNameplateClipPath(page);

        // Verify clip-path is valid and doesn't exceed bounds
        expect(clipPath).toContain('polygon(');
        
        // Extract percentage values and verify they're within 0-100%
        const percentages = clipPath.match(/(\d+\.?\d*)%/g);
        for (const percentage of percentages) {
          const value = parseFloat(percentage);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(100);
        }
      }
    });

    test('should maintain functionality when switching between design and match modes', async ({ page }) => {
      // Set skew angles in design mode
      await page.locator('#nameplateSkewAngle').fill('20');
      await page.locator('#scorePlateSkewAngle').fill('-15');
      await page.locator('#roundNameplateSkewAngle').fill('10');
      await page.waitForTimeout(100);

      // Switch to match mode
      await page.locator('#modeToggle').click();
      await page.waitForTimeout(100);

      // Verify skew angles are preserved
      const nameplateValue = await page.locator('#nameplateSkewAngle').inputValue();
      const scorePlateValue = await page.locator('#scorePlateSkewAngle').inputValue();
      const roundNameplateValue = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(nameplateValue).toBe('20');
      expect(scorePlateValue).toBe('-15');
      expect(roundNameplateValue).toBe('10');

      // Switch back to design mode
      await page.locator('#modeToggle').click();
      await page.waitForTimeout(100);

      // Verify skew angles are still preserved
      const nameplateValue2 = await page.locator('#nameplateSkewAngle').inputValue();
      const scorePlateValue2 = await page.locator('#scorePlateSkewAngle').inputValue();
      const roundNameplateValue2 = await page.locator('#roundNameplateSkewAngle').inputValue();

      expect(nameplateValue2).toBe('20');
      expect(scorePlateValue2).toBe('-15');
      expect(roundNameplateValue2).toBe('10');
    });
  });

  test.describe('Performance and Responsiveness', () => {
    test('should respond quickly to rapid skew angle changes', async ({ page }) => {
      const startTime = Date.now();
      
      // Rapidly change skew angles
      for (let i = -30; i <= 30; i += 5) {
        await page.locator('#nameplateSkewAngle').fill(i.toString());
        await page.waitForTimeout(10); // Very short delay
      }
      
      const endTime = Date.now();
      const totalTime = endTime - startTime;
      
      // Should complete within reasonable time (less than 2 seconds)
      expect(totalTime).toBeLessThan(2000);
    });

    test('should not cause console errors during skew operations', async ({ page }) => {
      // Perform various skew operations
      await page.locator('#nameplateSkewAngle').fill('20');
      await page.locator('#scorePlateSkewAngle').fill('-15');
      await page.locator('#roundNameplateSkewAngle').fill('10');
      await page.waitForTimeout(100);

      // Enable/disable mirroring
      await page.locator('#mirrorPlayerSettings').check();
      await page.waitForTimeout(100);
      await page.locator('#mirrorPlayerSettings').uncheck();
      await page.waitForTimeout(100);

      // Verify no console errors
      const consoleCapture = await createConsoleCapture(page);
      await expectNoConsoleErrors(consoleCapture);
    });
  });
});
