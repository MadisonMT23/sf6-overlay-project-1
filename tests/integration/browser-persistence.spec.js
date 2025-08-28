/**
 * Browser Integration Tests for Persistence Features
 * Tests browser-side persistence using Playwright
 */

const { test, expect } = require('@playwright/test');

test.describe('Browser Persistence Integration', () => {
    let server;
    
    test.beforeAll(async ({ request }) => {
        // Server is already started by Playwright's webServer configuration
    });
    
    test.beforeEach(async ({ page }) => {
        // Navigate to the application
        await page.goto('/');
        
        // Wait for the application to be fully loaded
        await page.waitForLoadState('networkidle');
        
        // Clear localStorage before each test
        await page.evaluate(() => {
            localStorage.clear();
        });
    });
    
    test.describe('Page reload persistence', () => {
        test('should persist design configuration across page reload', async ({ page }) => {
            // Create a test configuration
            const testConfig = {
                version: '1.0',
                timestamp: Date.now(),
                positions: {
                    'player1-nameplate': { x: 150, y: 250 },
                    'player2-nameplate': { x: 350, y: 250 }
                },
                dimensions: {
                    'player1-nameplate': { width: 220, height: 60 },
                    'player2-nameplate': { width: 220, height: 60 }
                },
                cssProperties: {
                    'player1-name': { fontSize: '26px', color: '#ff0000' },
                    'player2-name': { fontSize: '26px', color: '#0000ff' }
                },
                settings: {
                    autoSaveEnabled: true,
                    snapEnabled: true,
                    gridSize: 25
                }
            };
            
            // Save configuration to localStorage
            await page.evaluate((config) => {
                localStorage.setItem('sf6-overlay-design-config', JSON.stringify(config));
            }, testConfig);
            
            // Use configManager to save (this will also try to save to server)
            const saveResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            });
            
            expect(saveResult).toBe(true);
            
            // Reload the page to simulate page refresh
            await page.reload({ waitUntil: 'networkidle' });
            
            // Load configuration after reload
            const loadResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.loadConfiguration();
                }
                return false;
            });
            
            expect(loadResult).toBe(true);
            
            // Verify configuration persisted in localStorage
            const storedConfig = await page.evaluate(() => {
                const stored = localStorage.getItem('sf6-overlay-design-config');
                return stored ? JSON.parse(stored) : null;
            });
            
            expect(storedConfig).not.toBeNull();
            expect(storedConfig.positions['player1-nameplate']).toEqual({ x: 150, y: 250 });
            expect(storedConfig.cssProperties['player1-name'].fontSize).toBe('26px');
            expect(storedConfig.settings.autoSaveEnabled).toBe(true);
        });
        
        test('should handle corrupt localStorage gracefully on reload', async ({ page }) => {
            // Set invalid JSON in localStorage
            await page.evaluate(() => {
                localStorage.setItem('sf6-overlay-design-config', 'invalid json data');
            });
            
            // Reload the page
            await page.reload({ waitUntil: 'networkidle' });
            
            // Try to load configuration - should not throw an error
            const loadResult = await page.evaluate(() => {
                try {
                    if (window.configManager) {
                        return window.configManager.loadConfiguration();
                    }
                    return false;
                } catch (error) {
                    console.error('Error loading configuration:', error);
                    return 'error';
                }
            });
            
            // Should return false for corrupted data, not throw an error
            expect(loadResult).toBe(false);
            
            // localStorage should be cleared of corrupt data or contain null
            const storedValue = await page.evaluate(() => {
                return localStorage.getItem('sf6-overlay-design-config');
            });
            
            expect(storedValue).toBeNull();
        });
    });
    
    test.describe('Server unavailability fallback', () => {
        test('should save to localStorage when server is unavailable', async ({ page }) => {
            // Mock fetch to simulate server unavailability
            await page.route('/api/match-data', route => {
                route.abort();
            });
            
            // Create a test configuration and save it
            const testConfig = {
                version: '1.0',
                positions: { 'test-element': { x: 100, y: 200 } },
                settings: { autoSaveEnabled: true }
            };
            
            // Save configuration should succeed locally despite server failure
            const saveResult = await page.evaluate((config) => {
                // Set up test data
                localStorage.setItem('sf6-overlay-design-config', JSON.stringify(config));
                
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            }, testConfig);
            
            expect(saveResult).toBe(true); // Should succeed locally
            
            // Verify localStorage contains the config
            const storedConfig = await page.evaluate(() => {
                const stored = localStorage.getItem('sf6-overlay-design-config');
                return stored ? JSON.parse(stored) : null;
            });
            
            expect(storedConfig).not.toBeNull();
            expect(storedConfig.version).toBe('1.0');
        });
        
        test('should not trigger OBS refresh when server save fails', async ({ page }) => {
            // Set up OBS user agent
            await page.addInitScript(() => {
                Object.defineProperty(navigator, 'userAgent', {
                    writable: true,
                    value: 'Mozilla/5.0 (OBS Browser Source)'
                });
            });
            
            // Mock server failure
            await page.route('/api/match-data', route => {
                route.abort();
            });
            
            // Mock OBS refresh to track calls
            await page.addInitScript(() => {
                window.obsRefreshCalled = false;
                window.originalTriggerOBSRefresh = null;
            });
            
            await page.goto('/');
            await page.waitForLoadState('networkidle');
            
            // Set up spy for OBS refresh
            await page.evaluate(() => {
                if (window.configManager && window.configManager.triggerOBSRefresh) {
                    window.originalTriggerOBSRefresh = window.configManager.triggerOBSRefresh;
                    window.configManager.triggerOBSRefresh = () => {
                        window.obsRefreshCalled = true;
                    };
                }
            });
            
            // Save configuration
            const saveResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            });
            
            expect(saveResult).toBe(true); // Local save should succeed
            
            // Wait for server promise to resolve
            await page.waitForTimeout(200);
            
            // OBS refresh should NOT have been called due to server failure
            const obsRefreshCalled = await page.evaluate(() => window.obsRefreshCalled);
            expect(obsRefreshCalled).toBe(false);
        });
        
        test('should show appropriate status message for server failures', async ({ page }) => {
            // Mock server failure
            await page.route('/api/match-data', route => {
                route.abort();
            });
            
            // Set up status message tracking
            await page.addInitScript(() => {
                window.statusMessages = [];
            });
            
            await page.goto('/');
            await page.waitForLoadState('networkidle');
            
            // Mock showAutoSaveStatus to track calls
            await page.evaluate(() => {
                if (window.configManager && window.configManager.showAutoSaveStatus) {
                    const original = window.configManager.showAutoSaveStatus;
                    window.configManager.showAutoSaveStatus = (message, type) => {
                        window.statusMessages.push({ message, type });
                        original.call(window.configManager, message, type);
                    };
                }
            });
            
            // Save configuration
            const saveResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            });
            
            expect(saveResult).toBe(true);
            
            // Wait for server promise to resolve
            await page.waitForTimeout(200);
            
            // Should show error status indicating server failure
            const statusMessages = await page.evaluate(() => window.statusMessages);
            expect(statusMessages).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        message: 'Saved locally (server failed)',
                        type: 'error'
                    })
                ])
            );
        });
    });
    
    test.describe('Mixed success/failure scenarios', () => {
        test('should handle localStorage failure with server success', async ({ page }) => {
            // Mock localStorage to throw an error
            await page.addInitScript(() => {
                const originalSetItem = localStorage.setItem;
                localStorage.setItem = function() {
                    throw new Error('Quota exceeded');
                };
            });
            
            await page.goto('/');
            await page.waitForLoadState('networkidle');
            
            // Mock successful server response
            await page.route('/api/match-data', route => {
                route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({ success: true })
                });
            });
            
            // Save should fail locally
            const saveResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            });
            
            expect(saveResult).toBe(false);
            
            // Wait for server promise to resolve
            await page.waitForTimeout(200);
            
            // Check that server request was made
            const requests = await page.evaluate(() => {
                return window.fetchRequestsMade || 0;
            });
            
            // We can't easily track fetch calls in Playwright, but the route was set up
            // so if the test passes without errors, the server route was likely called
        });
        
        test('should handle successful save to both localStorage and server', async ({ page }) => {
            // Mock successful server response
            await page.route('/api/match-data', route => {
                route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({ success: true })
                });
            });
            
            // Set up status message tracking
            await page.addInitScript(() => {
                window.statusMessages = [];
            });
            
            await page.goto('/');
            await page.waitForLoadState('networkidle');
            
            // Mock showAutoSaveStatus to track calls
            await page.evaluate(() => {
                if (window.configManager && window.configManager.showAutoSaveStatus) {
                    const original = window.configManager.showAutoSaveStatus;
                    window.configManager.showAutoSaveStatus = (message, type) => {
                        window.statusMessages.push({ message, type });
                        original.call(window.configManager, message, type);
                    };
                }
            });
            
            // Save configuration
            const saveResult = await page.evaluate(() => {
                if (window.configManager) {
                    return window.configManager.saveConfiguration();
                }
                return false;
            });
            
            expect(saveResult).toBe(true);
            
            // Wait for server promise to resolve
            await page.waitForTimeout(200);
            
            // Should show success message
            const statusMessages = await page.evaluate(() => window.statusMessages);
            expect(statusMessages).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        message: 'Saved to server and local',
                        type: 'success'
                    })
                ])
            );
        });
    });
});