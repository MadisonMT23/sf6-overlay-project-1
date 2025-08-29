/**
 * SF6 Overlay Interactive Controls
 * Enables dragging, resizing, and live customization of overlay elements
 */

// Development mode check for console logging
const isDev = window.__DEV__ || location.hostname === 'localhost';

/**
 * Maps DOM elements to their CSS variable identifiers
 * @param {Element} element - The DOM element to identify
 * @returns {Object} Object containing positionVars, sizeVars, and elementKey
 */
function getElementIdentifiers(element) {
    // Check data-element attribute first (for nameplates)
    const dataElement = element.getAttribute('data-element');
    if (dataElement) {
        const prefix = dataElement;
        return {
            positionVars: [`--${prefix}-x`, `--${prefix}-y`],
            sizeVars: [`--nameplate-width`, `--nameplate-height`],
            elementKey: prefix
        };
    }
    
    // Fall back to class-based identification for score plates
    const playerElement = element.closest('.player-1, .player-2');
    if (element.classList.contains('score-plate')) {
        if (playerElement) {
            const playerNum = playerElement.classList.contains('player-1') ? 'player1' : 'player2';
            const prefix = `${playerNum}-scoreplate`;
            return {
                positionVars: [`--${prefix}-x`, `--${prefix}-y`],
                sizeVars: [`--scoreplate-width`, `--scoreplate-height`],
                elementKey: prefix
            };
        }
    }
    
    // Handle round nameplate (special case without player prefix)
    if (element.classList.contains('round-nameplate')) {
        return {
            positionVars: [`--round-nameplate-x`, `--round-nameplate-y`],
            sizeVars: [`--round-plate-width`, `--round-plate-height`],
            elementKey: 'round-nameplate'
        };
    }
    
    // Default fallback
    return {
        positionVars: ['--unknown-x', '--unknown-y'],
        sizeVars: ['--unknown-width', '--unknown-height'],
        elementKey: 'unknown'
    };
}

class DragManager {
    constructor() {
        this.isDragging = false;
        this.currentElement = null;
        this.startX = 0;
        this.startY = 0;
        this.initialX = 0;
        this.initialY = 0;
        this.elements = [];
        this.snapEnabled = false;
        this.gridSize = 10;
        
        // OPTIMIZATION: Cache DOM references
        this.overlayContainer = null;
        this.alignmentGuides = null;
        this.gridOverlay = null;

        this.init();
    }

    init() {
        // OPTIMIZATION: Cache frequently used DOM elements
        this.overlayContainer = document.querySelector('.overlay-container');
        this.alignmentGuides = document.querySelector('.alignment-guides');
        this.gridOverlay = document.getElementById('gridOverlay');
        
        // Select all draggable elements
        const draggableSelectors = [
            '.player-nameplate',
            '.score-plate', 
            '.round-nameplate'
        ];

        // Get all draggable elements
        draggableSelectors.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                this.elements.push(element);
                this.setupElement(element);
            });
        });

        // OPTIMIZATION: Bind global mouse events with passive listeners where possible
        document.addEventListener('mousemove', this.handleMouseMove.bind(this), { passive: false });
        document.addEventListener('mouseup', this.handleMouseUp.bind(this), { passive: true });

        // Prevent context menu on draggable elements using event delegation
        document.addEventListener('contextmenu', (e) => {
            if (this.elements.some(el => el.contains(e.target))) {
                e.preventDefault();
            }
        }, { passive: false });
        
        // Set up initial positions for all elements
        this.initializePositions();
    }
    
    initializePositions() {
        // Define initial positions for each element type
        const initialPositions = {
            'player1Name': { x: 50, y: 50 },
            'player2Name': { x: 870, y: 50 },  // Positioned from right
            'timer': { x: 460, y: 20 }  // Centered approximately
        };
        
        this.elements.forEach(element => {
            const dataElement = element.getAttribute('data-element');
            if (dataElement && initialPositions[dataElement]) {
                const pos = initialPositions[dataElement];
                this.convertToAbsolutePositioning(element);
                this.updateElementPosition(element, pos.x, pos.y);
            }
        });
    }

    setupElement(element) {
        // Add draggable class for styling
        element.classList.add('draggable');
        
        // Initialize position data
        element.dataset.x = '0';
        element.dataset.y = '0';
        
        // Add mousedown event listener
        element.addEventListener('mousedown', this.handleMouseDown.bind(this));
        
        // Ensure element can be positioned absolutely when needed
        if (getComputedStyle(element).position === 'static') {
            element.style.position = 'relative';
        }
    }

    handleMouseDown(e) {
        // Don't interfere with test panel interactions
        if (e.target.closest('.test-panel') || e.target.closest('[data-test-ignore]')) {
            return;
        }
        
        e.preventDefault();
        e.stopPropagation();

        this.isDragging = true;
        this.currentElement = e.currentTarget;

        // Store initial mouse position
        this.startX = e.clientX;
        this.startY = e.clientY;

        // Get current element position
        const currentX = parseFloat(this.currentElement.dataset.x) || 0;
        const currentY = parseFloat(this.currentElement.dataset.y) || 0;
        
        this.initialX = currentX;
        this.initialY = currentY;

        // Add dragging class for visual feedback
        this.currentElement.classList.add('dragging');
        document.body.classList.add('dragging-active');
        
        // Show drag guides
        this.showDragGuides();
        
        // Change cursor
        document.body.style.cursor = 'grabbing';
        
        // Convert to absolute positioning if not already
        this.convertToAbsolutePositioning(this.currentElement);
        
        // Prevent text selection during drag
        document.body.style.userSelect = 'none';
    }

    handleMouseMove(e) {
        if (!this.isDragging || !this.currentElement) return;

        e.preventDefault();

        // Calculate movement delta
        const deltaX = e.clientX - this.startX;
        const deltaY = e.clientY - this.startY;

        // Calculate new position
        let newX = this.initialX + deltaX;
        let newY = this.initialY + deltaY;

        // Apply snap-to-grid if enabled
        if (this.snapEnabled) {
            const snapped = this.snapToGrid(newX, newY);
            newX = snapped.x;
            newY = snapped.y;
        }

        // OPTIMIZATION: Use cached container reference
        const containerRect = this.overlayContainer.getBoundingClientRect();
        
        // Get element dimensions from computed style (not current position)
        const computedStyle = getComputedStyle(this.currentElement);
        const elementWidth = parseFloat(computedStyle.width) || this.currentElement.offsetWidth;
        const elementHeight = parseFloat(computedStyle.height) || this.currentElement.offsetHeight;
        
        // Calculate bounds to keep at least 50px of element visible
        const minVisibility = 50;
        const minX = -(elementWidth - minVisibility);
        const maxX = containerRect.width - minVisibility;
        const minY = -(elementHeight - minVisibility);
        const maxY = containerRect.height - minVisibility;

        const boundedX = Math.max(minX, Math.min(maxX, newX));
        const boundedY = Math.max(minY, Math.min(maxY, newY));

        // Update element position
        this.updateElementPosition(this.currentElement, boundedX, boundedY);
    }

    handleMouseUp(e) {
        if (!this.isDragging) return;

        this.isDragging = false;
        
        if (this.currentElement) {
            // Remove dragging class
            this.currentElement.classList.remove('dragging');
            
            // Position is already stored by updateElementPosition during drag
            // No need to parse transform - dataset.dragX/Y are already current
        }

        // Hide drag guides
        this.hideDragGuides();
        
        // Reset cursor and text selection
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.body.classList.remove('dragging-active');
        
        // Auto-alignment disabled to prevent unwanted nameplate movement
        // if (window.alignmentManager && this.currentElement && this.currentElement.classList.contains('score-plate')) {
        //     window.alignmentManager.autoAlign();
        // }
        
        this.currentElement = null;
    }

    convertToAbsolutePositioning(element) {
        // Get current computed position and container
        const rect = element.getBoundingClientRect();
        // OPTIMIZATION: Use cached container reference
        const containerRect = this.overlayContainer.getBoundingClientRect();
        
        // Store original parent and positioning
        if (!element.dataset.originalParent) {
            element.dataset.originalParent = 'true';
            
            // Calculate container-relative coordinates
            const containerRelativeX = rect.left - containerRect.left;
            const containerRelativeY = rect.top - containerRect.top;
            
            // Set absolute positioning at origin
            element.style.position = 'absolute';
            element.style.left = '0px';
            element.style.top = '0px';
            element.style.right = '';  // Clear any right positioning
            element.style.zIndex = '1000';
            
            // Initialize live CSS variables to match current visual position
            const identifiers = getElementIdentifiers(element);
            const [xVar, yVar] = identifiers.positionVars;
            document.documentElement.style.setProperty(xVar, containerRelativeX + 'px');
            document.documentElement.style.setProperty(yVar, containerRelativeY + 'px');
            
            // Use the current visual position as the drag offset
            this.updateElementPosition(element, containerRelativeX, containerRelativeY);
        }
    }

    updateElementPosition(element, x, y) {
        // Store position in dataset for internal tracking
        element.dataset.x = x;
        element.dataset.y = y;
        
        // Check if preview mode is active
        if (window.previewManager && window.previewManager.isActive()) {
            // Get element identifiers for CSS variable names
            const identifiers = getElementIdentifiers(element);
            const [xVar, yVar] = identifiers.positionVars;
            
            // Update preview variables instead of inline styles
            window.previewManager.set(`--preview-${identifiers.elementKey}-x`, x + 'px');
            window.previewManager.set(`--preview-${identifiers.elementKey}-y`, y + 'px');
        } else {
            // Default behavior: update inline styles when not in preview mode
            element.style.left = x + 'px';
            element.style.top = y + 'px';
        }
        
        // Preserve any extra transforms (like skew) while clearing drag transforms
        const extraTransform = getComputedStyle(element).getPropertyValue('--extra-transform');
        if (extraTransform && extraTransform !== 'none') {
            element.style.transform = extraTransform;
        } else {
            element.style.transform = '';
        }
        
        // Schedule auto-save when element positions are updated
        if (window.configManager) {
            window.configManager.scheduleAutoSave();
        }
    }

    // Public method to reset all elements to original positions
    resetPositions() {
        this.elements.forEach(element => {
            element.style.position = '';
            element.style.left = '';
            element.style.top = '';
            element.style.zIndex = '';
            element.style.margin = '';
            element.style.transform = '';
            element.dataset.x = '0';
            element.dataset.y = '0';
            delete element.dataset.originalParent;
            element.classList.remove('dragging');
        });
    }

    // Public method to get current positions of all elements
    getPositions() {
        const positions = {};
        this.elements.forEach((element, index) => {
            const className = element.className.split(' ').find(cls => 
                ['player-nameplate', 'score-plate', 'round-nameplate'].includes(cls)
            );
            const key = `${className}_${index}`;
            positions[key] = {
                x: parseFloat(element.dataset.x) || 0,
                y: parseFloat(element.dataset.y) || 0
            };
        });
        return positions;
    }

    // Public method to set positions for all elements
    setPositions(positions) {
        this.elements.forEach((element, index) => {
            const className = element.className.split(' ').find(cls => 
                ['player-nameplate', 'score-plate', 'round-nameplate'].includes(cls)
            );
            const key = `${className}_${index}`;
            
            if (positions[key]) {
                this.convertToAbsolutePositioning(element);
                this.updateElementPosition(element, positions[key].x, positions[key].y);
            }
        });
    }

    // Snap to grid functionality
    snapToGrid(x, y) {
        const snappedX = Math.round(x / this.gridSize) * this.gridSize;
        const snappedY = Math.round(y / this.gridSize) * this.gridSize;
        return { x: snappedX, y: snappedY };
    }

    // OPTIMIZATION: Use cached DOM references for guides
    showDragGuides() {
        if (this.alignmentGuides) {
            this.alignmentGuides.style.display = 'block';
            this.renderAlignmentGuides();
        }
        
        if (this.snapEnabled && this.gridOverlay) {
            this.gridOverlay.style.display = 'block';
        }
    }

    // Hide drag guides
    hideDragGuides() {
        if (this.alignmentGuides) {
            this.alignmentGuides.style.display = 'none';
            this.alignmentGuides.innerHTML = ''; // Clear guide lines
        }
        
        if (this.gridOverlay) {
            this.gridOverlay.style.display = 'none';
        }
    }

    // Render dynamic alignment guides
    renderAlignmentGuides() {
        if (!this.currentElement || !this.alignmentGuides) return;
        
        // OPTIMIZATION: Use cached container reference
        const containerRect = this.overlayContainer.getBoundingClientRect();
        
        // Clear existing guides
        this.alignmentGuides.innerHTML = '';
        
        // Center lines of the container
        const centerX = containerRect.width / 2;
        const centerY = containerRect.height / 2;
        
        // Create vertical center line
        const vCenterLine = document.createElement('div');
        vCenterLine.className = 'guide vertical-center';
        vCenterLine.style.cssText = `
            position: absolute;
            left: ${centerX}px;
            top: 0;
            width: 1px;
            height: 100vh;
            background: var(--guide-color);
            pointer-events: none;
        `;
        this.alignmentGuides.appendChild(vCenterLine);
        
        // Create horizontal center line
        const hCenterLine = document.createElement('div');
        hCenterLine.className = 'guide horizontal-center';
        hCenterLine.style.cssText = `
            position: absolute;
            left: 0;
            top: ${centerY}px;
            width: 100vw;
            height: 1px;
            background: var(--guide-color);
            pointer-events: none;
        `;
        this.alignmentGuides.appendChild(hCenterLine);
        
        // Add edge guides for other draggable elements
        this.elements.forEach(element => {
            if (element === this.currentElement) return;
            
            const rect = element.getBoundingClientRect();
            const relativeLeft = rect.left - containerRect.left;
            const relativeTop = rect.top - containerRect.top;
            
            // Create vertical edge guides
            [relativeLeft, relativeLeft + rect.width, relativeLeft + rect.width / 2].forEach((x, index) => {
                const guideLine = document.createElement('div');
                guideLine.className = `guide edge-guide vertical-${index}`;
                guideLine.style.cssText = `
                    position: absolute;
                    left: ${x}px;
                    top: 0;
                    width: 1px;
                    height: 100vh;
                    background: rgba(251, 191, 36, 0.3);
                    pointer-events: none;
                `;
                guides.appendChild(guideLine);
            });
            
            // Create horizontal edge guides
            [relativeTop, relativeTop + rect.height, relativeTop + rect.height / 2].forEach((y, index) => {
                const guideLine = document.createElement('div');
                guideLine.className = `guide edge-guide horizontal-${index}`;
                guideLine.style.cssText = `
                    position: absolute;
                    left: 0;
                    top: ${y}px;
                    width: 100vw;
                    height: 1px;
                    background: rgba(251, 191, 36, 0.3);
                    pointer-events: none;
                `;
                guides.appendChild(guideLine);
            });
        });
    }

    // Getters and setters for snap functionality
    get snapEnabled() {
        return this._snapEnabled || false;
    }

    set snapEnabled(value) {
        this._snapEnabled = value;
        document.documentElement.style.setProperty('--snap-enabled', value ? '1' : '0');
    }

    get gridSize() {
        return this._gridSize || 10;
    }

    set gridSize(value) {
        this._gridSize = value;
        document.documentElement.style.setProperty('--grid-size', value + 'px');
    }
    
    // Method to enable/disable drag functionality
    setEnabled(enabled) {
        this.elements.forEach(element => {
            if (enabled) {
                element.classList.add('draggable');
                element.style.pointerEvents = 'auto';
            } else {
                element.classList.remove('draggable');
                element.style.pointerEvents = 'none';
                // Ensure transforms are preserved when drag is disabled
                element.style.transform = getComputedStyle(element).getPropertyValue('--extra-transform') || 'none';
            }
        });
    }
}

/**
 * Resize Functionality for SF6 Overlay Elements
 * Enables resizing of player nameplates, score plates, and round nameplate
 */
class ResizeManager {
    constructor() {
        this.isResizing = false;
        this.currentElement = null;
        this.currentHandle = null;
        this.startX = 0;
        this.startY = 0;
        this.startWidth = 0;
        this.startHeight = 0;
        this.elements = [];

        this.init();
    }

    init() {
        // Select all resizable elements
        const resizableSelectors = [
            '.player-nameplate',
            '.score-plate', 
            '.round-nameplate'
        ];

        // Get all resizable elements and setup resize handles
        resizableSelectors.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                this.elements.push(element);
                this.setupElement(element);
            });
        });

        // Bind global mouse events
        document.addEventListener('mousemove', this.handleMouseMove.bind(this));
        document.addEventListener('mouseup', this.handleMouseUp.bind(this));
    }

    setupElement(element) {
        // Add resizable class for styling
        element.classList.add('resizable');
        
        // Create resize handles
        this.createResizeHandles(element);
    }

    createResizeHandles(element) {
        const handles = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
        
        handles.forEach(position => {
            const handle = document.createElement('div');
            handle.className = `resize-handle ${position}`;
            handle.dataset.position = position;
            
            // Add mousedown event listener
            handle.addEventListener('mousedown', this.handleMouseDown.bind(this));
            
            element.appendChild(handle);
        });
    }

    handleMouseDown(e) {
        e.preventDefault();
        e.stopPropagation(); // Prevent drag functionality from triggering

        this.isResizing = true;
        this.currentHandle = e.currentTarget;
        this.currentElement = this.currentHandle.parentElement;

        // Store initial mouse position
        this.startX = e.clientX;
        this.startY = e.clientY;

        // Get current element dimensions
        const rect = this.currentElement.getBoundingClientRect();
        this.startWidth = rect.width;
        this.startHeight = rect.height;

        // Add resizing class for visual feedback
        this.currentElement.classList.add('resizing');
        
        // Change cursor
        document.body.style.cursor = getComputedStyle(this.currentHandle).cursor;
        
        // Prevent text selection during resize
        document.body.style.userSelect = 'none';
    }

    handleMouseMove(e) {
        if (!this.isResizing || !this.currentElement || !this.currentHandle) return;

        e.preventDefault();

        // Calculate movement delta
        const deltaX = e.clientX - this.startX;
        const deltaY = e.clientY - this.startY;

        const position = this.currentHandle.dataset.position;
        let newWidth = this.startWidth;
        let newHeight = this.startHeight;

        // Calculate new dimensions based on handle position
        switch (position) {
            case 'bottom-right':
                newWidth = this.startWidth + deltaX;
                newHeight = this.startHeight + deltaY;
                break;
            case 'bottom-left':
                newWidth = this.startWidth - deltaX;
                newHeight = this.startHeight + deltaY;
                break;
            case 'top-right':
                newWidth = this.startWidth + deltaX;
                newHeight = this.startHeight - deltaY;
                break;
            case 'top-left':
                newWidth = this.startWidth - deltaX;
                newHeight = this.startHeight - deltaY;
                break;
        }

        // Apply minimum size constraints
        const minWidth = 50;
        const minHeight = 30;
        newWidth = Math.max(minWidth, newWidth);
        newHeight = Math.max(minHeight, newHeight);

        // Apply maximum size constraints for 1920x1080
        const maxWidth = 1920 * 0.8; // 1536px max width
        const maxHeight = 1080 * 0.8; // 864px max height
        newWidth = Math.min(maxWidth, newWidth);
        newHeight = Math.min(maxHeight, newHeight);

        // Apply snap-to-grid if enabled
        if (this.isSnapEnabled()) {
            const snapped = this.snapToGrid(newWidth, newHeight);
            newWidth = snapped.width;
            newHeight = snapped.height;
        }

        // Update element dimensions
        this.updateElementSize(this.currentElement, newWidth, newHeight);
    }

    handleMouseUp(e) {
        if (!this.isResizing) return;

        this.isResizing = false;
        
        if (this.currentElement) {
            // Remove resizing class
            this.currentElement.classList.remove('resizing');
        }

        // Reset cursor and text selection
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        
        // Auto-alignment disabled to prevent unwanted nameplate movement
        // if (window.alignmentManager && this.currentElement && this.currentElement.classList.contains('score-plate')) {
        //     window.alignmentManager.autoAlign();
        // }
        
        this.currentElement = null;
        this.currentHandle = null;
    }

    updateElementSize(element, width, height) {
        // Check if preview mode is active
        if (window.previewManager && window.previewManager.isActive()) {
            // Get element identifiers for CSS variable names
            const identifiers = getElementIdentifiers(element);
            const [widthVar, heightVar] = identifiers.sizeVars;
            
            // Update preview size variables instead of inline styles
            window.previewManager.set(`--preview-${widthVar.replace('--', '')}`, width + 'px');
            window.previewManager.set(`--preview-${heightVar.replace('--', '')}`, height + 'px');
        } else {
            // Default behavior: update inline styles when not in preview mode
            element.style.width = width + 'px';
            element.style.height = height + 'px';
        }
        
        // Check if mirroring is enabled and this is a Player 1 element
        if (window.controlPanel && window.controlPanel.isMirroringEnabled()) {
            this.mirrorSizeToPlayer2(element, width, height);
        }
        
        // Schedule auto-save when element sizes are updated
        if (window.configManager) {
            window.configManager.scheduleAutoSave();
        }
    }
    
    mirrorSizeToPlayer2(element, width, height) {
        // Determine if this is a Player 1 element and find the corresponding Player 2 element
        let player2Element = null;
        
        if (element.classList.contains('player-nameplate') && element.closest('.player-1')) {
            // This is Player 1 nameplate, find Player 2 nameplate
            player2Element = document.querySelector('.player-2 .player-nameplate');
        } else if (element.classList.contains('score-plate') && element.closest('.player-1')) {
            // This is Player 1 score plate, find Player 2 score plate
            player2Element = document.querySelector('.player-2 .score-plate');
        }
        
        if (player2Element) {
            // Check if preview mode is active
            if (window.previewManager && window.previewManager.isActive()) {
                // Get Player 2 element identifiers for CSS variable names
                const player2Identifiers = getElementIdentifiers(player2Element);
                const [widthVar, heightVar] = player2Identifiers.sizeVars;
                
                // Update preview size variables for Player 2 element
                window.previewManager.set(`--preview-${widthVar.replace('--', '')}`, width + 'px');
                window.previewManager.set(`--preview-${heightVar.replace('--', '')}`, height + 'px');
            } else {
                // Default behavior: update inline styles when not in preview mode
                player2Element.style.width = width + 'px';
                player2Element.style.height = height + 'px';
            }
            
            // Update the original settings to include size information
            if (window.controlPanel && window.controlPanel.originalPlayer2Settings) {
                if (element.classList.contains('player-nameplate')) {
                    window.controlPanel.originalPlayer2Settings.nameplateWidth = width;
                    window.controlPanel.originalPlayer2Settings.nameplateHeight = height;
                } else if (element.classList.contains('score-plate')) {
                    window.controlPanel.originalPlayer2Settings.scoreplateWidth = width;
                    window.controlPanel.originalPlayer2Settings.scoreplateHeight = height;
                }
            }
        }
    }

    // Snap to grid functionality for resizing
    snapToGrid(width, height) {
        const gridSize = this.getGridSize();
        const snappedWidth = Math.round(width / gridSize) * gridSize;
        const snappedHeight = Math.round(height / gridSize) * gridSize;
        return { width: snappedWidth, height: snappedHeight };
    }

    // Check if snap to grid is enabled
    isSnapEnabled() {
        return window.dragManager ? window.dragManager.snapEnabled : false;
    }

    // Get grid size from drag manager
    getGridSize() {
        return window.dragManager ? window.dragManager.gridSize : 10;
    }

    // Public method to reset all element sizes
    resetSizes() {
        this.elements.forEach(element => {
            element.style.width = '';
            element.style.height = '';
            element.classList.remove('resizing');
        });
    }
    
    // Method to enable/disable resize functionality
    setEnabled(enabled) {
        this.elements.forEach(element => {
            const handles = element.querySelectorAll('.resize-handle');
            handles.forEach(handle => {
                if (enabled) {
                    handle.style.display = 'block';
                    handle.style.pointerEvents = 'auto';
                } else {
                    handle.style.display = 'none';
                    handle.style.pointerEvents = 'none';
                }
            });
        });
    }
}

/**
 * Preview Manager for SF6 Overlay
 * Manages preview mode functionality allowing users to preview changes before committing them
 */
class PreviewManager {
    constructor() {
        this.isPreviewActive = false;
        this.previewValues = new Map();
        this.changedProperties = new Set();
    }

    /**
     * Enable preview mode - adds preview-mode class to body and sets internal active flag
     */
    enablePreview() {
        this.isPreviewActive = true;
        document.body.classList.add('preview-mode');
        if (isDev) console.log('Preview mode enabled');
    }

    /**
     * Disable preview mode - removes preview-mode class and clears preview state
     */
    disablePreview() {
        this.isPreviewActive = false;
        document.body.classList.remove('preview-mode');
        this.clearPreviewState();
        if (isDev) console.log('Preview mode disabled');
    }

    /**
     * Set a preview value for a CSS property
     * @param {string} property - The CSS property name (e.g., '--player1-grad-start')
     * @param {string} value - The value to set
     */
    set(property, value) {
        if (!this.isPreviewActive) return;

        // Store the preview value
        this.previewValues.set(property, value);
        this.changedProperties.add(property);

        // Convert live property to preview property
        const previewProperty = this.getPreviewPropertyName(property);
        
        // Update the preview CSS variable
        document.documentElement.style.setProperty(previewProperty, value);
        
        // Add .preview-active class to affected elements based on property namespace
        this.addPreviewActiveClass(property);
        
        if (isDev) console.log(`Preview property set: ${previewProperty} = ${value}`);
    }

    /**
     * Add .preview-active class to elements affected by the property
     * @param {string} property - The CSS property name
     */
    addPreviewActiveClass(property) {
        // Map properties to their affected elements
        if (property.includes('nameplate') || property.includes('player1-grad') || property.includes('player2-grad')) {
            document.querySelectorAll('.player-nameplate').forEach(el => {
                el.classList.add('preview-active');
            });
        }
        if (property.includes('scoreplate') || property.includes('score')) {
            document.querySelectorAll('.score-plate').forEach(el => {
                el.classList.add('preview-active');
            });
        }
        if (property.includes('round') || property.includes('roundplate')) {
            document.querySelectorAll('.round-nameplate').forEach(el => {
                el.classList.add('preview-active');
            });
        }
        if (property.includes('font') || property.includes('text')) {
            document.querySelectorAll('.player-name, .score, .round-text, .match-text').forEach(el => {
                el.classList.add('preview-active');
            });
        }
    }

    /**
     * Get a preview value or fallback to live value
     * @param {string} property - The CSS property name
     * @returns {string} The preview value or live value
     */
    get(property) {
        if (this.previewValues.has(property)) {
            return this.previewValues.get(property);
        }
        
        // Fallback to current live value
        return getComputedStyle(document.documentElement).getPropertyValue(property).trim();
    }

    /**
     * Commit all preview changes to live CSS variables
     */
    commitAll() {
        if (!this.isPreviewActive) return;

        if (isDev) console.log('Committing preview changes to live variables...');
        
        // Apply all preview changes to live variables
        this.previewValues.forEach((value, property) => {
            document.documentElement.style.setProperty(property, value);
        });

        // Clear preview state and disable preview mode
        this.disablePreview();
        
        if (isDev) console.log(`Committed ${this.previewValues.size} preview changes`);
    }

    /**
     * Discard all preview changes
     */
    discardAll() {
        if (!this.isPreviewActive) return;

        if (isDev) console.log('Discarding preview changes...');
        
        // Clear all preview CSS variables
        this.previewValues.forEach((value, property) => {
            const previewProperty = this.getPreviewPropertyName(property);
            document.documentElement.style.removeProperty(previewProperty);
        });

        // Clear preview state and disable preview mode
        this.disablePreview();
        
        if (isDev) console.log(`Discarded ${this.previewValues.size} preview changes`);
    }

    /**
     * Check if preview mode is currently active
     * @returns {boolean} True if preview mode is active
     */
    isActive() {
        return this.isPreviewActive;
    }

    /**
     * Get list of properties that have preview changes
     * @returns {Array<string>} Array of property names with preview changes
     */
    getChangedProperties() {
        return Array.from(this.changedProperties);
    }

    /**
     * Convert a live CSS property name to its preview equivalent
     * @param {string} property - The live property name (e.g., '--player1-grad-start')
     * @returns {string} The preview property name (e.g., '--preview-player1-grad-start')
     */
    getPreviewPropertyName(property) {
        if (property.startsWith('--preview-')) {
            return property; // Already a preview property
        }
        
        if (property.startsWith('--')) {
            return property.replace('--', '--preview-');
        }
        
        // Guard/warn for non '--' properties - edge case handling
        if (!property.startsWith('--')) {
            console.warn(`PreviewManager: Property "${property}" does not start with '--'. Preview mapping may be incorrect. Consider using declared fallbacks.`);
        }
        
        return `--preview-${property}`;
    }

    /**
     * Clear internal preview state
     */
    clearPreviewState() {
        // Clear all preview CSS variables
        this.previewValues.forEach((value, property) => {
            const previewProperty = this.getPreviewPropertyName(property);
            document.documentElement.style.removeProperty(previewProperty);
        });
        
        // Remove .preview-active classes from all elements
        this.removeAllPreviewActiveClasses();
        
        this.previewValues.clear();
        this.changedProperties.clear();
    }

    /**
     * Remove .preview-active class from all elements
     */
    removeAllPreviewActiveClasses() {
        document.querySelectorAll('.preview-active').forEach(el => {
            el.classList.remove('preview-active');
        });
    }

    /**
     * Toggle preview mode on/off
     */
    toggle() {
        if (this.isPreviewActive) {
            this.disablePreview();
        } else {
            this.enablePreview();
        }
    }
}

/**
 * Control Panel Functionality for SF6 Overlay
 * Manages the control panel UI and binds form inputs to CSS custom properties
 */
class ControlPanel {
    constructor() {
        this.panel = null;
        this.isCollapsed = true;
        this.inputs = {};

        this.init();
    }

    init() {
        // Get control panel elements
        this.panel = document.getElementById('controlPanel');
        const header = document.getElementById('controlPanelHeader');
        const toggle = document.getElementById('controlPanelToggle');

        if (!this.panel || !header || !toggle) {
            console.error('Control panel elements not found');
            return;
        }

        // Setup toggle functionality
        header.addEventListener('click', this.togglePanel.bind(this));
        toggle.addEventListener('click', (e) => {
            e.stopPropagation();
            this.togglePanel();
        });

        // Setup form inputs
        this.setupInputs();
        
        // Initialize CSS custom properties with current values
        this.initializeValues();
    }

    togglePanel() {
        this.isCollapsed = !this.isCollapsed;
        
        if (this.isCollapsed) {
            this.panel.classList.add('collapsed');
        } else {
            this.panel.classList.remove('collapsed');
        }
    }

    setupInputs() {
        // Color inputs
        this.setupColorInput('player1GradStart', '--player1-grad-start');
        this.setupColorInput('player1GradStop', '--player1-grad-stop');
        this.setupColorInput('player2GradStart', '--player2-grad-start');
        this.setupColorInput('player2GradStop', '--player2-grad-stop');
        this.setupColorInput('scorePlateGradStart', '--scoreplate-grad-start');
        this.setupColorInput('scorePlateGradStop', '--scoreplate-grad-stop');
        this.setupColorInput('roundPlateGradStart', '--roundplate-grad-start');
        this.setupColorInput('roundPlateGradStop', '--roundplate-grad-stop');
        this.setupColorInput('roundTextColor', '--round-text-color');

        // Font family input
        this.setupSelectInput('fontFamily', '--font-main');

        // Font size inputs (with range value display)
        this.setupRangeInput('fontSizeName', '--font-size-name', 'px');
        this.setupRangeInput('fontSizeScore', '--font-size-score', 'px');
        this.setupRangeInput('fontSizeRound', '--font-size-round', 'px');
        
        // Skew angle inputs (with degree display)
        this.setupRangeInput('nameplateSkewAngle', '--nameplate-skew-angle', 'deg');
        this.setupRangeInput('scorePlateSkewAngle', '--scoreplate-skew-angle', 'deg');
        this.setupRangeInput('roundNameplateSkewAngle', '--round-nameplate-skew-angle', 'deg');
        
        // Mirror player settings checkbox
        this.setupMirrorPlayerSettings();


    }

    setupColorInput(inputId, cssProperty) {
        const input = document.getElementById(inputId);
        if (!input) return;

        this.inputs[inputId] = { input, cssProperty, type: 'color' };
        
        input.addEventListener('input', (e) => {
            this.updateCSSProperty(cssProperty, e.target.value);
            
            // If this is a Player 1 color input and mirroring is enabled, update Player 2
            if (this.isMirroringEnabled() && (inputId === 'player1GradStart' || inputId === 'player1GradStop')) {
                this.mirrorPlayer1ToPlayer2();
            }
        });
    }

    setupSelectInput(inputId, cssProperty) {
        const input = document.getElementById(inputId);
        if (!input) return;

        this.inputs[inputId] = { input, cssProperty, type: 'select' };
        
        input.addEventListener('change', (e) => {
            this.updateCSSProperty(cssProperty, e.target.value);
        });
    }

    setupRangeInput(inputId, cssProperty, unit = '') {
        const input = document.getElementById(inputId);
        const valueDisplay = input?.parentElement.querySelector('.range-value');
        if (!input) return;

        this.inputs[inputId] = { input, cssProperty, type: 'range', unit, valueDisplay };
        
        input.addEventListener('input', (e) => {
            const value = e.target.value;
            const finalValue = unit ? value + unit : value;
            
            // Update CSS property for all inputs
            this.updateCSSProperty(cssProperty, finalValue);
            
            // Force update of transforms for skew angles
            if (inputId === 'nameplateSkewAngle') {
                this.updateNameplateTransforms(parseInt(value));
            } else if (inputId === 'scorePlateSkewAngle') {
                this.updateScorePlateTransforms(parseInt(value));
            } else if (inputId === 'roundNameplateSkewAngle') {
                this.updateRoundNameplateClipPath(parseInt(value));
            }
            
            if (valueDisplay) {
                valueDisplay.textContent = finalValue;
            }
            
            // If this is a skew angle input and mirroring is enabled, update Player 2
            if (this.isMirroringEnabled() && (inputId === 'nameplateSkewAngle' || inputId === 'scorePlateSkewAngle' || inputId === 'roundNameplateSkewAngle')) {
                this.mirrorPlayer1ToPlayer2();
            }
        });
    }
    
    updateNameplateTransforms(angle) {
        const nameplates = document.querySelectorAll('.player-nameplate');
        const nameTexts = document.querySelectorAll('.player-name');
        
        nameplates.forEach((nameplate, index) => {
            const isPlayer2 = nameplate.closest('.player-2');
            const skewValue = isPlayer2 ? -angle : angle;
            nameplate.style.transform = `skew(${skewValue}deg)`;
        });
        
        nameTexts.forEach((nameText, index) => {
            const isPlayer2 = nameText.closest('.player-2');
            const skewValue = isPlayer2 ? angle : -angle;
            nameText.style.transform = `skew(${skewValue}deg)`;
        });
    }
    
    updateScorePlateTransforms(angle) {
        const scorePlates = document.querySelectorAll('.score-plate');
        const scoreTexts = document.querySelectorAll('.score');
        
        scorePlates.forEach((scorePlate, index) => {
            const isPlayer2 = scorePlate.closest('.player-2');
            const skewValue = isPlayer2 ? -angle : angle;
            scorePlate.style.transform = `skew(${skewValue}deg)`;
        });
        
        scoreTexts.forEach((scoreText, index) => {
            const isPlayer2 = scoreText.closest('.player-2');
            const skewValue = isPlayer2 ? angle : -angle;
            scoreText.style.transform = `skew(${skewValue}deg)`;
        });
    }
    
    updateRoundNameplateClipPath(angle) {
        const roundNameplate = document.querySelector('.round-nameplate');
        if (!roundNameplate) return;
        
        // Convert angle to a percentage offset for the trapezoidal shape
        // For an isosceles trapezoid, we need to create a shape where:
        // - The left side angles inward/outward based on the angle
        // - The right side angles in the opposite direction (mirrored)
        // This creates a proper isosceles trapezoid effect
        const sideOffset = (angle / 30) * 15; // Scale angle to percentage offset (max 15%)
        
        // Create isosceles trapezoid shape:
        // - Top edge: angled based on the angle parameter
        // - Left side: vertical
        // - Right side: vertical  
        // - Bottom edge: angled in the opposite direction to maintain the skew effect
        const topLeft = Math.max(0, Math.min(100, 0 + sideOffset));
        const topRight = Math.max(0, Math.min(100, 100 - sideOffset));
        const bottomLeft = Math.max(0, Math.min(100, 0 - sideOffset));
        const bottomRight = Math.max(0, Math.min(100, 100 + sideOffset));
        
        const clipPath = `polygon(
            ${topLeft}% 0%, 
            ${topRight}% 0%, 
            ${bottomRight}% 100%, 
            ${bottomLeft}% 100%
        )`;
        
        roundNameplate.style.clipPath = clipPath;
    }
    
    setupMirrorPlayerSettings() {
        const checkbox = document.getElementById('mirrorPlayerSettings');
        if (!checkbox) return;
        
        // Set initial state
        checkbox.checked = false;
        
        // Store original Player 2 settings (only captured once when first enabled)
        this.originalPlayer2Settings = null;
        this.hasBeenEnabledBefore = false;
        
        // Add event listener
        checkbox.addEventListener('change', (e) => {
            if (e.target.checked) {
                // Store original Player 2 settings only if this is the first time enabling
                if (!this.hasBeenEnabledBefore) {
                    // Get current Player 2 element sizes
                    const player2Nameplate = document.querySelector('.player-2 .player-nameplate');
                    const player2ScorePlate = document.querySelector('.player-2 .score-plate');
                    
                    this.originalPlayer2Settings = {
                        gradStart: getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-start').trim(),
                        gradStop: getComputedStyle(document.documentElement).getPropertyValue('--player2-grad-stop').trim(),
                        nameplateSkewAngle: getComputedStyle(document.documentElement).getPropertyValue('--nameplate-skew-angle').trim(),
                        scoreplateSkewAngle: getComputedStyle(document.documentElement).getPropertyValue('--scoreplate-skew-angle').trim(),
                        roundNameplateSkewAngle: getComputedStyle(document.documentElement).getPropertyValue('--round-nameplate-skew-angle').trim(),
                        nameplateWidth: player2Nameplate ? parseInt(player2Nameplate.style.width) || 0 : 0,
                        nameplateHeight: player2Nameplate ? parseInt(player2Nameplate.style.height) || 0 : 0,
                        scoreplateWidth: player2ScorePlate ? parseInt(player2ScorePlate.style.width) || 0 : 0,
                        scoreplateHeight: player2ScorePlate ? parseInt(player2ScorePlate.style.height) || 0 : 0
                    };
                    this.hasBeenEnabledBefore = true;
                }
                
                // Mirror Player 1 settings to Player 2
                const player1Start = getComputedStyle(document.documentElement).getPropertyValue('--player1-grad-start').trim();
                const player1Stop = getComputedStyle(document.documentElement).getPropertyValue('--player1-grad-stop').trim();
                
                this.updateCSSProperty('--player2-grad-start', player1Start);
                this.updateCSSProperty('--player2-grad-stop', player1Stop);
                
                // Update Player 2 color inputs to match
                const player2StartInput = document.getElementById('player2GradStart');
                const player2StopInput = document.getElementById('player2GradStop');
                if (player2StartInput) player2StartInput.value = player1Start;
                if (player2StopInput) player2StopInput.value = player1Stop;
                
                // Disable Player 2 controls
                this.disablePlayer2Controls();
                
                console.log('Player settings mirrored: Player 2 now matches Player 1');
            } else {
                // Revert Player 2 settings to original values (only if we have them)
                if (this.originalPlayer2Settings) {
                    this.updateCSSProperty('--player2-grad-start', this.originalPlayer2Settings.gradStart);
                    this.updateCSSProperty('--player2-grad-stop', this.originalPlayer2Settings.gradStop);
                    this.updateCSSProperty('--nameplate-skew-angle', this.originalPlayer2Settings.nameplateSkewAngle);
                    this.updateCSSProperty('--scoreplate-skew-angle', this.originalPlayer2Settings.scoreplateSkewAngle);
                    this.updateCSSProperty('--round-nameplate-skew-angle', this.originalPlayer2Settings.roundNameplateSkewAngle);
                    
                    // Update Player 2 color inputs to match original values
                    const player2StartInput = document.getElementById('player2GradStart');
                    const player2StopInput = document.getElementById('player2GradStop');
                    if (player2StartInput) player2StartInput.value = this.originalPlayer2Settings.gradStart;
                    if (player2StopInput) player2StopInput.value = this.originalPlayer2Settings.gradStop;
                    
                    // Update Player 2 skew angle inputs to match original values
                    const nameplateSkewInput = document.getElementById('nameplateSkewAngle');
                    const scoreplateSkewInput = document.getElementById('scorePlateSkewAngle');
                    const roundNameplateSkewInput = document.getElementById('roundNameplateSkewAngle');
                    if (nameplateSkewInput) {
                        const numericValue = this.originalPlayer2Settings.nameplateSkewAngle.replace('deg', '');
                        nameplateSkewInput.value = numericValue;
                        const valueDisplay = nameplateSkewInput.parentElement.querySelector('.range-value');
                        if (valueDisplay) valueDisplay.textContent = this.originalPlayer2Settings.nameplateSkewAngle;
                    }
                    if (scoreplateSkewInput) {
                        const numericValue = this.originalPlayer2Settings.scoreplateSkewAngle.replace('deg', '');
                        scoreplateSkewInput.value = numericValue;
                        const valueDisplay = scoreplateSkewInput.parentElement.querySelector('.range-value');
                        if (valueDisplay) valueDisplay.textContent = this.originalPlayer2Settings.scoreplateSkewAngle;
                    }
                    if (roundNameplateSkewInput) {
                        const numericValue = this.originalPlayer2Settings.roundNameplateSkewAngle.replace('deg', '');
                        roundNameplateSkewInput.value = numericValue;
                        const valueDisplay = roundNameplateSkewInput.parentElement.querySelector('.range-value');
                        if (valueDisplay) valueDisplay.textContent = this.originalPlayer2Settings.roundNameplateSkewAngle;
                    }
                    
                    // Restore original Player 2 element sizes
                    const player2Nameplate = document.querySelector('.player-2 .player-nameplate');
                    const player2ScorePlate = document.querySelector('.player-2 .score-plate');
                    
                    if (player2Nameplate && this.originalPlayer2Settings.nameplateWidth > 0) {
                        player2Nameplate.style.width = this.originalPlayer2Settings.nameplateWidth + 'px';
                        player2Nameplate.style.height = this.originalPlayer2Settings.nameplateHeight + 'px';
                    }
                    
                    if (player2ScorePlate && this.originalPlayer2Settings.scoreplateWidth > 0) {
                        player2ScorePlate.style.width = this.originalPlayer2Settings.scoreplateWidth + 'px';
                        player2ScorePlate.style.height = this.originalPlayer2Settings.scoreplateHeight + 'px';
                    }
                    
                    console.log('Player 2 settings reverted to original values');
                }
                
                // Re-enable Player 2 controls
                this.enablePlayer2Controls();
            }
        });
    }
    
    disablePlayer2Controls() {
        const player2Controls = [
            'player2GradStart',
            'player2GradStop'
        ];
        
        player2Controls.forEach(controlId => {
            const control = document.getElementById(controlId);
            if (control) {
                control.disabled = true;
                control.style.opacity = '0.5';
                control.style.cursor = 'not-allowed';
            }
        });
        
        // Also disable the labels
        const player2Labels = document.querySelectorAll('label[for="player2GradStart"], label[for="player2GradStop"]');
        player2Labels.forEach(label => {
            label.style.opacity = '0.5';
            label.style.cursor = 'not-allowed';
        });
        
        // Disable skew angle controls since they affect both players
        const skewControls = [
            'nameplateSkewAngle',
            'scorePlateSkewAngle',
            'roundNameplateSkewAngle'
        ];
        
        skewControls.forEach(controlId => {
            const control = document.getElementById(controlId);
            if (control) {
                control.disabled = true;
                control.style.opacity = '0.5';
                control.style.cursor = 'not-allowed';
            }
        });
        
        // Also disable the skew angle labels
        const skewLabels = document.querySelectorAll('label[for="nameplateSkewAngle"], label[for="scorePlateSkewAngle"], label[for="roundNameplateSkewAngle"]');
        skewLabels.forEach(label => {
            label.style.opacity = '0.5';
            label.style.cursor = 'not-allowed';
        });
    }
    
    enablePlayer2Controls() {
        const player2Controls = [
            'player2GradStart',
            'player2GradStop'
        ];
        
        player2Controls.forEach(controlId => {
            const control = document.getElementById(controlId);
            if (control) {
                control.disabled = false;
                control.style.opacity = '1';
                control.style.cursor = 'pointer';
            }
        });
        
        // Also enable the labels
        const player2Labels = document.querySelectorAll('label[for="player2GradStart"], label[for="player2GradStop"]');
        player2Labels.forEach(label => {
            label.style.opacity = '1';
            label.style.cursor = 'default';
        });
        
        // Re-enable skew angle controls
        const skewControls = [
            'nameplateSkewAngle',
            'scorePlateSkewAngle',
            'roundNameplateSkewAngle'
        ];
        
        skewControls.forEach(controlId => {
            const control = document.getElementById(controlId);
            if (control) {
                control.disabled = false;
                control.style.opacity = '1';
                control.style.cursor = 'pointer';
            }
        });
        
        // Also re-enable the skew angle labels
        const skewLabels = document.querySelectorAll('label[for="nameplateSkewAngle"], label[for="scorePlateSkewAngle"], label[for="roundNameplateSkewAngle"]');
        skewLabels.forEach(label => {
            label.style.opacity = '1';
            label.style.cursor = 'default';
        });
    }
    
    isMirroringEnabled() {
        const checkbox = document.getElementById('mirrorPlayerSettings');
        return checkbox ? checkbox.checked : false;
    }
    
    mirrorPlayer1ToPlayer2() {
        // Get current Player 1 values
        const player1Start = getComputedStyle(document.documentElement).getPropertyValue('--player1-grad-start').trim();
        const player1Stop = getComputedStyle(document.documentElement).getPropertyValue('--player1-grad-stop').trim();
        const player1NameplateSkew = getComputedStyle(document.documentElement).getPropertyValue('--nameplate-skew-angle').trim();
        const player1ScoreplateSkew = getComputedStyle(document.documentElement).getPropertyValue('--scoreplate-skew-angle').trim();
        const player1RoundNameplateSkew = getComputedStyle(document.documentElement).getPropertyValue('--round-nameplate-skew-angle').trim();
        
        // Update Player 2 CSS properties
        this.updateCSSProperty('--player2-grad-start', player1Start);
        this.updateCSSProperty('--player2-grad-stop', player1Stop);
        this.updateCSSProperty('--nameplate-skew-angle', player1NameplateSkew);
        this.updateCSSProperty('--scoreplate-skew-angle', player1ScoreplateSkew);
        this.updateCSSProperty('--round-nameplate-skew-angle', player1RoundNameplateSkew);
        
        // Update Player 2 color inputs to match
        const player2StartInput = document.getElementById('player2GradStart');
        const player2StopInput = document.getElementById('player2GradStop');
        if (player2StartInput) player2StartInput.value = player1Start;
        if (player2StopInput) player2StopInput.value = player1Stop;
        
        // Update Player 2 skew angle inputs to match
        const nameplateSkewInput = document.getElementById('nameplateSkewAngle');
        const scoreplateSkewInput = document.getElementById('scorePlateSkewAngle');
        const roundNameplateSkewInput = document.getElementById('roundNameplateSkewAngle');
        if (nameplateSkewInput) {
            const numericValue = player1NameplateSkew.replace('deg', '');
            nameplateSkewInput.value = numericValue;
            const valueDisplay = nameplateSkewInput.parentElement.querySelector('.range-value');
            if (valueDisplay) valueDisplay.textContent = player1NameplateSkew;
        }
        if (scoreplateSkewInput) {
            const numericValue = player1ScoreplateSkew.replace('deg', '');
            scoreplateSkewInput.value = numericValue;
            const valueDisplay = scoreplateSkewInput.parentElement.querySelector('.range-value');
            if (valueDisplay) valueDisplay.textContent = player1ScoreplateSkew;
        }
        if (roundNameplateSkewInput) {
            const numericValue = player1RoundNameplateSkew.replace('deg', '');
            roundNameplateSkewInput.value = numericValue;
            const valueDisplay = roundNameplateSkewInput.parentElement.querySelector('.range-value');
            if (valueDisplay) valueDisplay.textContent = player1RoundNameplateSkew;
            // Update the clip-path for the round nameplate
            this.updateRoundNameplateClipPath(parseInt(numericValue));
        }
        
        // Update transforms to reflect the new skew angles
        const nameplateNumericValue = parseInt(player1NameplateSkew.replace('deg', ''));
        const scoreplateNumericValue = parseInt(player1ScoreplateSkew.replace('deg', ''));
        this.updateNameplateTransforms(nameplateNumericValue);
        this.updateScorePlateTransforms(scoreplateNumericValue);
        
        // Mirror Player 1 element sizes to Player 2
        const player1Nameplate = document.querySelector('.player-1 .player-nameplate');
        const player1ScorePlate = document.querySelector('.player-1 .score-plate');
        const player2Nameplate = document.querySelector('.player-2 .player-nameplate');
        const player2ScorePlate = document.querySelector('.player-2 .score-plate');
        
        if (player1Nameplate && player2Nameplate) {
            const width = player1Nameplate.style.width;
            const height = player1Nameplate.style.height;
            if (width) player2Nameplate.style.width = width;
            if (height) player2Nameplate.style.height = height;
        }
        
        if (player1ScorePlate && player2ScorePlate) {
            const width = player1ScorePlate.style.width;
            const height = player1ScorePlate.style.height;
            if (width) player2ScorePlate.style.width = width;
            if (height) player2ScorePlate.style.height = height;
        }
        
        // Update the original settings to reflect the current mirrored state
        // This ensures that when mirroring is disabled, it reverts to the current state, not the initial state
        if (this.originalPlayer2Settings) {
            this.originalPlayer2Settings.gradStart = player1Start;
            this.originalPlayer2Settings.gradStop = player1Stop;
            this.originalPlayer2Settings.nameplateSkewAngle = player1NameplateSkew;
            this.originalPlayer2Settings.scoreplateSkewAngle = player1ScoreplateSkew;
            this.originalPlayer2Settings.roundNameplateSkewAngle = player1RoundNameplateSkew;
            
            // Update size information in original settings
            if (player1Nameplate) {
                this.originalPlayer2Settings.nameplateWidth = parseInt(player1Nameplate.style.width) || 0;
                this.originalPlayer2Settings.nameplateHeight = parseInt(player1Nameplate.style.height) || 0;
            }
            if (player1ScorePlate) {
                this.originalPlayer2Settings.scoreplateWidth = parseInt(player1ScorePlate.style.width) || 0;
                this.originalPlayer2Settings.scoreplateHeight = parseInt(player1ScorePlate.style.height) || 0;
            }
        }
    }

    updateCSSProperty(property, value) {
        // Check if preview mode is active and delegate to PreviewManager
        if (window.previewManager && window.previewManager.isActive()) {
            window.previewManager.set(property, value);
        } else {
            // Use existing direct CSS property update
            document.documentElement.style.setProperty(property, value);
        }
        
        // Run any shared side-effects after setting either preview or live properties
        // This ensures transforms and other follow-up logic always runs
        this.runSharedSideEffects(property, value);
        
        // Schedule auto-save when CSS properties are updated
        if (window.configManager) {
            window.configManager.scheduleAutoSave();
        }
    }

    runSharedSideEffects(property, value) {
        // Handle transform updates that need to run regardless of preview/live mode
        if (property === '--nameplate-skew-angle') {
            const numericValue = parseInt(value.replace('deg', ''));
            if (!isNaN(numericValue)) {
                this.updateNameplateTransforms(numericValue);
            }
        } else if (property === '--scoreplate-skew-angle') {
            const numericValue = parseInt(value.replace('deg', ''));
            if (!isNaN(numericValue)) {
                this.updateScorePlateTransforms(numericValue);
            }
        } else if (property === '--round-nameplate-skew-angle') {
            const numericValue = parseInt(value.replace('deg', ''));
            if (!isNaN(numericValue)) {
                this.updateRoundNameplateClipPath(numericValue);
            }
        }
    }

    initializeValues() {
        // Set initial values for all inputs based on current CSS custom properties
        Object.entries(this.inputs).forEach(([inputId, config]) => {
            const { input, cssProperty, type, unit } = config;
            const currentValue = getComputedStyle(document.documentElement)
                .getPropertyValue(cssProperty).trim();
            
            if (currentValue) {
                if (type === 'range' && unit) {
                    // Remove unit from current value for range inputs
                    const numericValue = currentValue.replace(unit, '');
                    input.value = numericValue;
                    if (config.valueDisplay) {
                        config.valueDisplay.textContent = currentValue;
                    }
                } else {
                    input.value = currentValue;
                }
            }
        });
        
        // Initialize transforms based on current skew angles
        const nameplateSkewInput = document.getElementById('nameplateSkewAngle');
        const scorePlateSkewInput = document.getElementById('scorePlateSkewAngle');
        const roundNameplateSkewInput = document.getElementById('roundNameplateSkewAngle');
        
        if (nameplateSkewInput) {
            this.updateNameplateTransforms(parseInt(nameplateSkewInput.value));
        }
        if (scorePlateSkewInput) {
            this.updateScorePlateTransforms(parseInt(scorePlateSkewInput.value));
        }
        if (roundNameplateSkewInput) {
            this.updateRoundNameplateClipPath(parseInt(roundNameplateSkewInput.value));
        }
    }

    // Public method to reset all values to defaults
    resetToDefaults() {
        // Reset CSS custom properties to their default values (optimized for 1920x1080)
        const defaults = {
            '--player1-grad-start': '#1e3a8a',
            '--player1-grad-stop': '#2563eb',
            '--player2-grad-start': '#dc2626',
            '--player2-grad-stop': '#ef4444',
            '--scoreplate-grad-start': '#2a2a2a',
            '--scoreplate-grad-stop': '#000000',
            '--roundplate-grad-start': '#fbbf24',
            '--roundplate-grad-stop': '#f59e0b',
            '--round-text-color': '#1f2937',
            '--font-main': "'Arial', 'Helvetica', sans-serif",
            '--font-size-name': '22px',
            '--font-size-score': '28px',
            '--font-size-round': '18px',
            '--nameplate-skew-angle': '-15deg',
            '--scoreplate-skew-angle': '-15deg',
            '--round-nameplate-skew-angle': '-15deg'
        };

        Object.entries(defaults).forEach(([property, value]) => {
            this.updateCSSProperty(property, value);
        });

        // Update input values to match defaults
        this.initializeValues();
        
        // Reset transforms to default values
        this.updateNameplateTransforms(-15);
        this.updateScorePlateTransforms(-15);
        this.updateRoundNameplateClipPath(-15);
    }
}

/**
 * Mode Manager for SF6 Overlay
 * Handles switching between Design Mode and Match Mode
 */
class ModeManager {
    constructor() {
        this.currentMode = 'design'; // 'design' or 'match'
        this.modeToggle = null;
        this.matchPanel = null;
        this.matchPanelToggle = null;
        
        this.init();
    }
    
    init() {
        this.modeToggle = document.getElementById('modeToggle');
        this.matchPanel = document.getElementById('matchPanel');
        this.matchPanelToggle = document.getElementById('matchPanelToggle');
        
        if (isDev) console.log('ModeManager init:', {
            modeToggle: !!this.modeToggle,
            matchPanel: !!this.matchPanel,
            matchPanelToggle: !!this.matchPanelToggle
        });
        
        if (!this.modeToggle) {
            console.error('Mode toggle button not found');
            return;
        }
        
        // Set up mode toggle
        this.modeToggle.addEventListener('click', () => {
            if (isDev) console.log('Mode toggle clicked');
            this.toggleMode();
        });
        
        // Set up match panel toggle
        if (this.matchPanelToggle && this.matchPanel) {
            this.matchPanelToggle.addEventListener('click', (e) => {
                e.stopPropagation();
                if (isDev) console.log('Match panel toggle clicked');
                this.toggleMatchPanel();
            });
            
            this.matchPanel.addEventListener('click', (e) => {
                if (e.target === this.matchPanel) {
                    this.toggleMatchPanel();
                }
            });
        } else {
            console.error('Match panel elements not found:', {
                matchPanel: !!this.matchPanel,
                matchPanelToggle: !!this.matchPanelToggle
            });
        }
        
        // Initialize in design mode
        this.setMode('design');
    }
    
    toggleMode() {
        const newMode = this.currentMode === 'design' ? 'match' : 'design';
        this.setMode(newMode);
    }
    
    setMode(mode) {
        this.currentMode = mode;
        
        // Update body class using classList to preserve existing classes
        document.body.classList.remove('match-mode', 'design-mode');
        document.body.classList.add(mode === 'match' ? 'match-mode' : 'design-mode');
        
        // Update mode toggle button
        if (this.modeToggle) {
            const modeIcon = this.modeToggle.querySelector('.mode-icon');
            const modeText = this.modeToggle.querySelector('.mode-text');
            
            if (mode === 'match') {
                modeIcon.textContent = '📊';
                modeText.textContent = 'Match Mode';
                this.modeToggle.classList.add('match-mode');
            } else {
                modeIcon.textContent = '🎨';
                modeText.textContent = 'Design Mode';
                this.modeToggle.classList.remove('match-mode');
            }
        }
        
        // Enable/disable drag and resize functionality
        if (window.dragManager) {
            window.dragManager.setEnabled(mode === 'design');
        }
        if (window.resizeManager) {
            window.resizeManager.setEnabled(mode === 'design');
        }
        
        // Ensure transforms are preserved when switching modes
        if (mode === 'match') {
            // Force refresh of transforms for all elements
            const elements = document.querySelectorAll('.player-nameplate, .score-plate, .round-nameplate');
            elements.forEach(element => {
                const extraTransform = getComputedStyle(element).getPropertyValue('--extra-transform');
                if (extraTransform && extraTransform !== 'none') {
                    element.style.transform = extraTransform;
                }
            });
        }
        
        // Check if preview mode is active when switching to match mode
        if (mode === 'match' && window.previewManager?.isActive()) {
            window.previewManager.disablePreview();
            if (isDev) console.log('Preview mode disabled when switching to match mode');
        }
        
        if (isDev) console.log(`Switched to ${mode} mode`);
        if (isDev) console.log('Preview mode active:', window.previewManager?.isActive() || false);
    }
    
    toggleMatchPanel() {
        if (this.matchPanel) {
            if (isDev) console.log('Toggling match panel, current state:', {
                hasExpandedClass: this.matchPanel.classList.contains('expanded'),
                display: this.matchPanel.style.display,
                transform: this.matchPanel.style.transform
            });
            this.matchPanel.classList.toggle('expanded');
            if (isDev) console.log('After toggle:', {
                hasExpandedClass: this.matchPanel.classList.contains('expanded'),
                display: this.matchPanel.style.display,
                transform: this.matchPanel.style.transform
            });
        } else {
            console.error('Match panel not found in toggleMatchPanel');
        }
    }
    
    getCurrentMode() {
        return this.currentMode;
    }
}

/**
 * Match Manager for SF6 Overlay
 * Handles real-time editing of player names, scores, and round information
 */
class MatchManager {
    constructor() {
        this.player1Name = 'Player 1';
        this.player2Name = 'Player 2';
        this.player1Score = 0;
        this.player2Score = 0;
        this.roundText = 'Winners Finals';
        this.matchText = 'Game 1';
        this.currentGame = 1;
        
        this.init();
    }
    
    init() {
        this.setupInputs();
        this.setupScoreControls();
        this.setupActionButtons();
        this.updateDisplay();
    }
    
    setupInputs() {
        // Player name inputs
        const player1NameInput = document.getElementById('player1NameInput');
        const player2NameInput = document.getElementById('player2NameInput');
        
        if (player1NameInput) {
            player1NameInput.value = this.player1Name;
            player1NameInput.addEventListener('input', (e) => {
                this.player1Name = e.target.value;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
        
        if (player2NameInput) {
            player2NameInput.value = this.player2Name;
            player2NameInput.addEventListener('input', (e) => {
                this.player2Name = e.target.value;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
        
        // Score inputs
        const player1ScoreInput = document.getElementById('player1ScoreInput');
        const player2ScoreInput = document.getElementById('player2ScoreInput');
        
        if (player1ScoreInput) {
            player1ScoreInput.value = this.player1Score;
            player1ScoreInput.addEventListener('input', (e) => {
                this.player1Score = parseInt(e.target.value) || 0;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
        
        if (player2ScoreInput) {
            player2ScoreInput.value = this.player2Score;
            player2ScoreInput.addEventListener('input', (e) => {
                this.player2Score = parseInt(e.target.value) || 0;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
        
        // Round and match text inputs
        const roundTextInput = document.getElementById('roundTextInput');
        const matchTextInput = document.getElementById('matchTextInput');
        
        if (roundTextInput) {
            roundTextInput.value = this.roundText;
            roundTextInput.addEventListener('change', (e) => {
                this.roundText = e.target.value;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
        
        if (matchTextInput) {
            matchTextInput.value = this.matchText;
            matchTextInput.addEventListener('change', (e) => {
                this.matchText = e.target.value;
                const m = /\d+/.exec(e.target.value);
                this.currentGame = m ? parseInt(m[0], 10) : this.currentGame;
                this.updateDisplay();
                this.autoSaveMatchData();
            });
        }
    }
    
    setupScoreControls() {
        // Player 1 score controls
        const player1ScoreMinus = document.getElementById('player1ScoreMinus');
        const player1ScorePlus = document.getElementById('player1ScorePlus');
        
        if (player1ScoreMinus) {
            player1ScoreMinus.addEventListener('click', () => {
                this.player1Score = Math.max(0, this.player1Score - 1);
                this.updateDisplay();
                this.updateScoreInput('player1ScoreInput', this.player1Score);
                this.autoSaveMatchData();
            });
        }
        
        if (player1ScorePlus) {
            player1ScorePlus.addEventListener('click', () => {
                this.player1Score = Math.min(99, this.player1Score + 1);
                this.updateDisplay();
                this.updateScoreInput('player1ScoreInput', this.player1Score);
                this.autoSaveMatchData();
            });
        }
        
        // Player 2 score controls
        const player2ScoreMinus = document.getElementById('player2ScoreMinus');
        const player2ScorePlus = document.getElementById('player2ScorePlus');
        
        if (player2ScoreMinus) {
            player2ScoreMinus.addEventListener('click', () => {
                this.player2Score = Math.max(0, this.player2Score - 1);
                this.updateDisplay();
                this.updateScoreInput('player2ScoreInput', this.player2Score);
                this.autoSaveMatchData();
            });
        }
        
        if (player2ScorePlus) {
            player2ScorePlus.addEventListener('click', () => {
                this.player2Score = Math.min(99, this.player2Score + 1);
                this.updateDisplay();
                this.updateScoreInput('player2ScoreInput', this.player2Score);
                this.autoSaveMatchData();
            });
        }
    }
    
    setupActionButtons() {
        // Reset scores button
        const resetScoresBtn = document.getElementById('resetScores');
        if (resetScoresBtn) {
            resetScoresBtn.addEventListener('click', () => {
                this.resetScores();
            });
        }
        
        // Next game button
        const nextGameBtn = document.getElementById('nextGame');
        if (nextGameBtn) {
            nextGameBtn.addEventListener('click', () => {
                this.nextGame();
            });
        }
        
        // Swap players button
        const swapPlayersBtn = document.getElementById('swapPlayers');
        if (swapPlayersBtn) {
            swapPlayersBtn.addEventListener('click', () => {
                this.swapPlayers();
            });
        }
        
        // Reset match button
        const resetMatchBtn = document.getElementById('resetMatch');
        if (resetMatchBtn) {
            resetMatchBtn.addEventListener('click', () => {
                this.resetMatch();
            });
        }



        // Load match data button
        const loadMatchDataBtn = document.getElementById('loadMatchData');
        if (loadMatchDataBtn) {
            loadMatchDataBtn.addEventListener('click', async () => {
                loadMatchDataBtn.textContent = 'Loading...';
                const success = await this.loadMatchData();
                if (success) {
                    loadMatchDataBtn.textContent = 'Loaded!';
                    setTimeout(() => {
                        loadMatchDataBtn.textContent = 'Load Match Data';
                    }, 2000);
                } else {
                    loadMatchDataBtn.textContent = 'Error!';
                    setTimeout(() => {
                        loadMatchDataBtn.textContent = 'Load Match Data';
                    }, 2000);
                }
            });
        }

        // Refresh data button
        const refreshDataBtn = document.getElementById('refreshData');
        if (refreshDataBtn) {
            refreshDataBtn.addEventListener('click', async () => {
                await this.refreshData();
            });
        }

        // Auto refresh button
        const autoRefreshBtn = document.getElementById('autoRefresh');
        if (autoRefreshBtn) {
            autoRefreshBtn.addEventListener('click', () => {
                this.toggleAutoRefresh();
            });
        }

        // Force OBS refresh button
        const forceOBSRefreshBtn = document.getElementById('forceOBSRefresh');
        if (forceOBSRefreshBtn) {
            forceOBSRefreshBtn.addEventListener('click', () => {
                const statusElement = document.getElementById('dataStatus');
                if (statusElement) {
                    statusElement.textContent = 'Forcing OBS refresh...';
                    statusElement.className = 'data-status loading';
                }
                
                // Small delay to show the message
                setTimeout(() => {
                    this.forceOBSRefresh();
                }, 500);
            });
        }
    }
    
    updateDisplay() {
        // Note: This method directly updates DOM text content and operates independently of the preview system
        // Update player names
        const player1NameDisplay = document.getElementById('player1NameDisplay');
        const player2NameDisplay = document.getElementById('player2NameDisplay');
        
        if (player1NameDisplay) {
            player1NameDisplay.textContent = this.player1Name;
        }
        if (player2NameDisplay) {
            player2NameDisplay.textContent = this.player2Name;
        }
        
        // Update scores
        const player1ScoreDisplay = document.getElementById('player1ScoreDisplay');
        const player2ScoreDisplay = document.getElementById('player2ScoreDisplay');
        
        if (player1ScoreDisplay) {
            player1ScoreDisplay.textContent = this.player1Score;
        }
        if (player2ScoreDisplay) {
            player2ScoreDisplay.textContent = this.player2Score;
        }
        
        // Update round and match text
        const roundTextDisplay = document.getElementById('roundTextDisplay');
        const matchTextDisplay = document.getElementById('matchTextDisplay');
        
        if (roundTextDisplay) {
            roundTextDisplay.textContent = this.roundText;
        }
        if (matchTextDisplay) {
            matchTextDisplay.textContent = this.matchText;
        }
    }
    
    updateScoreInput(inputId, value) {
        const input = document.getElementById(inputId);
        if (input) {
            input.value = value;
        }
    }
    
    resetScores() {
        this.player1Score = 0;
        this.player2Score = 0;
        this.updateDisplay();
        this.updateScoreInput('player1ScoreInput', 0);
        this.updateScoreInput('player2ScoreInput', 0);
        this.autoSaveMatchData();
        console.log('Scores reset');
    }
    
    nextGame() {
        this.currentGame++;
        this.matchText = `Game ${this.currentGame}`;
        this.updateDisplay();
        
        const matchTextInput = document.getElementById('matchTextInput');
        if (matchTextInput) {
            matchTextInput.value = this.matchText;
        }
        
        this.autoSaveMatchData();
        console.log(`Advanced to ${this.matchText}`);
    }
    
    swapPlayers() {
        // Swap names
        [this.player1Name, this.player2Name] = [this.player2Name, this.player1Name];
        
        // Swap scores
        [this.player1Score, this.player2Score] = [this.player2Score, this.player1Score];
        
        // Update inputs
        const player1NameInput = document.getElementById('player1NameInput');
        const player2NameInput = document.getElementById('player2NameInput');
        
        if (player1NameInput) player1NameInput.value = this.player1Name;
        if (player2NameInput) player2NameInput.value = this.player2Name;
        
        this.updateDisplay();
        this.updateScoreInput('player1ScoreInput', this.player1Score);
        this.updateScoreInput('player2ScoreInput', this.player2Score);
        
        this.autoSaveMatchData();
        console.log('Players swapped');
    }
    
    resetMatch() {
        this.player1Name = 'Player 1';
        this.player2Name = 'Player 2';
        this.player1Score = 0;
        this.player2Score = 0;
        this.roundText = 'Winners Finals';
        this.matchText = 'Game 1';
        this.currentGame = 1;
        
        // Update inputs
        const player1NameInput = document.getElementById('player1NameInput');
        const player2NameInput = document.getElementById('player2NameInput');
        const roundTextInput = document.getElementById('roundTextInput');
        const matchTextInput = document.getElementById('matchTextInput');
        
        if (player1NameInput) player1NameInput.value = this.player1Name;
        if (player2NameInput) player2NameInput.value = this.player2Name;
        if (roundTextInput) roundTextInput.value = this.roundText;
        if (matchTextInput) matchTextInput.value = this.matchText;
        
        this.updateDisplay();
        this.updateScoreInput('player1ScoreInput', 0);
        this.updateScoreInput('player2ScoreInput', 0);
        
        this.autoSaveMatchData();
        console.log('Match reset');
    }
    
    // Public methods for external access
    setPlayer1Name(name) {
        this.player1Name = name;
        this.updateDisplay();
        const input = document.getElementById('player1NameInput');
        if (input) input.value = name;
    }
    
    setPlayer2Name(name) {
        this.player2Name = name;
        this.updateDisplay();
        const input = document.getElementById('player2NameInput');
        if (input) input.value = name;
    }
    
    setPlayer1Score(score) {
        this.player1Score = Math.max(0, Math.min(99, score));
        this.updateDisplay();
        this.updateScoreInput('player1ScoreInput', this.player1Score);
    }
    
    setPlayer2Score(score) {
        this.player2Score = Math.max(0, Math.min(99, score));
        this.updateDisplay();
        this.updateScoreInput('player2ScoreInput', this.player2Score);
    }
    
    setRoundText(text) {
        this.roundText = text;
        this.updateDisplay();
        const input = document.getElementById('roundTextInput');
        if (input) input.value = text;
    }
    
    setMatchText(text) {
        this.matchText = text;
        this.updateDisplay();
        const input = document.getElementById('matchTextInput');
        if (input) input.value = text;
    }

    // Save match data to server
    async saveMatchData() {
        try {
            const matchData = {
                version: "1.0",
                currentMatch: {
                    player1: {
                        name: this.player1Name,
                        score: this.player1Score,
                        character: "",
                        team: ""
                    },
                    player2: {
                        name: this.player2Name,
                        score: this.player2Score,
                        character: "",
                        team: ""
                    },
                    round: {
                        name: this.roundText,
                        match: this.matchText,
                        currentGame: this.currentGame,
                        bestOf: 3
                    },
                    tournament: {
                        name: "",
                        event: "",
                        date: new Date().toISOString().split('T')[0]
                    },
                    timestamp: new Date().toISOString()
                }
            };

            const response = await fetch('/api/match-data', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(matchData)
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            console.log('Match data saved successfully:', result.message);
            return true;
        } catch (error) {
            console.error('Failed to save match data:', error);
            return false;
        }
    }

    // Auto-save match data with debouncing
    autoSaveMatchData() {
        // Clear any existing timeout
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }
        
        // Set a new timeout to save after 500ms of no changes
        this.autoSaveTimeout = setTimeout(async () => {
            const success = await this.saveMatchDataToServer();
            
            // Show subtle visual feedback
            const statusElement = document.getElementById('dataStatus');
            if (statusElement) {
                if (success) {
                    statusElement.textContent = 'Auto-saved';
                    statusElement.className = 'data-status success';
                    setTimeout(() => {
                        statusElement.textContent = 'Ready';
                        statusElement.className = 'data-status';
                    }, 1000);
                    
                    // Trigger OBS refresh after 1 second if in OBS environment
                    setTimeout(() => {
                        this.triggerOBSRefresh();
                    }, 1000);
                } else {
                    statusElement.textContent = 'Auto-save failed';
                    statusElement.className = 'data-status error';
                    setTimeout(() => {
                        statusElement.textContent = 'Ready';
                        statusElement.className = 'data-status';
                    }, 2000);
                }
            }
        }, 500); // 500ms delay
    }

    // Load match data from server
    async loadMatchData() {
        try {
            const response = await fetch('/api/match-data', {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const matchData = await response.json();
            
            if (matchData.currentMatch) {
                const match = matchData.currentMatch;
                
                // Store previous values for change detection
                const previousData = {
                    player1Name: this.player1Name,
                    player2Name: this.player2Name,
                    player1Score: this.player1Score,
                    player2Score: this.player2Score,
                    roundText: this.roundText,
                    matchText: this.matchText
                };
                
                // Update player 1 data
                if (match.player1) {
                    this.player1Name = match.player1.name || 'Player 1';
                    this.player1Score = match.player1.score || 0;
                }
                
                // Update player 2 data
                if (match.player2) {
                    this.player2Name = match.player2.name || 'Player 2';
                    this.player2Score = match.player2.score || 0;
                }
                
                // Update round data
                if (match.round) {
                    this.roundText = match.round.name || 'Winners Finals';
                    this.matchText = match.round.match || 'Game 1';
                    this.currentGame = match.round.currentGame || 1;
                }
                
                // Check if data has changed
                const hasChanged = (
                    previousData.player1Name !== this.player1Name ||
                    previousData.player2Name !== this.player2Name ||
                    previousData.player1Score !== this.player1Score ||
                    previousData.player2Score !== this.player2Score ||
                    previousData.roundText !== this.roundText ||
                    previousData.matchText !== this.matchText
                );
                
                // Update display and inputs
                this.updateDisplay();
                this.updateInputs();
                
                if (hasChanged) {
                    console.log('Match data updated and display refreshed');
                    
                    // Show visual feedback for data changes
                    const statusElement = document.getElementById('dataStatus');
                    if (statusElement) {
                        statusElement.textContent = 'Data updated';
                        statusElement.className = 'data-status success';
                        setTimeout(() => {
                            statusElement.textContent = 'Ready';
                            statusElement.className = 'data-status';
                        }, 2000);
                    }
                } else {
                    console.log('Match data loaded (no changes)');
                }
                
                return true;
            } else {
                throw new Error('Invalid match data format');
            }
        } catch (error) {
            console.error('Failed to load match data:', error);
            return false;
        }
    }

    // Load match data on initialization
    async initializeMatchData() {
        await this.loadMatchData();
    }

    // Refresh data with visual feedback
    async refreshData() {
        const statusElement = document.getElementById('dataStatus');
        const refreshBtn = document.getElementById('refreshData');
        
        if (statusElement) {
            statusElement.textContent = 'Refreshing...';
            statusElement.className = 'data-status loading';
        }
        
        if (refreshBtn) {
            refreshBtn.textContent = '🔄 Refreshing...';
        }
        
        try {
            const success = await this.loadMatchData();
            
            if (success) {
                if (statusElement) {
                    statusElement.textContent = 'Data refreshed successfully';
                    statusElement.className = 'data-status success';
                    setTimeout(() => {
                        statusElement.textContent = 'Ready';
                        statusElement.className = 'data-status';
                    }, 3000);
                }
                
                if (refreshBtn) {
                    refreshBtn.textContent = '✅ Refreshed!';
                    setTimeout(() => {
                        refreshBtn.textContent = '🔄 Refresh Data';
                    }, 2000);
                }
                
                console.log('Data refreshed successfully');
            } else {
                throw new Error('Failed to refresh data');
            }
        } catch (error) {
            console.error('Failed to refresh data:', error);
            
            if (statusElement) {
                statusElement.textContent = 'Refresh failed';
                statusElement.className = 'data-status error';
                setTimeout(() => {
                    statusElement.textContent = 'Ready';
                    statusElement.className = 'data-status';
                }, 3000);
            }
            
            if (refreshBtn) {
                refreshBtn.textContent = '❌ Error!';
                setTimeout(() => {
                    refreshBtn.textContent = '🔄 Refresh Data';
                }, 2000);
            }
        }
    }

    // Auto refresh functionality
    toggleAutoRefresh() {
        const autoRefreshBtn = document.getElementById('autoRefresh');
        const statusElement = document.getElementById('dataStatus');
        
        if (this.autoRefreshInterval) {
            // Stop auto refresh
            clearInterval(this.autoRefreshInterval);
            this.autoRefreshInterval = null;
            
            if (autoRefreshBtn) {
                autoRefreshBtn.textContent = '⏰ Auto Refresh';
                autoRefreshBtn.classList.remove('auto-refresh-active');
            }
            
            if (statusElement) {
                statusElement.textContent = 'Auto refresh stopped';
                statusElement.className = 'data-status';
                setTimeout(() => {
                    statusElement.textContent = 'Ready';
                }, 2000);
            }
            
            console.log('Auto refresh stopped');
        } else {
            // Start auto refresh
            this.autoRefreshInterval = setInterval(async () => {
                await this.refreshData();
            }, 5000); // Refresh every 5 seconds
            
            if (autoRefreshBtn) {
                autoRefreshBtn.textContent = '⏹️ Stop Auto Refresh';
                autoRefreshBtn.classList.add('auto-refresh-active');
            }
            
            if (statusElement) {
                statusElement.textContent = 'Auto refresh active (5s)';
                statusElement.className = 'data-status success';
            }
            
            console.log('Auto refresh started (5 second intervals)');
        }
    }

    // Force OBS browser source refresh
    forceOBSRefresh() {
        // Check if we're in OBS browser source
        const isOBS = /OBS|Headless/.test(navigator.userAgent);
        
        if (isOBS) {
            // Add cache-busting parameter to force refresh
            const currentUrl = new URL(window.location.href);
            currentUrl.searchParams.set('_t', Date.now());
            
            // Try to reload the page with cache-busting
            try {
                window.location.href = currentUrl.toString();
            } catch (error) {
                console.log('Could not force OBS refresh, falling back to normal refresh');
                window.location.reload(true);
            }
        } else {
            // For regular browsers, just reload
            window.location.reload(true);
        }
    }

    // Trigger OBS refresh (called automatically after auto-save)
    triggerOBSRefresh() {
        // Check if we're in OBS browser source
        const isOBS = /OBS|Headless/.test(navigator.userAgent);
        
        if (isOBS) {
            console.log('Auto-triggering OBS refresh after data change');
            
            // Add cache-busting parameter to force refresh
            const currentUrl = new URL(window.location.href);
            currentUrl.searchParams.set('_t', Date.now());
            
            // Try to reload the page with cache-busting
            try {
                window.location.href = currentUrl.toString();
            } catch (error) {
                console.log('Could not auto-trigger OBS refresh, falling back to normal refresh');
                window.location.reload(true);
            }
        } else {
            // For regular browsers, just log that we would refresh
            console.log('Auto-refresh triggered (not in OBS environment)');
        }
    }

    // Update all input fields with current values
    updateInputs() {
        const player1NameInput = document.getElementById('player1NameInput');
        const player2NameInput = document.getElementById('player2NameInput');
        const player1ScoreInput = document.getElementById('player1ScoreInput');
        const player2ScoreInput = document.getElementById('player2ScoreInput');
        const roundTextInput = document.getElementById('roundTextInput');
        const matchTextInput = document.getElementById('matchTextInput');

        if (player1NameInput) player1NameInput.value = this.player1Name;
        if (player2NameInput) player2NameInput.value = this.player2Name;
        if (player1ScoreInput) player1ScoreInput.value = this.player1Score;
        if (player2ScoreInput) player2ScoreInput.value = this.player2Score;
        if (roundTextInput) roundTextInput.value = this.roundText;
        if (matchTextInput) matchTextInput.value = this.matchText;
    }
    
    // Update match display from external control panel
    updateMatchDisplay(matchData) {
        console.log('updateMatchDisplay called with:', matchData);
        
        if (matchData.player1 && matchData.player1.name !== undefined) {
            console.log('Updating player1Name from', this.player1Name, 'to', matchData.player1.name);
            this.player1Name = matchData.player1.name;
            this.updatePlayer1Name();
        }
        
        if (matchData.player2 && matchData.player2.name !== undefined) {
            console.log('Updating player2Name from', this.player2Name, 'to', matchData.player2.name);
            this.player2Name = matchData.player2.name;
            this.updatePlayer2Name();
        }
        
        if (matchData.player1 && matchData.player1.score !== undefined) {
            console.log('Updating player1Score from', this.player1Score, 'to', matchData.player1.score);
            this.player1Score = matchData.player1.score;
            this.updatePlayer1Score();
        }
        
        if (matchData.player2 && matchData.player2.score !== undefined) {
            console.log('Updating player2Score from', this.player2Score, 'to', matchData.player2.score);
            this.player2Score = matchData.player2.score;
            this.updatePlayer2Score();
        }
        
        if (matchData.round && matchData.round.name !== undefined) {
            console.log('Updating roundText from', this.roundText, 'to', matchData.round.name);
            this.roundText = matchData.round.name;
            this.updateRoundText();
        }
        
        if (matchData.round && matchData.round.match !== undefined) {
            console.log('Updating matchText from', this.matchText, 'to', matchData.round.match);
            this.matchText = matchData.round.match;
            this.updateMatchText();
        }
        
        // Update input fields
        this.updateInputs();
        
        console.log('Match display updated from control panel:', matchData);
    }

    // Get current match data as object
    getMatchData() {
        return {
            player1: {
                name: this.player1Name,
                score: this.player1Score
            },
            player2: {
                name: this.player2Name,
                score: this.player2Score
            },
            round: {
                name: this.roundText,
                match: this.matchText,
                currentGame: this.currentGame
            },
            timestamp: new Date().toISOString()
        };
    }
    
    // Load match data from server API
    async loadMatchDataFromServer() {
        try {
            console.log('Loading match data from server...');
            const response = await fetch('/api/match-data');
            if (!response.ok) {
                throw new Error(`Failed to fetch match data: ${response.status}`);
            }
            
            const data = await response.json();
            console.log('Loaded match data from server:', data);
            
            const matchData = data.currentMatch || {};
            
            // Update internal state
            if (matchData.player1 && matchData.player1.name) {
                this.player1Name = matchData.player1.name;
            }
            if (matchData.player2 && matchData.player2.name) {
                this.player2Name = matchData.player2.name;
            }
            if (matchData.player1 && matchData.player1.score !== undefined) {
                this.player1Score = matchData.player1.score;
            }
            if (matchData.player2 && matchData.player2.score !== undefined) {
                this.player2Score = matchData.player2.score;
            }
            if (matchData.round && matchData.round.name) {
                this.roundText = matchData.round.name;
            }
            if (matchData.round && matchData.round.match) {
                this.matchText = matchData.round.match;
            }
            if (matchData.round && matchData.round.currentGame) {
                this.currentGame = matchData.round.currentGame;
            }
            
            // Update display and inputs
            this.updateDisplay();
            this.updateInputs();
            
            console.log('Match data loaded from server successfully');
            return true;
        } catch (error) {
            console.error('Error loading match data from server:', error);
            return false;
        }
    }
    
    // Save match data to server API
    async saveMatchDataToServer() {
        try {
            const matchData = this.getMatchData();
            console.log('Saving match data to server:', matchData);
            
            const response = await fetch('/api/match-data', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    version: "1.0",
                    currentMatch: matchData
                })
            });
            
            if (!response.ok) {
                throw new Error(`Failed to save match data: ${response.status}`);
            }
            
            const result = await response.json();
            console.log('Match data saved to server successfully:', result);
            return true;
        } catch (error) {
            console.error('Error saving match data to server:', error);
            return false;
        }
    }
    
    // Save match data to localStorage for control panel communication (legacy)
    saveMatchDataToLocalStorage() {
        try {
            const currentConfig = localStorage.getItem('sf6-overlay-config');
            let config = currentConfig ? JSON.parse(currentConfig) : {};
            
            // Update match data in the configuration
            config.matchData = {
                player1Name: this.player1Name,
                player2Name: this.player2Name,
                player1Score: this.player1Score,
                player2Score: this.player2Score,
                roundName: this.roundText,
                gameNumber: this.matchText,
                timestamp: Date.now()
            };
            
            localStorage.setItem('sf6-overlay-config', JSON.stringify(config));
            console.log('Match data saved to localStorage for control panel:', config.matchData);
        } catch (error) {
            console.error('Error saving match data to localStorage:', error);
        }
    }
}

/**
 * Alignment Manager for SF6 Overlay
 * Automatically positions the round nameplate to create a flush appearance with player score plates
 */
class AlignmentManager {
    constructor() {
        this.autoAlignEnabled = false;
        this.alignmentGap = 10;
        this.init();
    }

    init() {
        // Get reference elements
        this.scorePlates = document.querySelectorAll('.score-plate');
        this.roundNameplate = document.querySelector('.round-nameplate');
        
        if (this.scorePlates.length !== 2 || !this.roundNameplate) {
            console.warn('AlignmentManager: Required elements not found');
            return;
        }
    }

    calculateAlignment() {
        if (!this.autoAlignEnabled || this.scorePlates.length !== 2) {
            return null;
        }

        // Get bounding rectangles of both score plates
        const rect1 = this.scorePlates[0].getBoundingClientRect();
        const rect2 = this.scorePlates[1].getBoundingClientRect();
        
        // Calculate center point between the two score plates
        const centerX = (rect1.left + rect1.width / 2 + rect2.left + rect2.width / 2) / 2;
        const centerY = Math.min(rect1.top, rect2.top) - this.alignmentGap;
        
        // Convert to overlay coordinates (accounting for current round nameplate position)
        const roundRect = this.roundNameplate.getBoundingClientRect();
        const overlayContainer = document.querySelector('.overlay-container');
        const containerRect = overlayContainer.getBoundingClientRect();
        
        // Calculate relative position
        const relativeX = centerX - containerRect.left - (roundRect.width / 2);
        const relativeY = centerY - containerRect.top;
        
        return { x: relativeX, y: relativeY };
    }

    autoAlign() {
        if (!this.autoAlignEnabled) {
            return;
        }

        const alignment = this.calculateAlignment();
        if (alignment && window.dragManager) {
            // Convert to absolute positioning if needed
            window.dragManager.convertToAbsolutePositioning(this.roundNameplate);
            
            // Apply the alignment position
            window.dragManager.updateElementPosition(this.roundNameplate, alignment.x, alignment.y);
        }
    }

    // Getters and setters
    get autoAlignEnabled() {
        return this._autoAlignEnabled || false;
    }

    set autoAlignEnabled(value) {
        this._autoAlignEnabled = value;
    }

    get alignmentGap() {
        return this._alignmentGap || 10;
    }

    set alignmentGap(value) {
        this._alignmentGap = value;
        document.documentElement.style.setProperty('--alignment-gap', value + 'px');
    }
}

/**
 * Configuration Manager for SF6 Overlay
 * Handles save/load functionality for overlay settings
 */
class ConfigurationManager {
    constructor() {
        this.storageKey = 'sf6-overlay-config';
        this.version = '1.0';
        this.autoSaveEnabled = true;
        this.autoSaveDelay = 2000; // 2 seconds
        this.autoSaveTimer = null;
    }

    saveConfiguration() {
        try {
            // Commit any active preview changes before saving
            const previewChangesCommitted = this.commitPreviewChanges();
            if (previewChangesCommitted) {
                console.log('Preview changes committed during save');
                // Add a brief delay to ensure CSS variables are fully updated
                return new Promise((resolve, reject) => {
                    requestAnimationFrame(() => {
                        const result = this.completeSaveConfiguration();
                        if (result) {
                            resolve(true);
                        } else {
                            reject(new Error('Failed to save configuration'));
                        }
                    });
                });
            } else {
                const result = this.completeSaveConfiguration();
                return Promise.resolve(result);
            }
        } catch (error) {
            console.error('Failed to save configuration:', error);
            return Promise.reject(error);
        }
    }

    completeSaveConfiguration() {
        try {
            const config = {
                version: this.version,
                timestamp: Date.now(),
                positions: window.dragManager ? window.dragManager.getPositions() : {},
                dimensions: this.getDimensions(),
                cssProperties: this.getCSSProperties(),
                settings: {
                    snapEnabled: window.dragManager ? window.dragManager.snapEnabled : false,
                    gridSize: window.dragManager ? window.dragManager.gridSize : 20,
                    autoAlignEnabled: window.alignmentManager ? window.alignmentManager.autoAlignEnabled : false,
                    alignmentGap: window.alignmentManager ? window.alignmentManager.alignmentGap : 10
                },

            };

            localStorage.setItem(this.storageKey, JSON.stringify(config));
            console.log('Configuration saved successfully');
            return true;
        } catch (error) {
            console.error('Failed to save configuration:', error);
            return false;
        }
    }

    // Auto-save functionality
    scheduleAutoSave() {
        if (!this.autoSaveEnabled) return;
        
        // Clear existing timer
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
        }
        
        // Schedule new auto-save
        this.autoSaveTimer = setTimeout(() => {
            this.saveConfiguration().then(() => {
                if (isDev) console.log('Auto-save completed');
            }).catch((error) => {
                console.error('Auto-save failed:', error);
            });
        }, this.autoSaveDelay);
    }

    loadConfiguration() {
        try {
            // Disable preview if active before loading configuration
            if (window.previewManager?.isActive()) {
                window.previewManager.disablePreview();
                console.log('Preview mode disabled before loading configuration');
            }

            // First try to load from URL parameters (for OBS compatibility)
            const urlConfig = this.loadFromURL();
            if (urlConfig) {
                this.applyConfiguration(urlConfig);
                console.log('Configuration loaded from URL parameters');
                return true;
            }

            const configData = localStorage.getItem(this.storageKey);
            if (!configData) {
                console.log('No saved configuration found');
                return false;
            }

            const config = JSON.parse(configData);
            
            // Restore positions
            if (config.positions && window.dragManager) {
                window.dragManager.setPositions(config.positions);
            }

            // Restore dimensions
            if (config.dimensions) {
                this.setDimensions(config.dimensions);
            }

            // Restore CSS properties
            if (config.cssProperties) {
                this.setCSSProperties(config.cssProperties);
            }

            // Restore settings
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

            // Update control panel inputs
            if (window.controlPanel) {
                window.controlPanel.initializeValues();
            }

            // Synchronize UI state with restored settings
            this.syncUIState();

            // Trigger auto-align if it's enabled after restore
            if (window.alignmentManager && window.alignmentManager.autoAlignEnabled) {
                window.alignmentManager.autoAlign();
            }

            console.log('Configuration loaded successfully');
            return true;
        } catch (error) {
            console.error('Failed to load configuration:', error);
            return false;
        }
    }

    // Load configuration from URL parameters (for OBS compatibility)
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

    // Validate configuration structure
    validateConfig(config) {
        return config && 
               typeof config === 'object' && 
               config.version && 
               config.positions && 
               config.dimensions && 
               config.cssProperties;
    }

    // Apply configuration to the overlay
    applyConfiguration(config) {
        try {
            // Apply positions
            if (config.positions && window.dragManager) {
                window.dragManager.setPositions(config.positions);
            }

            // Apply dimensions
            if (config.dimensions) {
                this.setDimensions(config.dimensions);
            }

            // Apply CSS properties
            if (config.cssProperties) {
                this.setCSSProperties(config.cssProperties);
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

            // Update control panel inputs
            if (window.controlPanel) {
                window.controlPanel.initializeValues();
            }

            // Synchronize UI state with restored settings
            this.syncUIState();

            console.log('Configuration applied successfully');
            
        } catch (error) {
            console.error('Error applying configuration:', error);
        }
    }

    exportConfiguration() {
        // Commit any active preview changes before exporting
        const previewChangesCommitted = this.commitPreviewChanges();
        if (previewChangesCommitted) {
            console.log('Preview changes committed during export');
            // Await one requestAnimationFrame after commit to mirror the save path
            requestAnimationFrame(() => {
                this.completeExportConfiguration();
            });
        } else {
            this.completeExportConfiguration();
        }
    }

    completeExportConfiguration() {
        const config = {
            version: this.version,
            timestamp: Date.now(),
            positions: window.dragManager ? window.dragManager.getPositions() : {},
            dimensions: this.getDimensions(),
            cssProperties: this.getCSSProperties(),
            settings: {
                snapEnabled: window.dragManager ? window.dragManager.snapEnabled : false,
                gridSize: window.dragManager ? window.dragManager.gridSize : 20,
                autoAlignEnabled: window.alignmentManager ? window.alignmentManager.autoAlignEnabled : false,
                alignmentGap: window.alignmentManager ? window.alignmentManager.alignmentGap : 10
            },
            
        };

        const dataStr = JSON.stringify(config, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = `sf6-overlay-config-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        
        URL.revokeObjectURL(url);
        console.log('Configuration exported successfully');
    }

    importConfiguration(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const config = JSON.parse(e.target.result);
                    
                    // Validate configuration structure
                    if (!config.version) {
                        throw new Error('Invalid configuration file');
                    }

                    // Apply configuration (same as loadConfiguration but from imported data)
                    if (config.positions && window.dragManager) {
                        window.dragManager.setPositions(config.positions);
                    }

                    if (config.dimensions) {
                        this.setDimensions(config.dimensions);
                    }

                    if (config.cssProperties) {
                        this.setCSSProperties(config.cssProperties);
                    }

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



                    if (window.controlPanel) {
                        window.controlPanel.initializeValues();
                    }

                    // Synchronize UI state with imported settings
                    this.syncUIState();

                    // Trigger auto-align if it's enabled after import
                    if (window.alignmentManager && window.alignmentManager.autoAlignEnabled) {
                        window.alignmentManager.autoAlign();
                    }

                    console.log('Configuration imported successfully');
                    resolve(true);
                } catch (error) {
                    console.error('Failed to import configuration:', error);
                    reject(error);
                }
            };
            reader.readAsText(file);
        });
    }

    getDimensions() {
        const elements = window.resizeManager ? window.resizeManager.elements : [];
        const dimensions = {};
        
        elements.forEach((element, index) => {
            const className = element.className.split(' ').find(cls => 
                ['player-nameplate', 'score-plate', 'round-nameplate'].includes(cls)
            );
            const key = `${className}_${index}`;
            
            // Only save inline dimensions, ignore CSS variables
            const inlineWidth = element.style.width;
            const inlineHeight = element.style.height;
            
            if (inlineWidth || inlineHeight) {
                dimensions[key] = {
                    width: inlineWidth || '',
                    height: inlineHeight || ''
                };
            }
        });
        
        return dimensions;
    }

    setDimensions(dimensions) {
        if (!window.resizeManager) return;
        
        window.resizeManager.elements.forEach((element, index) => {
            const className = element.className.split(' ').find(cls => 
                ['player-nameplate', 'score-plate', 'round-nameplate'].includes(cls)
            );
            const key = `${className}_${index}`;
            
            if (dimensions[key]) {
                if (dimensions[key].width) {
                    element.style.width = dimensions[key].width;
                }
                if (dimensions[key].height) {
                    element.style.height = dimensions[key].height;
                }
            }
        });
    }

    getCSSProperties() {
        const properties = {};
        const root = document.documentElement;
        
        // List of properties to save (excluding dimension variables since we use inline styles)
        const propertiesToSave = [
            '--player1-grad-start', '--player1-grad-stop',
            '--player2-grad-start', '--player2-grad-stop',
            '--scoreplate-grad-start', '--scoreplate-grad-stop',
            '--roundplate-grad-start', '--roundplate-grad-stop',
            '--round-text-color',
            '--font-main', '--font-size-name', '--font-size-score', '--font-size-round',
            '--nameplate-skew-angle', '--scoreplate-skew-angle', '--round-nameplate-skew-angle'
        ];

        propertiesToSave.forEach(prop => {
            const value = getComputedStyle(root).getPropertyValue(prop).trim();
            if (value) {
                properties[prop] = value;
            }
        });

        return properties;
    }

    setCSSProperties(properties) {
        Object.entries(properties).forEach(([property, value]) => {
            document.documentElement.style.setProperty(property, value);
        });
        
        // Update transforms if skew angles were restored
        if (properties['--nameplate-skew-angle']) {
            const numericValue = properties['--nameplate-skew-angle'].replace('deg', '');
            if (window.controlPanel) {
                window.controlPanel.updateNameplateTransforms(parseInt(numericValue));
            }
        }
        
        if (properties['--scoreplate-skew-angle']) {
            const numericValue = properties['--scoreplate-skew-angle'].replace('deg', '');
            if (window.controlPanel) {
                window.controlPanel.updateScorePlateTransforms(parseInt(numericValue));
            }
        }
        
        // Update round nameplate clip-path if the skew angle was restored
        if (properties['--round-nameplate-skew-angle']) {
            const numericValue = properties['--round-nameplate-skew-angle'].replace('deg', '');
            if (window.controlPanel) {
                window.controlPanel.updateRoundNameplateClipPath(parseInt(numericValue));
            }
        }
    }

    commitPreviewChanges() {
        // Check if preview manager exists and is active
        if (window.previewManager && window.previewManager.isActive()) {
            const changedProperties = window.previewManager.getChangedProperties();
            if (changedProperties.length > 0) {
                console.log('Committing preview changes to live CSS variables...');
                window.previewManager.commitAll();
                return true;
            } else {
                console.log('No preview changes to commit');
                return false;
            }
        }
        return false;
    }

    syncUIState() {
        // Synchronize snap to grid checkbox
        const snapToGridCheckbox = document.getElementById('snapToGrid');
        if (snapToGridCheckbox && window.dragManager) {
            snapToGridCheckbox.checked = window.dragManager.snapEnabled;
        }

        // Synchronize auto-align checkbox
        const autoAlignCheckbox = document.getElementById('autoAlignEnabled');
        if (autoAlignCheckbox && window.alignmentManager) {
            autoAlignCheckbox.checked = window.alignmentManager.autoAlignEnabled;
        }

        // Synchronize grid size range and its display
        const gridSizeRange = document.getElementById('gridSize');
        const gridSizeValue = gridSizeRange?.parentElement.querySelector('.range-value');
        if (gridSizeRange && window.dragManager) {
            gridSizeRange.value = window.dragManager.gridSize;
            if (gridSizeValue) {
                gridSizeValue.textContent = window.dragManager.gridSize + 'px';
            }
        }
    }


}

// Initialize all functionality when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Initialize all managers
    window.dragManager = new DragManager();
    window.resizeManager = new ResizeManager();
    window.previewManager = new PreviewManager();
    window.controlPanel = new ControlPanel();
    window.alignmentManager = new AlignmentManager();
    window.configManager = new ConfigurationManager();
    window.modeManager = new ModeManager();
    window.matchManager = new MatchManager();
    
    // Load match data on initialization
    window.matchManager.initializeMatchData().then(() => {
        console.log('Match data loaded on page initialization');
    }).catch((error) => {
        console.error('Failed to load match data on initialization:', error);
    });
    
    // Load saved configuration on initialization
    const configLoaded = window.configManager.loadConfiguration();
    if (configLoaded) {
        console.log('Saved configuration loaded on page initialization');
    } else {
        console.log('No saved configuration found, using defaults');
    }
    
    // Load initial match data from server
    if (window.matchManager) {
        window.matchManager.loadMatchDataFromServer().then(success => {
            if (success) {
                console.log('Initial match data loaded from server');
            } else {
                console.log('Failed to load initial match data from server, using defaults');
            }
        });
    }

    // Note: localStorage event listener removed - now using server API polling for communication

    // Polling mechanism for control panel communication via server API
    let lastKnownMatchData = null;
    setInterval(async () => {
        try {
            if (!window.matchManager) return;
            
            const response = await fetch('/api/match-data');
            if (!response.ok) {
                console.error('Failed to fetch match data for polling:', response.status);
                return;
            }
            
            const data = await response.json();
            const matchData = data.currentMatch;
            
            if (matchData) {
                // Check if match data has changed
                const currentData = JSON.stringify(matchData);
                if (lastKnownMatchData !== currentData) {
                    console.log('Polling detected match data change:', matchData);
                    window.matchManager.updateMatchDisplay(matchData);
                    lastKnownMatchData = currentData;
                }
            }
        } catch (error) {
            console.error('Error in polling mechanism:', error);
        }
    }, 2000); // Check every 2 seconds

    // Add test button for debugging (only in dev mode)
    if (window.location.search.includes('dev=1') || window.location.search.includes('test=1')) {
        const testButton = document.createElement('button');
        testButton.textContent = 'Test Storage Event';
        testButton.style.cssText = 'position: fixed; top: 10px; right: 10px; z-index: 10000; background: red; color: white; padding: 10px; border: none; border-radius: 5px; cursor: pointer;';
        testButton.onclick = () => {
            console.log('Test button clicked - triggering storage event');
            const testKey = 'test-storage-event';
            const testValue = `test-${Date.now()}`;
            localStorage.setItem(testKey, testValue);
            console.log('Test storage event triggered');
        };
        document.body.appendChild(testButton);
    }
    
    // Add keyboard shortcuts with browser conflict guards
    document.addEventListener('keydown', (e) => {
        // Check if any input field in match controls is focused - if so, disable shortcuts
        const activeElement = document.activeElement;
        const isInputFocused = activeElement && (
            activeElement.tagName === 'INPUT' || 
            activeElement.tagName === 'TEXTAREA' || 
            activeElement.tagName === 'SELECT' ||
            activeElement.contentEditable === 'true' ||
            activeElement.closest('.match-controls') !== null
        );
        
        // If an input field is focused, don't handle shortcuts
        if (isInputFocused) {
            return;
        }
        
        // Check if we're in OBS, headless browser, or dev mode
        const isOBS = /OBS|Headless/.test(navigator.userAgent);
        const isDev = window.__DEV__ || window.location.search.includes('dev=1');
        const allowShortcuts = isOBS || isDev;
        
        if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
            if (allowShortcuts) {
                e.preventDefault();
                window.dragManager.resetPositions();
                window.resizeManager.resetSizes();
                console.log('Reset all element positions and sizes');
            }
        }
        
        if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
            if (allowShortcuts) {
                e.preventDefault();
                window.controlPanel.resetToDefaults();
                console.log('Reset all styling to defaults');
            }
        }
        
        if (e.key === 'g' || e.key === 'G') {
            // Single key shortcuts are generally safe
            e.preventDefault();
            window.dragManager.snapEnabled = !window.dragManager.snapEnabled;
            const snapCheckbox = document.getElementById('snapToGrid');
            if (snapCheckbox) {
                snapCheckbox.checked = window.dragManager.snapEnabled;
            }
            console.log('Snap to grid:', window.dragManager.snapEnabled ? 'enabled' : 'disabled');
        }
        
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            if (allowShortcuts) {
                e.preventDefault();
                window.configManager.saveConfiguration()
                    .then(() => {
                        console.log('Configuration saved successfully');
                    })
                    .catch((error) => {
                        console.error('Failed to save configuration:', error);
                    });
            }
        }
        
        if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
            if (allowShortcuts) {
                e.preventDefault();
                window.configManager.loadConfiguration();
                console.log('Configuration loaded');
            }
        }
        
        // Mode switching shortcut
        if (e.key === 'm' || e.key === 'M') {
            e.preventDefault();
            if (window.modeManager) {
                window.modeManager.toggleMode();
            }
        }
        
        // Preview mode toggle shortcut (Shift+P)
        if (e.shiftKey && (e.key === 'p' || e.key === 'P')) {
            e.preventDefault();
            if (window.previewManager) {
                window.previewManager.toggle();
                console.log('Preview mode:', window.previewManager.isActive() ? 'enabled' : 'disabled');
            }
        }
    });
    
    console.log('SF6 Overlay interactive controls initialized');
    console.log('Controls:');
    console.log('- Drag elements to move them');
    console.log('- Hover over elements to see resize handles');
    console.log('- Use control panel (top-right) for live customization');
    console.log('- Ctrl+R (or Cmd+R) to reset positions and sizes');
    console.log('- Ctrl+D (or Cmd+D) to reset styling to defaults');
    console.log('- G to toggle snap-to-grid');
    console.log('- Ctrl+S (or Cmd+S) to save configuration');
    console.log('- Ctrl+L (or Cmd+L) to load configuration');
    console.log('- M to toggle between Design and Match modes');
});

