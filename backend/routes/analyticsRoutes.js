import express from 'express';
import {
    getCategoryTotals,
    getMonthlyTrendData,
    getCategoryTrendData,
    getYearlySummaryData,
    getOverspendingCategories,
    getTopSpendingCategories,
    getDashboardAnalytics
} from '../controllers/analyticsController.js';
import { getMonthlyTrend } from '../utils/aggregations.js';
import { forecast } from '../services/forecastService.js';
import { spendingSummary,currentPeriod } from '../services/transactionService.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(authenticateToken);
router.get('/dashboard', getDashboardAnalytics);
router.get('/forecast',async(req,res,next)=>{try{const now=new Date();const months=(await getMonthlyTrend(req.user.userId,7)).filter(m=>m.year!==now.getUTCFullYear()||m.month!==now.getUTCMonth()+1).slice(-6);const result=forecast(months);const current=await spendingSummary(req.user.userId,currentPeriod());res.json({success:true,data:{...result,unusualSpending:result.available&&current.totalExpenses>result.typicalRange[1],currentExpenses:current.totalExpenses}});}catch(e){next(e);}});
router.get('/category-totals', getCategoryTotals);
router.get('/monthly-trend', getMonthlyTrendData);
router.get('/category-trend', getCategoryTrendData);
router.get('/yearly-summary', getYearlySummaryData);
router.get('/overspending', getOverspendingCategories);
router.get('/top-categories', getTopSpendingCategories);

export default router;
