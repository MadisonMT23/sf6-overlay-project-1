const http = require('http');

// Test the API endpoint
function testAPI() {
  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/match-data',
    method: 'GET',
    headers: {
      'Content-Type': 'application/json'
    }
  };

  const req = http.request(options, (res) => {
    console.log(`Status: ${res.statusCode}`);
    console.log(`Headers:`, res.headers);
    
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      console.log('Response data:');
      console.log(data);
    });
  });

  req.on('error', (err) => {
    console.error('Request error:', err);
  });

  req.end();
}

// Test POST request
function testPostAPI() {
  const testData = {
    version: "1.0",
    currentMatch: {
      player1: {
        name: "Test Player 1",
        score: 5,
        character: "Ryu",
        team: "Team A"
      },
      player2: {
        name: "Test Player 2",
        score: 3,
        character: "Ken",
        team: "Team B"
      },
      round: {
        name: "Test Round",
        match: "Game 1",
        currentGame: 1,
        bestOf: 3
      },
      tournament: {
        name: "Test Tournament",
        event: "Test Event",
        date: new Date().toISOString().split('T')[0]
      },
      timestamp: new Date().toISOString()
    }
  };

  const postData = JSON.stringify(testData);

  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/match-data',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    }
  };

  const req = http.request(options, (res) => {
    console.log(`POST Status: ${res.statusCode}`);
    console.log(`POST Headers:`, res.headers);
    
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      console.log('POST Response data:');
      console.log(data);
    });
  });

  req.on('error', (err) => {
    console.error('POST Request error:', err);
  });

  req.write(postData);
  req.end();
}

console.log('Testing GET API...');
testAPI();

setTimeout(() => {
  console.log('\nTesting POST API...');
  testPostAPI();
}, 1000);
