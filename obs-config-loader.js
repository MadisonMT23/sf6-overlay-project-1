/**
 * OBS Configuration Loader
 * Ensures proper configuration loading in OBS browser sources
 * Handles localStorage differences and caching issues
 */

class OBSConfigLoader {
    constructor() {
        this.isOBS = /OBS|Headless/.test(navigator.userAgent);
        this.configKey = 'sf6-overlay-config';
        this.fallbackConfig = this.getDefaultConfig();
        this.retryAttempts = 3;
        this.retryDelay = 1000;
        
        if (this.isOBS) {
            console.log('OBS environment detected, using OBS-specific config loader');
            this.initOBSMode();
        }
    }
    
    getDefaultConfig() {
        return {
            version: '1.0',
            timestamp: Date.now(),
            positions: {
                player1: { x: 50, y: 50 },
                player2: { x: 1650, y: 50 },
                timer: { x: 850, y: 50 }
            },
            dimensions: {
                nameplateWidth: 300,
                nameplateHeight: 60,
                scoreplateWidth: 100,
                scoreplateHeight: 60,
                roundPlateWidth: 200,
                roundPlateHeight: 60
            },
            cssProperties: {
                '--nameplate-width': '300px',
                '--nameplate-height': '60px',
                '--scoreplate-width': '100px',
                '--scoreplate-height': '60px',
                '--round-plate-width': '200px',
                '--round-plate-height': '60px',
                '--player1-x': '50px',
                '--player1-y': '50px',
                '--player2-x': '1650px',
                '--player2-y': '50px',
                '--round-nameplate-x': '850px',
                '--round-nameplate-y': '50px'
            },
            settings: {
                snapEnabled: false,
                gridSize: 20,
                autoAlignEnabled: false,
                alignmentGap: 10
            }
        };
    }
    
    initOBSMode() {
        // Add cache-busting parameter if not present
        if (!window.location.search.includes('_t=')) {
            const url = new URL(window.location.href);
            url.searchParams.set('_t', Date.now());
            window.history.replaceState({}, '', url.toString());
        }
        
        // Set up periodic configuration checks
        this.startPeriodicChecks();
        
        // Listen for storage events (in case config is updated from another tab)
        window.addEventListener('storage', (e) => {
            if (e.key === this.configKey) {
                console.log('Configuration updated from another tab, reloading...');
                this.loadConfiguration();
            }
        });
    }
    
    startPeriodicChecks() {
        // Check configuration every 5 seconds in OBS mode
        setInterval(() => {
            this.verifyConfiguration();
        }, 5000);
    }
    
    async loadConfiguration() {
        if (!this.isOBS) {
            // Use standard localStorage for non-OBS environments
            return this.loadFromLocalStorage();
        }
        
        // OBS-specific loading with retry logic
        for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
            try {
                console.log(`OBS config load attempt ${attempt}/${this.retryAttempts}`);
                
                const config = await this.loadFromLocalStorage();
                if (config) {
                    this.applyConfiguration(config);
                    console.log('OBS configuration loaded successfully');
                    return config;
                }
                
                // If no config found, try to load from URL parameters
                const urlConfig = this.loadFromURL();
                if (urlConfig) {
                    this.applyConfiguration(urlConfig);
                    console.log('OBS configuration loaded from URL parameters');
                    return urlConfig;
                }
                
                // Use fallback config
                this.applyConfiguration(this.fallbackConfig);
                console.log('OBS using fallback configuration');
                return this.fallbackConfig;
                
            } catch (error) {
                console.error(`OBS config load attempt ${attempt} failed:`, error);
                
                if (attempt < this.retryAttempts) {
                    await this.delay(this.retryDelay * attempt);
                } else {
                    console.error('All OBS config load attempts failed, using fallback');
                    this.applyConfiguration(this.fallbackConfig);
                    return this.fallbackConfig;
                }
            }
        }
    }
    
    loadFromLocalStorage() {
        try {
            const configData = localStorage.getItem(this.configKey);
            if (!configData) {
                return null;
            }
            
            const config = JSON.parse(configData);
            
            // Validate configuration structure
            if (!this.validateConfig(config)) {
                console.warn('Invalid configuration structure, using fallback');
                return null;
            }
            
            return config;
        } catch (error) {
            console.error('Error loading from localStorage:', error);
            return null;
        }
    }
    
    loadFromURL() {
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const configParam = urlParams.get('config');
            
            if (configParam) {
                const config = JSON.parse(decodeURIComponent(configParam));
                if (this.validateConfig(config)) {
                    return config;
                }
            }
        } catch (error) {
            console.error('Error loading from URL:', error);
        }
        
        return null;
    }
    
    validateConfig(config) {
        return config && 
               typeof config === 'object' && 
               config.version && 
               config.positions && 
               config.dimensions && 
               config.cssProperties;
    }
    
    applyConfiguration(config) {
        try {
            // Apply positions
            if (config.positions) {
                Object.entries(config.positions).forEach(([element, position]) => {
                    const el = document.querySelector(`[data-element="${element}"]`);
                    if (el) {
                        el.style.setProperty(`--${element}-x`, `${position.x}px`);
                        el.style.setProperty(`--${element}-y`, `${position.y}px`);
                    }
                });
            }
            
            // Apply dimensions
            if (config.dimensions) {
                Object.entries(config.dimensions).forEach(([property, value]) => {
                    document.documentElement.style.setProperty(`--${property}`, `${value}px`);
                });
            }
            
            // Apply CSS properties
            if (config.cssProperties) {
                Object.entries(config.cssProperties).forEach(([property, value]) => {
                    document.documentElement.style.setProperty(property, value);
                });
            }
            
            // Apply settings
            if (config.settings) {
                if (window.dragManager) {
                    window.dragManager.snapEnabled = config.settings.snapEnabled || false;
                    window.dragManager.gridSize = config.settings.gridSize || 20;
                }
                if (window.alignmentManager) {
                    window.alignmentManager.autoAlignEnabled = config.settings.autoAlignEnabled || false;
                    window.alignmentManager.alignmentGap = config.settings.alignmentGap || 10;
                }
            }
            
            console.log('Configuration applied successfully');
            
        } catch (error) {
            console.error('Error applying configuration:', error);
        }
    }
    
    async saveConfiguration(config) {
        if (!this.isOBS) {
            // Use standard localStorage for non-OBS environments
            return this.saveToLocalStorage(config);
        }
        
        // OBS-specific saving with retry logic
        for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
            try {
                console.log(`OBS config save attempt ${attempt}/${this.retryAttempts}`);
                
                const success = await this.saveToLocalStorage(config);
                if (success) {
                    console.log('OBS configuration saved successfully');
                    return true;
                }
                
            } catch (error) {
                console.error(`OBS config save attempt ${attempt} failed:`, error);
                
                if (attempt < this.retryAttempts) {
                    await this.delay(this.retryDelay * attempt);
                } else {
                    console.error('All OBS config save attempts failed');
                    return false;
                }
            }
        }
        
        return false;
    }
    
    saveToLocalStorage(config) {
        try {
            const configToSave = {
                ...config,
                timestamp: Date.now(),
                obsSaved: true
            };
            
            localStorage.setItem(this.configKey, JSON.stringify(configToSave));
            return true;
        } catch (error) {
            console.error('Error saving to localStorage:', error);
            return false;
        }
    }
    
    verifyConfiguration() {
        // Check if current configuration matches saved configuration
        const savedConfig = this.loadFromLocalStorage();
        if (!savedConfig) {
            return;
        }
        
        // Check if positions are correctly applied
        const currentPositions = {};
        const elements = ['player1', 'player2', 'timer'];
        
        elements.forEach(element => {
            const el = document.querySelector(`[data-element="${element}"]`);
            if (el) {
                const rect = el.getBoundingClientRect();
                currentPositions[element] = {
                    x: Math.round(rect.left),
                    y: Math.round(rect.top)
                };
            }
        });
        
        // Compare with saved positions
        const savedPositions = savedConfig.positions || {};
        let positionsMatch = true;
        
        Object.entries(savedPositions).forEach(([element, position]) => {
            const current = currentPositions[element];
            if (current && (Math.abs(current.x - position.x) > 5 || Math.abs(current.y - position.y) > 5)) {
                positionsMatch = false;
                console.warn(`Position mismatch for ${element}: saved=${position.x},${position.y}, current=${current.x},${current.y}`);
            }
        });
        
        if (!positionsMatch) {
            console.log('Position mismatch detected, reapplying configuration...');
            this.applyConfiguration(savedConfig);
        }
    }
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    // Export configuration for sharing between environments
    exportConfig() {
        const config = this.loadFromLocalStorage();
        if (config) {
            const configString = JSON.stringify(config, null, 2);
            const blob = new Blob([configString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.href = url;
            a.download = 'sf6-overlay-config.json';
            a.click();
            
            URL.revokeObjectURL(url);
            console.log('Configuration exported');
        }
    }
    
    // Import configuration from file
    importConfig(configData) {
        try {
            const config = JSON.parse(configData);
            if (this.validateConfig(config)) {
                this.saveToLocalStorage(config);
                this.applyConfiguration(config);
                console.log('Configuration imported and applied');
                return true;
            } else {
                console.error('Invalid configuration format');
                return false;
            }
        } catch (error) {
            console.error('Error importing configuration:', error);
            return false;
        }
    }
}

// Initialize OBS config loader when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.obsConfigLoader = new OBSConfigLoader();
    });
} else {
    window.obsConfigLoader = new OBSConfigLoader();
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = OBSConfigLoader;
}
