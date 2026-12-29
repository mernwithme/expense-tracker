import express from 'express';
import {
    generateInsights,
    getSavingTips,
    predictRisk,
    getCachedInsights,
    getAIChatHistory
} from '../controllers/aiController.js';
import {agentChat,approveDraft,rejectDraft} from '../controllers/agentController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(authenticateToken);
router.post('/generate-insights', generateInsights);
router.get('/saving-tips', getSavingTips);
router.get('/predict-risk', predictRisk);
router.get('/cached', getCachedInsights);

// Interactive Chat Endpoints
router.post('/chat', agentChat);
router.post('/drafts/:id/approve',approveDraft);
router.post('/drafts/:id/reject',rejectDraft);
router.get('/chat/history', getAIChatHistory);

export default router;
