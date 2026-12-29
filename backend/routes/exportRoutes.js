import express from 'express';
import Expense from '../models/Expense.js';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { generateCSV, generateExcel, generatePDF } from '../services/exportService.js';
import { transactionQuery } from '../services/transactionService.js';

const router = express.Router();
router.use(authenticateToken);

// Reuse the same owner-scoped, validated date-range query as transaction history.
const buildExpenseQuery = (userId, category, startDate, endDate) =>
    transactionQuery(userId, { category, startDate, endDate });

router.get('/csv', async (req, res) => {
    try {
        const { category, startDate, endDate } = req.query;
        const query = buildExpenseQuery(req.user.userId, category, startDate, endDate);
        const expenses = await Expense.find(query).sort({ date: -1 });

        if (expenses.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No expenses found for the selected criteria'
            });
        }

        const total = expenses.reduce((sum, exp) => sum + (exp.amountMinor ?? Math.round(exp.amount*100)), 0)/100;
        const summary = {
            total,
            count: expenses.length,
            avgExpense: total / expenses.length
        };
        const csv = generateCSV(expenses, summary);
        const filename = `expenses_${new Date().toISOString().split('T')[0]}.csv`;
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(csv);

    } catch (error) {
        if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
        console.error('CSV export error:', error);
        res.status(500).json({
            success: false,
            message: 'Error exporting CSV'
        });
    }
});

router.get('/excel', async (req, res) => {
    try {
        const { category, startDate, endDate } = req.query;
        const query = buildExpenseQuery(req.user.userId, category, startDate, endDate);
        const expenses = await Expense.find(query).sort({ date: -1 });

        if (expenses.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No expenses found for the selected criteria'
            });
        }

        const total = expenses.reduce((sum, exp) => sum + (exp.amountMinor ?? Math.round(exp.amount*100)), 0)/100;
        const summary = {
            total,
            count: expenses.length,
            avgExpense: total / expenses.length
        };
        const excelBuffer = await generateExcel(expenses, summary);
        const filename = `expenses_${new Date().toISOString().split('T')[0]}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(excelBuffer);

    } catch (error) {
        if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
        console.error('Excel export error:', error);
        res.status(500).json({
            success: false,
            message: 'Error exporting Excel'
        });
    }
});

router.get('/pdf', async (req, res) => {
    try {
        const { category, startDate, endDate } = req.query;
        const query = buildExpenseQuery(req.user.userId, category, startDate, endDate);

        const [expenses, user] = await Promise.all([
            Expense.find(query).sort({ date: -1 }),
            User.findById(req.user.userId)
        ]);

        if (expenses.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No expenses found for the selected criteria'
            });
        }

        const total = expenses.reduce((sum, exp) => sum + (exp.amountMinor ?? Math.round(exp.amount*100)), 0)/100;
        const summary = {
            total,
            count: expenses.length,
            avgExpense: total / expenses.length,
            startDate: startDate || expenses[expenses.length - 1].date,
            endDate: endDate || expenses[0].date
        };
        const pdfBuffer = await generatePDF(expenses, summary, user ? user.name : 'User');
        const filename = `expense_report_${new Date().toISOString().split('T')[0]}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(pdfBuffer);

    } catch (error) {
        if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
        console.error('PDF export error:', error);
        res.status(500).json({
            success: false,
            message: 'Error exporting PDF'
        });
    }
});

export default router;
