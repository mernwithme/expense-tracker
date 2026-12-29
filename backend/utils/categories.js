// "Others" is deliberately available for both types, including uncategorized imports.
export const expenseCategories = Object.freeze([
  "Food", "Travel", "Rent", "Shopping", "Entertainment", "Healthcare",
  "Bills", "Education", "Others",
]);
export const incomeCategories = Object.freeze(["Salary", "Freelance", "Interest", "Gift", "Others"]);
export const categories = Object.freeze([...new Set([...expenseCategories, ...incomeCategories])]);
export const categoriesForType = (type) =>
  type === "Expense" ? expenseCategories : type === "Income" ? incomeCategories : [];
export const validCategory = (type, category) => categoriesForType(type).includes(category);
export function assertCategory(type, category) {
  if (!validCategory(type, category)) {
    throw Object.assign(new Error("Choose a valid category for the transaction type."), { status: 400, code: "CATEGORY_TYPE_MISMATCH" });
  }
}
