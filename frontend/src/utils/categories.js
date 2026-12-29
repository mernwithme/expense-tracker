// Keep this list in sync with backend/utils/categories.js (contract covered by backend tests).
export const expenseCategories = Object.freeze([
  "Food", "Travel", "Rent", "Shopping", "Entertainment", "Healthcare",
  "Bills", "Education", "Others",
]);
export const incomeCategories = Object.freeze(["Salary", "Freelance", "Interest", "Gift", "Others"]);
export const categories = Object.freeze([...new Set([...expenseCategories, ...incomeCategories])]);
export const categoriesForType = (type) =>
  type === "Expense" ? expenseCategories : type === "Income" ? incomeCategories : categories;
export const validCategory = (type, category) => categoriesForType(type).includes(category);
