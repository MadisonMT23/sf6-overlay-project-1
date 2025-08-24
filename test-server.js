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
   * Set common HTTP headers
   * @param {http.ServerResponse} res 
   * @param {http.IncomingMessage} req 
   */
  setCommonHeaders(res, req) {
    // CORS headers for cross-origin testing
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-OBS-Browser-Source');

    // OBS browser source simulation headers
    if (req && req.headers && req.headers['x-obs-browser-source']) {
      // Use CSP frame-ancestors instead of non-standard X-Frame-Options
      res.setHeader('Content-Security-Policy', 'frame-ancestors *');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }

    // Cache control for development
    if (process.env.NODE_ENV === 'development') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else {
      // Enable caching for static assets in production-like testing
      res.setHeader('Cache-Control', 'public, max-age=300'); // 5 minutes
    }

    // Security headers
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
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
