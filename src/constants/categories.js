
const { CATEGORY_TYPE, CATEGORY_SOURCE } = require("./codes");

const DEFAULT_CATEGORIES = Object.freeze([
  // Expense categories
  { categoryId: 1, name: "Food", type: CATEGORY_TYPE.EXPENSE, icon: "utensils" },
  { categoryId: 2, name: "Travel", type: CATEGORY_TYPE.EXPENSE, icon: "plane" },
  { categoryId: 3, name: "Shopping", type: CATEGORY_TYPE.EXPENSE, icon: "shopping-bag" },
  { categoryId: 4, name: "Bills", type: CATEGORY_TYPE.EXPENSE, icon: "receipt" },
  { categoryId: 5, name: "Rent", type: CATEGORY_TYPE.EXPENSE, icon: "house" },
  { categoryId: 6, name: "Entertainment", type: CATEGORY_TYPE.EXPENSE, icon: "clapperboard" },
  { categoryId: 7, name: "Health", type: CATEGORY_TYPE.EXPENSE, icon: "heart-pulse" },
  { categoryId: 8, name: "Education", type: CATEGORY_TYPE.EXPENSE, icon: "graduation-cap" },
  { categoryId: 9, name: "Subscription", type: CATEGORY_TYPE.EXPENSE, icon: "repeat" },
  { categoryId: 10, name: "Other", type: CATEGORY_TYPE.EXPENSE, icon: "shapes" },

  // Income categories
  { categoryId: 101, name: "Salary", type: CATEGORY_TYPE.INCOME, icon: "briefcase-business" },
  { categoryId: 102, name: "Freelance", type: CATEGORY_TYPE.INCOME, icon: "laptop" },
  { categoryId: 103, name: "Business", type: CATEGORY_TYPE.INCOME, icon: "building-2" },
  { categoryId: 104, name: "Investment", type: CATEGORY_TYPE.INCOME, icon: "chart-no-axes-combined" },
  { categoryId: 105, name: "Gift", type: CATEGORY_TYPE.INCOME, icon: "gift" },
  { categoryId: 106, name: "Other", type: CATEGORY_TYPE.INCOME, icon: "shapes" },
].map((category) =>
  Object.freeze({
    ...category,
    source: CATEGORY_SOURCE.DEFAULT,
  })
));

module.exports = { DEFAULT_CATEGORIES };
