const express = require('express');
const dotenv = require('dotenv');
const queryController = require('./controllers/queryController');

// Load environment variables
dotenv.config();

const app = express();

// Middleware
app.use(express.json());

// Routes
app.post('/api/query', (req, res) => queryController.handleQuery(req, res));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Smart SQL Assistant is running.' });
});

// Start Server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Smart SQL Assistant running on port ${PORT}`);
  console.log(`Ensuring LLM API Key is configured: ${process.env.GEMINI_API_KEY ? 'Yes' : 'No'}`);
});
