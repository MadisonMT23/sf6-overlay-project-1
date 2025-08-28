/**
 * Configuration Persistence Tests
 * Tests for server-side design configuration persistence functionality
 */

const { TestServer } = require('../test-server');
const http = require('http');
const fs = require('fs');
const path = require('path');

describe('Configuration Persistence', () => {
    let server;
    let testDataPath;
    
    beforeAll(async () => {
        server = new TestServer({ port: 3001 });
        await server.start();
        testDataPath = path.join(__dirname, '../match-data.json');
    });
    
    afterAll(async () => {
        await server.stop();
    });
    
    beforeEach(() => {
        // Clean up test file before each test
        if (fs.existsSync(testDataPath)) {
            fs.unlinkSync(testDataPath);
        }
    });
    
    afterEach(() => {
        // Clean up test file after each test
        if (fs.existsSync(testDataPath)) {
            fs.unlinkSync(testDataPath);
        }
    });
    
    describe('Server-side design configuration persistence', () => {
        it('should save design configuration to server via POST', async () => {
            const mockDesignConfig = {
                version: '1.0',
                timestamp: Date.now(),
                positions: {
                    'player1-nameplate': { x: 100, y: 200 },
                    'player2-nameplate': { x: 300, y: 200 }
                },
                dimensions: {
                    'player1-nameplate': { width: 200, height: 50 },
                    'player2-nameplate': { width: 200, height: 50 }
                },
                cssProperties: {
                    'player1-name': { fontSize: '24px', color: '#ffffff' },
                    'player2-name': { fontSize: '24px', color: '#ffffff' }
                },
                settings: {
                    snapEnabled: true,
                    gridSize: 20,
                    magnetEnabled: true,
                    magnetThreshold: 20,
                    autoSaveEnabled: true
                }
            };
            
            const postData = JSON.stringify({ designConfig: mockDesignConfig });
            
            const response = await makeHttpRequest('POST', '/api/match-data', postData);
            
            expect(response.statusCode).toBe(200);
            expect(response.data.success).toBe(true);
            
            // Verify file was created with design config
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const savedData = JSON.parse(fileContent);
            
            expect(savedData.designConfig).toEqual(mockDesignConfig);
            expect(savedData.version).toBe('1.0');
        });
        
        it('should deep-merge partial currentMatch updates preserving other fields', async () => {
            // Setup initial match data with complete structure
            const initialData = {
                version: '1.0',
                currentMatch: {
                    player1: { name: 'Initial Player 1', score: 2, character: 'Ryu', team: 'Team A' },
                    player2: { name: 'Initial Player 2', score: 1, character: 'Ken', team: 'Team B' },
                    round: { name: 'Winners Finals', match: 'Game 3', currentGame: 3, bestOf: 5 },
                    tournament: { name: 'Major Tournament', event: 'EVO 2025', date: '2025-08-28' }
                },
                matchHistory: [{ id: 1, winner: 'Player 1' }]
            };
            
            await makeHttpRequest('POST', '/api/match-data', JSON.stringify(initialData));
            
            // Make partial update - only update player1 name
            const partialUpdate = {
                currentMatch: {
                    player1: { name: 'Updated Player 1' }
                }
            };
            
            const response = await makeHttpRequest('POST', '/api/match-data', JSON.stringify(partialUpdate));
            expect(response.statusCode).toBe(200);
            
            // Verify deep merge preserved all other fields
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const savedData = JSON.parse(fileContent);
            
            // Updated field should be changed
            expect(savedData.currentMatch.player1.name).toBe('Updated Player 1');
            
            // All other fields should be preserved
            expect(savedData.currentMatch.player1.score).toBe(2);
            expect(savedData.currentMatch.player1.character).toBe('Ryu');
            expect(savedData.currentMatch.player1.team).toBe('Team A');
            expect(savedData.currentMatch.player2.name).toBe('Initial Player 2');
            expect(savedData.currentMatch.player2.score).toBe(1);
            expect(savedData.currentMatch.round.name).toBe('Winners Finals');
            expect(savedData.currentMatch.round.bestOf).toBe(5);
            expect(savedData.currentMatch.tournament.name).toBe('Major Tournament');
            expect(savedData.matchHistory).toHaveLength(1);
        });

        it('should merge design config with existing match data', async () => {
            // First, create some match data
            const matchData = {
                version: '1.0',
                currentMatch: {
                    player1: { name: 'Player 1', score: 2 },
                    player2: { name: 'Player 2', score: 1 },
                    round: { name: 'Finals', match: 'Game 3' }
                },
                matchHistory: [{ id: 1, winner: 'Player 1' }]
            };
            
            await makeHttpRequest('POST', '/api/match-data', JSON.stringify(matchData));
            
            // Now add design configuration
            const designConfig = {
                version: '1.0',
                positions: { 'test-element': { x: 50, y: 100 } },
                settings: { autoSaveEnabled: true }
            };
            
            const response = await makeHttpRequest('POST', '/api/match-data', JSON.stringify({ designConfig }));
            
            expect(response.statusCode).toBe(200);
            
            // Verify both match data and design config are preserved
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const savedData = JSON.parse(fileContent);
            
            expect(savedData.currentMatch.player1.name).toBe('Player 1');
            expect(savedData.matchHistory).toHaveLength(1);
            expect(savedData.designConfig).toEqual(designConfig);
        });
        
        it('should handle GET requests and return complete file structure', async () => {
            // Setup test data
            const testData = {
                version: '1.0',
                currentMatch: {
                    player1: { name: 'Test Player 1', score: 0 },
                    player2: { name: 'Test Player 2', score: 0 }
                },
                designConfig: {
                    version: '1.0',
                    settings: { autoSaveEnabled: false }
                }
            };
            
            fs.writeFileSync(testDataPath, JSON.stringify(testData, null, 2));
            
            const response = await makeHttpRequest('GET', '/api/match-data');
            
            expect(response.statusCode).toBe(200);
            const data = JSON.parse(response.data);
            
            expect(data.currentMatch.player1.name).toBe('Test Player 1');
            expect(data.designConfig.settings.autoSaveEnabled).toBe(false);
        });
    });
    
    describe('Backward compatibility', () => {
        it('should handle files without designConfig', async () => {
            const legacyData = {
                version: '1.0',
                currentMatch: {
                    player1: { name: 'Legacy Player 1', score: 3 },
                    player2: { name: 'Legacy Player 2', score: 1 }
                }
            };
            
            fs.writeFileSync(testDataPath, JSON.stringify(legacyData, null, 2));
            
            const response = await makeHttpRequest('GET', '/api/match-data');
            
            expect(response.statusCode).toBe(200);
            const data = JSON.parse(response.data);
            
            expect(data.currentMatch.player1.name).toBe('Legacy Player 1');
            expect(data.designConfig).toBeUndefined();
        });
        
        it('should return default structure when file does not exist', async () => {
            const response = await makeHttpRequest('GET', '/api/match-data');
            
            expect(response.statusCode).toBe(200);
            const data = JSON.parse(response.data);
            
            expect(data.version).toBe('1.0');
            expect(data.currentMatch).toBeDefined();
            expect(data.presetRounds).toBeDefined();
            expect(data.presetMatches).toBeDefined();
        });
        
        it('should preserve existing match data when updating design config', async () => {
            const existingData = {
                version: '1.0',
                currentMatch: {
                    player1: { name: 'Existing Player', score: 2 },
                    player2: { name: 'Another Player', score: 0 }
                },
                matchHistory: [{ id: 1 }, { id: 2 }],
                presetRounds: ['Custom Round 1', 'Custom Round 2']
            };
            
            fs.writeFileSync(testDataPath, JSON.stringify(existingData, null, 2));
            
            const designUpdate = {
                designConfig: {
                    version: '1.0',
                    positions: { 'new-element': { x: 200, y: 300 } }
                }
            };
            
            await makeHttpRequest('POST', '/api/match-data', JSON.stringify(designUpdate));
            
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const updatedData = JSON.parse(fileContent);
            
            // Verify existing data is preserved
            expect(updatedData.currentMatch.player1.name).toBe('Existing Player');
            expect(updatedData.matchHistory).toHaveLength(2);
            expect(updatedData.presetRounds).toEqual(['Custom Round 1', 'Custom Round 2']);
            
            // Verify design config was added
            expect(updatedData.designConfig.positions['new-element']).toEqual({ x: 200, y: 300 });
        });
    });
    
    describe('Concurrent operations', () => {
        it('should handle simultaneous match data and design config updates', async () => {
            const matchUpdate = {
                currentMatch: {
                    player1: { name: 'Concurrent Player 1', score: 1 },
                    player2: { name: 'Concurrent Player 2', score: 2 }
                }
            };
            
            const designUpdate = {
                designConfig: {
                    version: '1.0',
                    positions: { 'concurrent-test': { x: 100, y: 200 } }
                }
            };
            
            // Send both requests
            const [matchResponse, designResponse] = await Promise.all([
                makeHttpRequest('POST', '/api/match-data', JSON.stringify(matchUpdate)),
                makeHttpRequest('POST', '/api/match-data', JSON.stringify(designUpdate))
            ]);
            
            expect(matchResponse.statusCode).toBe(200);
            expect(designResponse.statusCode).toBe(200);
            
            // Verify final file state (one of the updates should have taken precedence)
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const finalData = JSON.parse(fileContent);
            
            // File should be valid JSON and contain some data
            expect(finalData.version).toBe('1.0');
            expect(finalData).toBeDefined();
        });
        
        it('should handle many concurrent POSTs without corruption', async () => {
            const concurrentRequests = [];
            const numberOfRequests = 20;
            
            // Create many concurrent POST requests with different data
            for (let i = 0; i < numberOfRequests; i++) {
                const updateData = {
                    currentMatch: {
                        player1: { name: `Player 1 - Update ${i}`, score: i },
                        player2: { name: `Player 2 - Update ${i}`, score: i + 1 }
                    },
                    testField: `concurrent-test-${i}`
                };
                
                concurrentRequests.push(
                    makeHttpRequest('POST', '/api/match-data', JSON.stringify(updateData))
                );
            }
            
            // Execute all requests concurrently
            const responses = await Promise.all(concurrentRequests);
            
            // All requests should succeed
            responses.forEach(response => {
                expect(response.statusCode).toBe(200);
            });
            
            // Verify file is valid JSON and contains expected structure
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const finalData = JSON.parse(fileContent);
            
            // File should be valid JSON with expected structure
            expect(finalData.version).toBe('1.0');
            expect(finalData.currentMatch).toBeDefined();
            expect(finalData.currentMatch.player1).toBeDefined();
            expect(finalData.currentMatch.player2).toBeDefined();
            expect(finalData.testField).toBeDefined();
            
            // Verify file structure is complete and not corrupted
            expect(typeof finalData.currentMatch.player1.name).toBe('string');
            expect(typeof finalData.currentMatch.player1.score).toBe('number');
            expect(typeof finalData.currentMatch.player2.name).toBe('string');
            expect(typeof finalData.currentMatch.player2.score).toBe('number');
        });
    });
    
    describe('Error scenarios', () => {
        it('should handle invalid JSON gracefully', async () => {
            const response = await makeHttpRequest('POST', '/api/match-data', 'invalid json');
            
            expect(response.statusCode).toBe(400);
        });
        
        it('should handle large configuration objects', async () => {
            const largeConfig = {
                designConfig: {
                    version: '1.0',
                    positions: {},
                    cssProperties: {}
                }
            };
            
            // Create large data
            for (let i = 0; i < 1000; i++) {
                largeConfig.designConfig.positions[`element-${i}`] = { x: i, y: i * 2 };
                largeConfig.designConfig.cssProperties[`element-${i}`] = { fontSize: `${i + 12}px` };
            }
            
            const response = await makeHttpRequest('POST', '/api/match-data', JSON.stringify(largeConfig));
            
            expect(response.statusCode).toBe(200);
            
            const fileContent = fs.readFileSync(testDataPath, 'utf8');
            const savedData = JSON.parse(fileContent);
            
            expect(Object.keys(savedData.designConfig.positions)).toHaveLength(1000);
        });
    });
});

/**
 * Helper function to make HTTP requests
 * @param {string} method - HTTP method
 * @param {string} path - Request path
 * @param {string} data - Request data (for POST)
 * @returns {Promise<Object>} Response object with statusCode and data
 */
function makeHttpRequest(method, path, data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3001,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        if (data) {
            options.headers['Content-Length'] = Buffer.byteLength(data);
        }
        
        const req = http.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsedData = method === 'GET' || res.statusCode === 200 ? responseData : JSON.parse(responseData);
                    resolve({
                        statusCode: res.statusCode,
                        data: parsedData
                    });
                } catch (parseErr) {
                    resolve({
                        statusCode: res.statusCode,
                        data: responseData
                    });
                }
            });
        });
        
        req.on('error', (err) => {
            reject(err);
        });
        
        if (data) {
            req.write(data);
        }
        
        req.end();
    });
}