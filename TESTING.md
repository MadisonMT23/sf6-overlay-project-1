# SF6 Overlay Testing Framework

A comprehensive Playwright-based testing framework for the Street Fighter 6 streaming overlay project. This framework provides real browser automation, visual regression testing, and OBS compatibility validation to ensure the overlay works perfectly in live streaming environments.

## 🚀 Getting Started

### Prerequisites

- **Node.js** 16.0.0 or higher
- **npm** (comes with Node.js)
- **Git** (for version control)

### Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Install Playwright browsers:**
   ```bash
   npm run test:setup
   ```
   or
   ```bash
   npx playwright install
   ```

3. **Verify installation:**
   ```bash
   npm run serve
   ```
   Navigate to `http://localhost:3000` to ensure the overlay loads correctly.

### Quick Start

Run all tests:
```bash
npm test
```

Run tests with visual output:
```bash
npm run test:headed
```

Run specific test categories:
```bash
npm run test:drag        # Drag functionality tests
npm run test:visual      # Visual regression tests
npm run test:obs         # OBS compatibility tests
```

## 📊 Test Categories

### 1. Drag Functionality Tests (`tests/drag-functionality.spec.js`)

Tests the core drag-and-drop functionality with real mouse events:

- **Basic Drag Operations**
  - Real mouse event simulation
  - Position validation with tolerance
  - Boundary constraints
  - State persistence

- **Coordinate System Validation**
  - Dataset vs CSS property consistency
  - Cross-viewport compatibility
  - Precision maintenance

- **Performance Testing**
  - Response time measurement
  - Memory leak detection
  - Rapid interaction handling

**Example:**
```bash
# Run only drag tests
npm run test:drag

# Run with debugging
npx playwright test tests/drag-functionality.spec.js --debug
```

### 2. Visual Regression Tests (`tests/visual-regression.spec.js`)

Pixel-perfect testing for UI consistency:

- **Baseline Generation**
  - Default overlay states
  - Multiple viewport sizes
  - Configuration variations

- **Visual Comparison**
  - Parallelogram geometry
  - Trapezoid shapes
  - Color and gradient rendering

- **Layout Validation**
  - Responsive design
  - Element positioning
  - Animation consistency

**Example:**
```bash
# Generate new baselines
npx playwright test tests/visual-regression.spec.js --update-snapshots

# Compare against baselines
npm run test:visual
```

### 3. OBS Compatibility Tests (`tests/obs-compatibility.spec.js`)

Specialized tests for OBS browser source environment:

- **Environment Simulation**
  - OBS viewport dimensions (1920x1080, 1280x720)
  - Browser source headers
  - Iframe context testing

- **Streaming Validation**
  - Readability at streaming resolutions
  - Contrast on various backgrounds
  - Performance optimization

- **Configuration Persistence**
  - localStorage functionality
  - Settings save/load
  - Environment restrictions

**Example:**
```bash
# Test OBS compatibility
npm run test:obs

# Test specific resolution
npx playwright test tests/obs-compatibility.spec.js --project=obs-1920x1080
```

## 🛠️ Running Tests

### Command Reference

| Command | Description |
|---------|-------------|
| `npm test` | Run all tests with comprehensive reporting |
| `npm run test:headed` | Run tests with visible browser windows |
| `npm run test:debug` | Run tests in debug mode with step-through |
| `npm run test:ui` | Open Playwright UI for interactive testing |
| `npm run test:visual` | Run only visual regression tests |
| `npm run test:obs` | Run only OBS compatibility tests |
| `npm run test:drag` | Run only drag functionality tests |

### Browser Selection

Tests run on multiple browsers by default:
- **Chromium** - Primary testing browser
- **Firefox** - Cross-browser compatibility
- **WebKit** - Safari compatibility

Run specific browser:
```bash
npx playwright test --project=chromium
npx playwright test --project=firefox
npx playwright test --project=webkit
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `BASE_URL` | Server URL for testing | `http://localhost:3000` |
| `CI` | Enable CI-specific settings | `false` |
| `NODE_ENV` | Environment mode | `development` |

## 🐛 Debugging Failed Tests

### 1. Visual Test Debugging

When visual regression tests fail:

```bash
# Run tests with UI to see differences
npm run test:ui

# Update baselines if changes are intentional
npx playwright test tests/visual-regression.spec.js --update-snapshots
```

**Understanding Visual Diffs:**
- Red areas show removed content
- Green areas show added content
- Check `test-results/` folder for diff images

### 2. Drag Test Debugging

For drag functionality issues:

```bash
# Run in headed mode to see interactions
npm run test:headed

# Enable slow motion
npx playwright test tests/drag-functionality.spec.js --headed --slowMo=500
```

**Common Issues:**
- Element not found: Check selectors
- Position mismatch: Verify tolerance settings
- Timing issues: Add wait conditions

### 3. OBS Test Debugging

For OBS compatibility problems:

```bash
# Test with OBS-specific viewport
npx playwright test tests/obs-compatibility.spec.js --project=obs-1920x1080

# Check server logs
node test-server.js --verbose
```

### 4. Using Playwright Inspector

```bash
npx playwright test --debug
```

Features:
- Step through test actions
- Inspect element locators
- View DOM state
- Record new interactions

## 📈 Interpreting Results

### Test Reports

After running tests, reports are generated in:
- `reports/html/test-report.html` - Interactive HTML report
- `reports/json/test-summary.json` - Machine-readable results
- `reports/README.md` - Markdown summary

### Performance Benchmarks

Performance metrics include:
- **Drag Response Time**: Should be < 100ms
- **Memory Usage**: Should not exceed 50MB
- **Animation Frame Rate**: Should maintain > 30 FPS

### Visual Regression Analysis

Visual test failures show:
- **Threshold**: Pixel difference tolerance (default 0.2)
- **Max Diff Pixels**: Maximum allowed different pixels (default 100)
- **Diff Images**: Side-by-side comparison images

## 🔧 Contributing and Maintenance

### Adding New Test Cases

1. **Create test file** in appropriate category:
   ```javascript
   // tests/new-feature.spec.js
   const { test, expect } = require('@playwright/test');
   
   test.describe('New Feature', () => {
     test('should work correctly', async ({ page }) => {
       // Test implementation
     });
   });
   ```

2. **Use helper functions** from `test-utils.js`:
   ```javascript
   const { setupOverlayPage, performDrag, validatePosition } = require('./test-utils');
   ```

3. **Follow naming conventions**:
   - Test files: `*.spec.js`
   - Screenshots: `feature-description.png`
   - Test categories: Logical groupings

### Updating Visual Baselines

When UI changes are intentional:

```bash
# Update all baselines
npx playwright test --update-snapshots

# Update specific test baselines
npx playwright test tests/visual-regression.spec.js --update-snapshots
```

**Best Practices:**
- Review changes before updating
- Test on multiple browsers
- Document UI changes in commit messages

### Test Maintenance

**Regular Tasks:**
- Update browser versions: `npx playwright install`
- Review and update baselines monthly
- Monitor test execution time
- Clean old artifacts: `npm run test:cleanup`

**Performance Optimization:**
- Use `page.waitForLoadState('networkidle')` for stability
- Minimize `page.waitForTimeout()` usage
- Parallelize independent tests
- Use specific selectors over broad ones

## 🎯 OBS Integration

### Setting Up Overlay in OBS Studio

1. **Add Browser Source:**
   - Source URL: `http://localhost:3000`
   - Width: 1920, Height: 1080
   - Custom CSS: (if needed)

2. **Configure Properties:**
   - ✅ Shutdown source when not visible
   - ✅ Refresh browser when scene becomes active
   - ❌ Control audio via OBS

3. **Test Configuration:**
   ```bash
   # Run OBS-specific tests
   npm run test:obs
   
   # Test at OBS resolution
   npx playwright test --project=obs-1920x1080
   ```

### Testing in Actual Streaming Environment

1. **Local Testing:**
   ```bash
   npm run serve
   # Add as browser source in OBS
   ```

2. **Performance Validation:**
   - Monitor CPU usage during streaming
   - Check for frame drops
   - Verify overlay responsiveness

3. **Stream Testing:**
   - Test with actual game capture
   - Verify overlay doesn't interfere with game
   - Check visibility on different backgrounds

### OBS-Specific Troubleshooting

**Common Issues:**

| Issue | Solution |
|-------|----------|
| Overlay not loading | Check URL and network connectivity |
| Elements not draggable | Verify mouse events in browser source |
| Poor performance | Reduce overlay complexity or resolution |
| Configuration not saving | Check localStorage permissions |

**Debug Commands:**
```bash
# Test with OBS user agent
npx playwright test --project=obs-1920x1080

# Check server compatibility
node test-server.js --obs-mode

# Validate iframe behavior
npx playwright test tests/obs-compatibility.spec.js --grep="iframe"
```

## 🚨 Common Issues and Solutions

### Installation Issues

**Problem**: Playwright installation fails
**Solution**:
```bash
# Clear cache and reinstall
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
npx playwright install --with-deps
```

**Problem**: Server port conflicts
**Solution**:
```bash
# Use different port
npm run serve -- --port 3001
# or
PORT=3001 npm test
```

### Test Execution Issues

**Problem**: Tests timeout frequently
**Solution**: Increase timeout in `playwright.config.js`:
```javascript
use: {
  actionTimeout: 30000,  // Increase from 10000
  navigationTimeout: 60000  // Increase from 30000
}
```

**Problem**: Visual tests fail unexpectedly
**Solution**:
```bash
# Check for system font differences
npx playwright test --project=chromium --update-snapshots

# Use more lenient threshold
expect(page).toHaveScreenshot({ threshold: 0.5 });
```

### Performance Issues

**Problem**: Slow test execution
**Solutions**:
- Use `--workers=1` for debugging
- Enable `fullyParallel: false` for stability
- Optimize selectors and waits
- Use headless mode for CI

**Problem**: Memory leaks during tests
**Solutions**:
- Close pages explicitly
- Clear browser context between tests
- Monitor memory usage with performance tools

## 📞 Support

**Documentation**: Check this file and inline code comments
**Issues**: Create GitHub issues with test output and environment details
**Community**: Join project discussions and share testing improvements

**Debug Information to Include:**
- Operating system and version
- Node.js version (`node --version`)
- Playwright version (`npx playwright --version`)
- Test command used
- Complete error output
- Screenshots if applicable

---

**Happy Testing! 🎮✨**

The SF6 Overlay testing framework ensures your streaming setup works perfectly every time. Comprehensive testing means fewer surprises during live streams and a better experience for viewers.
