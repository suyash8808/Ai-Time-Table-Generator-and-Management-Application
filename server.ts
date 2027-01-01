import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AssistantChatRequest,
  AssistantConversationTurn,
  TimetableSolveRequest,
} from './src/types/index.ts';
import {
  GEMINI_FLASH_MODEL,
  classifyGeminiError,
  isGeminiConfigured,
} from './server/geminiClient.ts';
import { generateAssistantReply } from './server/assistantService.ts';
import {
  solveTimetable,
  validateTimetableRequest,
} from './server/timetableSolver.ts';
import { requireFirebaseAuth } from './server/authMiddleware.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  // Check whether the server-side Gemini API key is available
  app.get('/api/assistant/status', (_req, res) => {
    res.json({
      configured: isGeminiConfigured(),
      model: GEMINI_FLASH_MODEL,
    });
  });

  // Live Gemini-powered scheduling assistant endpoint (auth-protected)
  app.post('/api/assistant/chat', requireFirebaseAuth, async (req, res) => {
    try {
      if (!isGeminiConfigured()) {
        res.status(503).json({
          code: 'GEMINI_NOT_CONFIGURED',
          category: 'Server configuration error',
          httpStatus: 503,
          model: GEMINI_FLASH_MODEL,
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable live AI responses.',
        });
        return;
      }

      const body = req.body as Partial<AssistantChatRequest> | undefined;
      if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          category: 'Server configuration error',
          httpStatus: 400,
          model: GEMINI_FLASH_MODEL,
          error: 'Please provide at least one message to send to the assistant.',
        });
        return;
      }

      const validMessages: AssistantConversationTurn[] = body.messages
        .filter(
          (m): m is AssistantConversationTurn =>
            Boolean(m) &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
        .map((m) => ({
          role: m.role,
          content: m.content.trim().slice(0, 8000),
        }));

      if (validMessages.length === 0 || validMessages[validMessages.length - 1].role !== 'user') {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          category: 'Server configuration error',
          httpStatus: 400,
          model: GEMINI_FLASH_MODEL,
          error: 'The latest message must be a non-empty user prompt.',
        });
        return;
      }

      const result = await generateAssistantReply(validMessages, body.workspaceContext);
      res.json(result);
    } catch (error) {
      const classified = classifyGeminiError(error);
      console.error(
        `[assistant/chat] model=${classified.model} category="${classified.category}" code=${classified.code} upstreamStatus=${classified.upstreamStatus ?? 'none'} httpStatus=${classified.statusCode}: ${classified.message}`
      );
      res.status(classified.statusCode).json({
        code: classified.code,
        category: classified.category,
        httpStatus: classified.upstreamStatus ?? classified.statusCode,
        model: classified.model,
        error: classified.message,
      });
    }
  });

  // Timetable feasibility validation endpoint (auth-protected)
  app.post('/api/timetable/validate', requireFirebaseAuth, (req, res) => {
    try {
      const body = req.body as Partial<TimetableSolveRequest> | undefined;
      if (
        !body ||
        !body.settings ||
        !Array.isArray(body.teachers) ||
        !Array.isArray(body.subjects) ||
        !Array.isArray(body.classes) ||
        !Array.isArray(body.assignments)
      ) {
        res.status(400).json({
          error: 'Invalid timetable validation payload. Provide settings, teachers, subjects, classes, and assignments.',
        });
        return;
      }

      const result = validateTimetableRequest(body as TimetableSolveRequest);
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected validation error.';
      console.error(`[timetable/validate] ${message}`);
      res.status(500).json({ error: message });
    }
  });

  // Real constraint-based timetable generation endpoint (auth-protected)
  app.post('/api/timetable/generate', requireFirebaseAuth, (req, res) => {
    try {
      const body = req.body as Partial<TimetableSolveRequest> | undefined;
      if (
        !body ||
        !body.settings ||
        !Array.isArray(body.teachers) ||
        !Array.isArray(body.subjects) ||
        !Array.isArray(body.classes) ||
        !Array.isArray(body.assignments)
      ) {
        res.status(400).json({
          error: 'Invalid timetable generation payload. Provide settings, teachers, subjects, classes, and assignments.',
        });
        return;
      }

      const result = solveTimetable(body as TimetableSolveRequest);
      if (result.status === 'infeasible') {
        res.status(422).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected scheduling engine error.';
      console.error(`[timetable/generate] ${message}`);
      res.status(500).json({ error: message });
    }
  });

  // Handle unknown /api/* routes cleanly with JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `Smart Timetable server running on http://${HOST}:${PORT} (mode: ${isProduction ? 'production' : 'development'}, gemini configured: ${isGeminiConfigured()})`
    );
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
