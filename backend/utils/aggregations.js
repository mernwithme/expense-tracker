import mongoose from "mongoose";
import Expense from "../models/Expense.js";
import { minorExpression } from "./money.js";
const months = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const filter = (userId, start, end) => ({
  ...{ userId: new mongoose.Types.ObjectId(userId), type: { $ne: "Income" } },
  ...(start || end
    ? {
        date: {
          ...(start ? { $gte: new Date(start) } : {}),
          ...(end ? { $lte: new Date(end) } : {}),
        },
      }
    : {}),
});
const major = (key) => ({ $divide: [key, 100] });
export const getCategoryWiseTotals = (userId, start, end) =>
  Expense.aggregate([
    { $match: filter(userId, start, end) },
    {
      $group: {
        _id: "$category",
        minor: { $sum: minorExpression },
        count: { $sum: 1 },
      },
    },
    { $sort: { minor: -1, _id: 1 } },
    {
      $project: { _id: 0, category: "$_id", total: major("$minor"), count: 1 },
    },
  ]);
export const getMonthlyTrend = (userId, monthsCount = 6) =>
  Expense.aggregate([
    { $match: filter(userId) },
    {
      $group: {
        _id: { year: { $year: "$date" }, month: { $month: "$date" } },
        minor: { $sum: minorExpression },
        count: { $sum: 1 },
      },
    },
    { $sort: { "_id.year": -1, "_id.month": -1 } },
    { $limit: monthsCount },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        monthName: { $arrayElemAt: [months, "$_id.month"] },
        total: major("$minor"),
        count: 1,
      },
    },
  ]);
export const getCategoryMonthlyTrend = (userId, monthsCount = 6) =>
  Expense.aggregate([
    { $match: filter(userId) },
    {
      $group: {
        _id: {
          year: { $year: "$date" },
          month: { $month: "$date" },
          category: "$category",
        },
        minor: { $sum: minorExpression },
      },
    },
    {
      $group: {
        _id: { year: "$_id.year", month: "$_id.month" },
        categories: {
          $push: { category: "$_id.category", total: major("$minor") },
        },
        minor: { $sum: "$minor" },
      },
    },
    { $sort: { "_id.year": -1, "_id.month": -1 } },
    { $limit: monthsCount },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        categories: 1,
        monthTotal: major("$minor"),
      },
    },
  ]);
export const getYearlySummary = (userId, year) =>
  Expense.aggregate([
    {
      $match: filter(
        userId,
        new Date(Date.UTC(year, 0, 1)),
        new Date(Date.UTC(year + 1, 0, 1) - 1),
      ),
    },
    {
      $group: {
        _id: { $month: "$date" },
        minor: { $sum: minorExpression },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        month: "$_id",
        monthName: { $arrayElemAt: [months, "$_id"] },
        total: major("$minor"),
        count: 1,
      },
    },
  ]);
export const getTopCategories = (userId, limit = 5, start, end) =>
  Expense.aggregate([
    { $match: filter(userId, start, end) },
    {
      $group: {
        _id: "$category",
        minor: { $sum: minorExpression },
        count: { $sum: 1 },
      },
    },
    { $sort: { minor: -1, _id: 1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        category: "$_id",
        total: major("$minor"),
        count: 1,
        avgExpense: major({ $round: [{ $divide: ["$minor", "$count"] }, 0] }),
      },
    },
  ]);
