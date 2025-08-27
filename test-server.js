const http = require('http');
const fs = require('fs');
const path = require('path');

/**
 * Simple HTTP server for serving the SF6 overlay during testing
 * Provides static file serving with CORS support and OBS simulation capabilities
 */

class TestServer {
  constructor(options = {}) {
    this.port = options.port || 3000;
    this.host = options.host || 'localhost';
    this.projectRoot = options.projectRoot || process.cwd();
    this.server = null;
    this.isRunning = false;
    
    // MIME type mappings
    this.mimeTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.eot': 'application/vnd.ms-fontobject'
    };
  }

  /**
   * Start the test server
   * @returns {Promise<void>}
   */
  async start() {
    if (this.isRunning) {
      console.log(`Server already running on http://${this.host}:${this.port}`);
      return;
    }

    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        this.handleRequest(req, res);
      });

      this.server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.log(`Port ${this.port} is in use, trying ${this.port + 1}`);
          this.port += 1;
          if (this.port <= 3010) {
            this.server.listen(this.port, this.host);
          } else {
            reject(new Error('No available ports found'));
          }
        } else {
          reject(err);
        }
      });

      this.server.listen(this.port, this.host, () => {
        this.isRunning = true;
        console.log(`Test server running on http://${this.host}:${this.port}`);
        console.log(`Serving files from: ${this.projectRoot}`);
        resolve();
      });
    });
  }

  /**
   * Stop the test server
   * @returns {Promise<void>}
   */
  async stop() {
    if (!this.isRunning || !this.server) {
      return;
    }

    return new Promise((resolve) => {
      this.server.close(() => {
        this.isRunning = false;
        console.log('Test server stopped');
        resolve();
      });
    });
  }

  /**
   * Handle incoming HTTP requests
   * @param {http.IncomingMessage} req 
   * @param {http.ServerResponse} res 
   */
  handleRequest(req, res) {
    let urlPath = req.url;
    
    // Remove query parameters
    const queryIndex = urlPath.indexOf('?');
    if (queryIndex !== -1) {
      urlPath = urlPath.substring(0, queryIndex);
    }

    // Handle API endpoints for match data
    if (urlPath === '/api/match-data') {
      this.handleMatchDataAPI(req, res);
      return;
    }

    // Serve index.html for root path
    if (urlPath === '/') {
      urlPath = '/index.html';
    }

    const filePath = path.join(this.projectRoot, urlPath);
    
    // Security check - prevent directory traversal
    if (!filePath.startsWith(this.projectRoot)) {
      this.sendError(res, 403, 'Forbidden');
      return;
    }

    // Log request for debugging
    console.log(`${req.method} ${req.url} -> ${filePath}`);

    this.serveFile(req, res, filePath);
  }

  /**
   * Serve static files
   * @param {http.IncomingMessage} req 
   * @param {http.ServerResponse} res 
   * @param {string} filePath 
   */
  serveFile(req, res, filePath) {
    // Check if file exists
    fs.access(filePath, fs.constants.F_OK, (err) => {
      if (err) {
        this.sendError(res, 404, 'File not found');
        return;
      }

      // Get file stats
      fs.stat(filePath, (err, stats) => {
        if (err) {
          this.sendError(res, 500, 'Internal server error');
          return;
        }

        // Don't serve directories
        if (stats.isDirectory()) {
          this.sendError(res, 404, 'Not found');
          return;
        }

        // Determine content type
        const ext = path.extname(filePath).toLowerCase();
        const contentType = this.mimeTypes[ext] || 'application/octet-stream';

        // Set headers
        this.setCommonHeaders(res, req);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Length', stats.size);
        
        // Handle conditional requests
        const ifModifiedSince = req.headers['if-modified-since'];
        if (ifModifiedSince && new Date(ifModifiedSince) >= stats.mtime) {
          res.statusCode = 304;
          res.end();
          return;
        }

        res.setHeader('Last-Modified', stats.mtime.toUTCString());

        // Handle HEAD requests
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          res.end();
          return;
        }

        // Stream the file
        const readStream = fs.createReadStream(filePath);
        
        readStream.on('error', (err) => {
          console.error('Error reading file:', err);
          if (!res.headersSent) {
            this.sendError(res, 500, 'Error reading file');
          }
        });

        res.statusCode = 200;
        readStream.pipe(res);
      });
    });
  }

  /**
   * Set common headers for all responses
   * @param {http.ServerResponse} res
   * @param {http.IncomingMessage} req
   */
  setCommonHeaders(res, req) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    
    // Cache-busting headers for OBS browser source
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Last-Modified', new Date().toUTCString());
    res.setHeader('ETag', `"${Date.now()}"`);
    
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  }

  /**
   * Handle match data API endpoints
   * @param {http.IncomingMessage} req 
   * @param {http.ServerResponse} res 
   */
  handleMatchDataAPI(req, res) {
    const matchDataPath = path.join(this.projectRoot, 'match-data.json');
    
    switch (req.method) {
      case 'GET':
        // Load match data
        this.loadMatchData(res, matchDataPath);
        break;
      case 'POST':
        // Save match data
        this.saveMatchData(req, res, matchDataPath);
        break;
      case 'OPTIONS':
        // Handle preflight requests
        this.setCommonHeaders(res, req);
        res.statusCode = 200;
        res.end();
        break;
      default:
        this.sendError(res, 405, 'Method not allowed');
    }
  }

  /**
   * Load match data from file
   * @param {http.ServerResponse} res 
   * @param {string} filePath 
   */
  loadMatchData(res, filePath) {
    fs.access(filePath, fs.constants.F_OK, (err) => {
      if (err) {
        // File doesn't exist, return default structure
        const defaultData = {
          version: "1.0",
          currentMatch: {
            player1: {
              name: "Player 1",
              score: 0,
              character: "",
              team: ""
            },
            player2: {
              name: "Player 2",
              score: 0,
              character: "",
              team: ""
            },
            round: {
              name: "Winners Finals",
              match: "Game 1",
              currentGame: 1,
              bestOf: 3
            },
            tournament: {
              name: "",
              event: "",
              date: new Date().toISOString().split('T')[0]
            },
            timestamp: new Date().toISOString()
          },
          matchHistory: [],
          presetRounds: [
            "Winners Finals",
            "Losers Finals",
            "Grand Finals",
            "Winners Semifinals",
            "Losers Semifinals",
            "Winners Quarterfinals",
            "Losers Quarterfinals",
            "Winners Round 1",
            "Losers Round 1",
            "Pools",
            "Top 8",
            "Top 16",
            "Top 32",
            "Finals",
            "Semifinals",
            "Quarterfinals"
          ],
          presetMatches: [
            "Game 1",
            "Game 2",
            "Game 3",
            "Game 4",
            "Game 5"
          ]
        };
        
        this.setCommonHeaders(res, {});
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(defaultData, null, 2));
        return;
      }

      // Read and return the file
      fs.readFile(filePath, 'utf8', (err, data) => {
        if (err) {
          this.sendError(res, 500, 'Error reading match data file');
          return;
        }

        try {
          const jsonData = JSON.parse(data);
          this.setCommonHeaders(res, {});
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(jsonData, null, 2));
        } catch (parseErr) {
          this.sendError(res, 500, 'Error parsing match data file');
        }
      });
    });
  }

  /**
   * Save match data to file
   * @param {http.IncomingMessage} req 
   * @param {http.ServerResponse} res 
   * @param {string} filePath 
   */
  saveMatchData(req, res, filePath) {
    let body = '';
    
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    
    req.on('end', () => {
      try {
        const matchData = JSON.parse(body);
        
        // Write to file
        fs.writeFile(filePath, JSON.stringify(matchData, null, 2), 'utf8', (err) => {
          if (err) {
            console.error('Error saving match data:', err);
            this.sendError(res, 500, 'Error saving match data');
            return;
          }
          
          this.setCommonHeaders(res, {});
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, message: 'Match data saved successfully' }));
        });
      } catch (parseErr) {
        this.sendError(res, 400, 'Invalid JSON data');
      }
    });
    
    req.on('error', (err) => {
      console.error('Error reading request body:', err);
      this.sendError(res, 500, 'Error reading request data');
    });
  }

  /**
   * Send error response
   * @param {http.ServerResponse} res 
   * @param {number} statusCode 
   * @param {string} message 
   */
  sendError(res, statusCode, message) {
    this.setCommonHeaders(res, {});
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'text/plain');
    res.end(message);
  }

  /**
   * Get server information
   * @returns {Object}
   */
  getInfo() {
    return {
      isRunning: this.isRunning,
      port: this.port,
      host: this.host,
      url: `http://${this.host}:${this.port}`,
      projectRoot: this.projectRoot
    };
  }
}

/**
 * Utility functions for server management
 */

/**
 * Find an available port
 * @param {number} startPort 
 * @param {string} host 
 * @returns {Promise<number>}
 */
async function findAvailablePort(startPort = 3000, host = 'localhost') {
  for (let port = startPort; port <= startPort + 10; port++) {
    if (await isPortAvailable(port, host)) {
      return port;
    }
  }
  throw new Error('No available ports found');
}

/**
 * Check if a port is available
 * @param {number} port 
 * @param {string} host 
 * @returns {Promise<boolean>}
 */
function isPortAvailable(port, host) {
  return new Promise((resolve) => {
    const server = http.createServer();
    
    server.on('error', () => {
      resolve(false);
    });
    
    server.listen(port, host, () => {
      server.close(() => {
        resolve(true);
      });
    });
  });
}

/**
 * Start server with automatic port detection
 * @param {Object} options 
 * @returns {Promise<TestServer>}
 */
async function startTestServer(options = {}) {
  const server = new TestServer(options);
  
  if (options.autoPort) {
    server.port = await findAvailablePort(server.port, server.host);
  }
  
  await server.start();
  return server;
}

// Handle process termination
let globalServer = null;

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down server...');
  if (globalServer) {
    await globalServer.stop();
  }
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down server...');
  if (globalServer) {
    await globalServer.stop();
  }
  process.exit(0);
});

// CLI usage
if (require.main === module) {
  const args = process.argv.slice(2);
  const options = {
    port: 3000,
    host: 'localhost',
    autoPort: true
  };

  // Parse command line arguments
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' || arg === '-p') {
      options.port = parseInt(args[i + 1]) || 3000;
      i++;
    } else if (arg === '--host' || arg === '-h') {
      options.host = args[i + 1] || 'localhost';
      i++;
    } else if (arg === '--no-auto-port') {
      options.autoPort = false;
    }
  }

  // Start the server
  startTestServer(options)
    .then((server) => {
      globalServer = server;
      console.log(`Server info:`, server.getInfo());
      console.log('Press Ctrl+C to stop the server');
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

module.exports = {
  TestServer,
  startTestServer,
  findAvailablePort,
  isPortAvailable
};
