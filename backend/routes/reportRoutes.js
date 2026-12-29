import express from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { getPreferences, updatePreferences, getReportHistory, triggerReport } from '../controllers/reportController.js';

const router = express.Router();

router.use(authenticateToken); // Protect all report routes

router.get('/preferences', getPreferences);
router.put('/preferences', updatePreferences);
router.get('/history', getReportHistory);
// Explicit opt-in only for local development. Production cannot enable this endpoint.
router.post('/trigger', (req, res, next) => {
    if (process.env.NODE_ENV !== 'development' || process.env.ENABLE_DEV_REPORT_TRIGGER !== '1') {
        return res.status(403).json({ success: false, message: 'Manual report triggering is disabled.' });
    }
    next();
}, triggerReport);

export default router;
