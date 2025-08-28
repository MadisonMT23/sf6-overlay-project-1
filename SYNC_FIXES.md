# SF6 Overlay Synchronization Fixes

## Problem Description

The original issue was that the HTML design interface and the OBS overlay were showing different data:
- **HTML Interface**: Showing "Madikun" vs "Couch_T" with scores 3-2
- **OBS Overlay**: Showing "RASHID" vs "DHALSIM" with scores 0-0

This indicated a synchronization problem between the data stored in `match-data.json` and what was being displayed in OBS.

## Root Causes Identified

1. **OBS Browser Source Caching**: OBS was caching the page content and not refreshing when data changed
2. **Timing Issues**: The refresh mechanism wasn't triggering at the right time
3. **Insufficient Refresh Strategies**: Only one refresh method was being used
4. **No Periodic Sync**: No automatic periodic synchronization for OBS

## Fixes Implemented

### 1. Enhanced OBS Refresh Mechanism (`script.js`)

**Improved `triggerOBSRefresh()` method:**
- Added multiple refresh strategies for better reliability
- Strategy 1: Cache-busting URL parameter
- Strategy 2: Force reload with cache clearing  
- Strategy 3: Timestamp-based refresh
- Added delays between attempts to prevent conflicts

### 2. Better Initialization (`script.js`)

**Enhanced `initializeMatchData()` method:**
- Added proper error handling and logging
- Force immediate display update after data loading
- Trigger OBS refresh after initialization
- Start periodic refresh for ongoing synchronization

### 3. Periodic Refresh System (`script.js`)

**Added automatic periodic synchronization:**
- `startPeriodicRefresh()`: Refreshes OBS every 30 seconds
- `stopPeriodicRefresh()`: Stops periodic refresh when needed
- Only runs in OBS environment to avoid unnecessary refreshes

### 4. Manual Sync Button (`index.html`, `styles.css`, `script.js`)

**Added prominent sync button in design mode:**
- Green "Sync" button next to mode toggle
- Animated spinning icon for visual feedback
- Reloads data from server and forces OBS refresh
- Shows success/error feedback

### 5. Improved Auto-Save (`script.js`)

**Enhanced auto-save mechanism:**
- Triggers OBS refresh immediately and after 1 second
- Better error handling and user feedback
- More reliable synchronization timing

### 6. Sync Test Page (`sync-test.html`)

**Created diagnostic tool:**
- Shows current match data from server
- Compares HTML interface vs OBS display data
- Test buttons for auto-save and periodic refresh
- Available at `/sync-test` route

## Usage Instructions

### For Users

1. **Automatic Sync**: Data should now automatically sync between HTML and OBS
2. **Manual Sync**: Click the green "Sync" button in design mode if needed
3. **Force Refresh**: Use "🔄 Force OBS Refresh" button in match panel
4. **Test Sync**: Visit `/sync-test` to verify synchronization

### For Developers

1. **Debug Sync Issues**: Use the sync test page at `/sync-test`
2. **Monitor Logs**: Check browser console for sync-related messages
3. **Test OBS**: Use OBS browser source with refresh settings enabled

## OBS Setup Recommendations

1. **Browser Source Settings:**
   - ✅ Shutdown source when not visible
   - ✅ Refresh browser when scene becomes active
   - ✅ Enable "Refresh browser when scene becomes active"

2. **URL Configuration:**
   - Use `http://localhost:3000` for development
   - Add cache-busting parameters if needed: `?refresh=timestamp`

## Technical Details

### Refresh Strategies

1. **Cache-busting**: Adds timestamp parameter to URL
2. **Force reload**: Uses `window.location.reload(true)`
3. **URL change**: Changes URL with new timestamp

### Environment Detection

- Detects OBS using user agent: `/OBS|Headless/`
- Only applies OBS-specific refresh in OBS environment
- Regular browsers get standard refresh behavior

### Data Flow

1. User changes data in HTML interface
2. Auto-save triggers after 500ms delay
3. Data saved to `match-data.json` via API
4. OBS refresh triggered immediately and after 1 second
5. Periodic refresh every 30 seconds in OBS environment

## Testing

### Manual Testing
1. Open main overlay in browser
2. Open OBS with browser source
3. Change player names/scores
4. Verify both displays update within 1-2 seconds

### Automated Testing
1. Visit `/sync-test`
2. Use test buttons to verify functionality
3. Check console logs for sync messages

## Troubleshooting

### If Sync Still Doesn't Work

1. **Check OBS Settings**: Ensure refresh settings are enabled
2. **Restart Browser Source**: Restart the browser source in OBS
3. **Clear Cache**: Use "🔄 Force OBS Refresh" button
4. **Check Server**: Ensure server is running on correct port
5. **Test Sync Page**: Visit `/sync-test` to diagnose issues

### Common Issues

- **OBS Not Refreshing**: Check browser source refresh settings
- **Data Not Loading**: Verify server is running and API is accessible
- **Timing Issues**: Wait 1-2 seconds for auto-sync, or use manual sync button

## Files Modified

- `script.js`: Enhanced refresh mechanisms and sync logic
- `index.html`: Added sync button
- `styles.css`: Styled sync button
- `test-server.js`: Added sync-test route
- `sync-test.html`: New diagnostic page
- `SYNC_FIXES.md`: This documentation

## Future Improvements

1. **WebSocket Support**: Real-time sync without page refreshes
2. **Configurable Refresh Intervals**: User-adjustable sync timing
3. **Sync Status Indicator**: Visual indicator showing sync state
4. **Conflict Resolution**: Handle simultaneous edits from multiple sources
