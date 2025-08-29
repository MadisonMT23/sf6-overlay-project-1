/**
 * Configuration Event Handlers
 * OPTIMIZATION: Extracted from inline HTML for better separation and caching
 */

document.addEventListener('DOMContentLoaded', () => {
    // Auto-align checkbox handler
    const autoAlignCheckbox = document.getElementById('autoAlignEnabled');
    if (autoAlignCheckbox) {
        autoAlignCheckbox.addEventListener('change', (e) => {
            if (window.alignmentManager) {
                window.alignmentManager.autoAlignEnabled = e.target.checked;
                // Call auto-align immediately when enabled
                if (e.target.checked) {
                    window.alignmentManager.autoAlign();
                }
            }
        });
    }
    
    // Snap to grid checkbox handler
    const snapToGridCheckbox = document.getElementById('snapToGrid');
    if (snapToGridCheckbox) {
        snapToGridCheckbox.addEventListener('change', (e) => {
            if (window.dragManager) {
                window.dragManager.snapEnabled = e.target.checked;
            }
        });
    }
    
    // Save configuration button
    const saveConfigBtn = document.getElementById('saveConfig');
    if (saveConfigBtn) {
        saveConfigBtn.addEventListener('click', async () => {
            if (window.configManager) {
                // Check if preview mode is active
                const isPreviewActive = window.previewManager && window.previewManager.isActive();
                if (isPreviewActive) {
                    saveConfigBtn.textContent = 'Committing...';
                }
                
                try {
                    const result = await window.configManager.saveConfiguration();
                    saveConfigBtn.textContent = 'Design Saved!';
                    setTimeout(() => {
                        saveConfigBtn.textContent = 'Save Design';
                    }, 2000);
                } catch (error) {
                    console.error('Failed to save design:', error);
                    saveConfigBtn.textContent = 'Error!';
                    setTimeout(() => {
                        saveConfigBtn.textContent = 'Save Design';
                    }, 2000);
                }
            }
        });
    }
    
    // Load configuration button
    const loadConfigBtn = document.getElementById('loadConfig');
    if (loadConfigBtn) {
        loadConfigBtn.addEventListener('click', () => {
            if (window.configManager) {
                const success = window.configManager.loadConfiguration();
                loadConfigBtn.textContent = success ? 'Design Loaded!' : 'No Config';
                setTimeout(() => {
                    loadConfigBtn.textContent = 'Load Design';
                }, 2000);
            }
        });
    }
    
    // Export configuration button
    const exportConfigBtn = document.getElementById('exportConfig');
    if (exportConfigBtn) {
        exportConfigBtn.addEventListener('click', () => {
            if (window.configManager) {
                window.configManager.exportConfiguration();
                exportConfigBtn.textContent = 'Exported!';
                setTimeout(() => {
                    exportConfigBtn.textContent = 'Export JSON';
                }, 2000);
            }
        });
    }
    
    // Import configuration button
    const importConfigBtn = document.getElementById('importConfig');
    const importFileInput = document.getElementById('importFile');
    if (importConfigBtn && importFileInput) {
        importConfigBtn.addEventListener('click', () => {
            importFileInput.click();
        });
        
        importFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && window.configManager) {
                window.configManager.importConfiguration(file)
                    .then(() => {
                        importConfigBtn.textContent = 'Imported!';
                        setTimeout(() => {
                            importConfigBtn.textContent = 'Import JSON';
                        }, 2000);
                    })
                    .catch(() => {
                        importConfigBtn.textContent = 'Error!';
                        setTimeout(() => {
                            importConfigBtn.textContent = 'Import JSON';
                        }, 2000);
                    });
            }
            e.target.value = ''; // Reset file input
        });
    }
});