# SF6 Overlay Project

A customizable overlay for Street Fighter 6 tournaments featuring player names, scores, and round information. The overlay supports both Design Mode for customization and Match Mode for real-time editing during tournaments.

## Features

### Design Mode
- **Drag & Resize**: Move and resize player nameplates, score plates, and round nameplate
- **Color Customization**: Customize gradients for player nameplates, score plates, and round plate
- **Typography Controls**: Adjust font sizes and colors for all text elements
- **Mirror Settings**: Automatically mirror Player 1 settings to Player 2
- **Grid Snapping**: Snap elements to a 10px grid for precise alignment
- **Configuration Management**: Save, load, export, and import overlay configurations

### Match Mode
- **Real-time Editing**: Update player names, scores, and round information during matches
- **Quick Actions**: Reset scores, next game, swap players, reset match
- **Score Controls**: Increment/decrement buttons for easy score management
- **Match Information**: Display current game number and match text
- **Match Data Management**: Save and load match data as JSON files for tournament organization

## Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/maddonz21/sf6-overlay-project.git
   cd sf6-overlay-project
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Install Playwright browsers** (for testing):
   ```bash
   npx playwright install
   ```

## Running the Project

### Development Server
Start the local development server:
```bash
node test-server.js
```

The application will be available at `http://localhost:3000`

### Testing
Run the automated tests:
```bash
npm test
```

Or run tests with a specific browser:
```bash
npx playwright test --project=chromium
```

## Usage

### Design Mode
1. **Positioning**: Click and drag elements to position them on the overlay
2. **Resizing**: Use the resize handles (small squares) on elements to adjust their size
3. **Colors**: Use the color pickers in the Design Controls panel to customize gradients
4. **Typography**: Adjust font sizes and colors using the Typography controls
5. **Mirroring**: Check "Mirror Player Settings" to automatically apply Player 1 settings to Player 2
6. **Grid Mode**: Elements automatically snap to a 10px grid for precise alignment

### Match Mode
1. **Switch Modes**: Click the mode toggle button (🎨/📊) to switch between Design and Match modes
2. **Edit Names**: Type in the player name fields to update the overlay in real-time
3. **Update Scores**: Use the +/- buttons or type directly in the score fields
4. **Round Info**: Update the round name and match text as needed
5. **Quick Actions**: Use the action buttons for common operations:
   - **Reset Scores**: Set both player scores to 0
   - **Next Game**: Increment the game counter
   - **Swap Players**: Exchange player names and scores
   - **Reset Match**: Reset all match information
   - **Save Match Data**: Export current match information as JSON file
   - **Load Match Data**: Import match data from JSON file

### Match Data Management
The overlay supports persistent match data storage for tournament organization:

**Save Match Data**: Saves current match information to the server including:
- Player names and scores
- Round and match information
- Tournament details
- Timestamp

**Load Match Data**: Reloads match data from the server to restore:
- Player names and scores
- Round and match information
- Tournament details

**Automatic Loading**: Match data is automatically loaded when the page refreshes, ensuring the overlay always displays the most recent information.

**Auto-Save Functionality**: All changes are automatically saved to the server after a 500ms delay:
- **Real-time Updates**: Type in player names, change scores, or modify any field and it saves automatically
- **Debounced Saving**: Prevents excessive server requests by waiting 500ms after the last change
- **Visual Feedback**: Status indicator shows "Auto-saved" when changes are successfully saved
- **No Manual Save Required**: Eliminates the need to click a save button
- **Automatic OBS Refresh**: Automatically triggers OBS browser source refresh 1 second after successful auto-save

**OBS Browser Source Support**: Special features for OBS integration:
- **Manual Refresh**: Click "🔄 Refresh Data" to reload match data from the server
- **Auto Refresh**: Enable automatic data refresh every 5 seconds with "⏰ Auto Refresh"
- **Force OBS Refresh**: Use "🔄 Force OBS Refresh" to bypass OBS browser source caching
- **Automatic OBS Refresh**: Automatically refreshes OBS browser source 1 second after any data change
- **Cache-Busting Headers**: Server sends no-cache headers to prevent OBS from caching content
- **Visual Feedback**: Status indicators show when data is loading, updated, or has errors

**JSON Structure**:
```json
{
  "version": "1.0",
  "currentMatch": {
    "player1": {
      "name": "Player Name",
      "score": 0,
      "character": "",
      "team": ""
    },
    "player2": {
      "name": "Player Name",
      "score": 0,
      "character": "",
      "team": ""
    },
    "round": {
      "name": "Winners Finals",
      "match": "Game 1",
      "currentGame": 1,
      "bestOf": 3
    },
    "tournament": {
      "name": "",
      "event": "",
      "date": ""
    },
    "timestamp": ""
  }
}
```

### Configuration Management
- **Save**: Save your current overlay configuration
- **Load**: Load a previously saved configuration
- **Export**: Export configuration as JSON file
- **Import**: Import configuration from a JSON file
- **Reset**: Reset to default settings

## OBS Integration

The overlay is optimized for OBS Browser Source:

1. **Add Browser Source**: In OBS, add a new Browser Source
2. **URL**: Set the URL to `http://localhost:3000` (or your server URL)
3. **Dimensions**: Set width and height as needed (e.g., 1920x1080)
4. **Custom CSS**: The overlay includes OBS-specific optimizations

### Setting Up in OBS Studio

1. **Add Browser Source**:
   - Source Type: Browser
   - URL: `http://localhost:3000`
   - Width: 1920, Height: 1080
   - ✅ Shutdown source when not visible
   - ✅ Refresh browser when scene becomes active

2. **Test Data Loading**:
   - Visit `http://localhost:3000/test-obs-refresh.html` to test OBS compatibility
   - Use the test page to verify data saving/loading works in OBS

### Troubleshooting OBS Issues

**Problem**: Saved data not showing in OBS
**Solutions**:
1. Wait 1 second - automatic OBS refresh should trigger after any data change
2. Click "🔄 Refresh Data" in the match panel
3. Enable "⏰ Auto Refresh" for automatic updates
4. Use "🔄 Force OBS Refresh" to bypass caching
5. Check OBS browser source settings (refresh when active)
6. Restart the browser source in OBS

**Problem**: OBS browser source not updating
**Solutions**:
1. Ensure "Refresh browser when scene becomes active" is enabled
2. Try the "🔄 Force OBS Refresh" button
3. Check server is running (`npm run serve`)
4. Verify URL is correct in OBS browser source settings

## File Structure

```
sf6-overlay-project/
├── index.html          # Main overlay HTML
├── styles.css          # Styling and layout
├── script.js           # JavaScript functionality
├── test-server.js      # Development server
├── package.json        # Dependencies and scripts
├── playwright.config.js # Test configuration
├── tests/              # Automated tests
│   ├── drag-functionality.spec.js
│   ├── obs-compatibility.spec.js
│   ├── visual-regression.spec.js
│   └── test-utils.js
└── README.md           # This file
```

## Technical Details

### CSS Custom Properties
The overlay uses CSS custom properties for dynamic styling:
- `--player1-grad-start/stop`: Player 1 nameplate gradients
- `--player2-grad-start/stop`: Player 2 nameplate gradients
- `--scoreplate-grad-start/stop`: Score plate gradients
- `--roundplate-grad-start/stop`: Round plate gradients
- `--round-text-color`: Round text color
- `--drag-x/y`: Element positioning
- `--extra-transform`: Additional transformations (skew, etc.)

### JavaScript Architecture
- **DragManager**: Handles element dragging and positioning
- **ResizeManager**: Manages element resizing with snap-to-grid
- **ControlPanel**: Manages UI controls and CSS property binding
- **ModeManager**: Handles switching between Design and Match modes
- **MatchManager**: Manages real-time match data editing
- **ConfigurationManager**: Handles save/load/export/import functionality

## Browser Compatibility

- Chrome/Chromium (recommended)
- Firefox
- Safari
- Edge

## License

This project is open source and available under the MIT License.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## Support

For issues and questions, please create an issue on the GitHub repository.
