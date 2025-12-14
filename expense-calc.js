var expenses = [];
document.addEventListener('DOMContentLoaded', function () {
    loadExpenses();
    setupEventListeners();
    renderExpenses();
});
function setupEventListeners() {
    var addBtn = document.getElementById('addBtn');
    var clearFormBtn = document.getElementById('clearFormBtn');
    var deleteAllBtn = document.getElementById('deleteAllBtn');
    var filterCategory = document.getElementById('filterCategory');
    addBtn.addEventListener('click', addExpense);
    clearFormBtn.addEventListener('click', clearForm);
    deleteAllBtn.addEventListener('click', deleteAllExpenses);
    filterCategory.addEventListener('change', filterExpenses);
    var dateInput = document.getElementById('date');
    dateInput.valueAsDate = new Date();
}
function addExpense() {
    var amountInput = document.getElementById('amount');
    var categorySelect = document.getElementById('category');
    var descriptionInput = document.getElementById('description');
    var dateInput = document.getElementById('date');
    var amount = parseFloat(amountInput.value);
    var category = categorySelect.value;
    var description = descriptionInput.value;
    var date = dateInput.value;
    if (!amount || amount <= 0 || !category || !description || !date) {
        alert('Please fill in all fields with valid data');
        return;
    }
    var expense = {
        id: Date.now().toString(),
        amount: amount,
        category: category,
        description: description,
        date: date
    };
    expenses.push(expense);
    saveExpenses();
    renderExpenses();
    clearForm();
}
function clearForm() {
    document.getElementById('amount').value = '';
    document.getElementById('category').value = '';
    document.getElementById('description').value = '';
    var dateInput = document.getElementById('date');
    dateInput.valueAsDate = new Date();
}
function deleteAllExpenses() {
    if (confirm('Are you sure you want to delete all expenses?')) {
        expenses = [];
        saveExpenses();
        renderExpenses();
    }
}
function filterExpenses() {
    renderExpenses();
}
function renderExpenses() {
    var filterValue = document.getElementById('filterCategory').value;
    var filtered = filterValue ? expenses.filter(function (e) { return e.category === filterValue; }) : expenses;
    var expensesList = document.getElementById('expensesList');
    var deleteAllBtn = document.getElementById('deleteAllBtn');
    if (filtered.length === 0) {
        expensesList.innerHTML = '<p class="empty-message">No expenses yet. Add one to get started!</p>';
        deleteAllBtn.style.display = 'none';
    }
    else {
        expensesList.innerHTML = filtered
            .sort(function (a, b) { return new Date(b.date).getTime() - new Date(a.date).getTime(); })
            .map(function (expense) { return "\n        <div class=\"expense-item\">\n          <div class=\"expense-info\">\n            <h4>".concat(expense.description, "</h4>\n            <p class=\"expense-category\">").concat(expense.category, "</p>\n            <p class=\"expense-date\">").concat(new Date(expense.date).toLocaleDateString(), "</p>\n          </div>\n          <div class=\"expense-amount\">\u20B9 ").concat(expense.amount.toFixed(2), "</div>\n          <button class=\"btn btn-delete\" onclick=\"deleteExpense('").concat(expense.id, "')\">Delete</button>\n        </div>\n      "); }).join('');
        deleteAllBtn.style.display = 'inline-block';
    }
    updateSummary(filtered);
}
function deleteExpense(id) {
    expenses = expenses.filter(function (e) { return e.id !== id; });
    saveExpenses();
    renderExpenses();
}
function updateSummary(filtered) {
    var total = filtered.reduce(function (sum, e) { return sum + e.amount; }, 0);
    var count = filtered.length;
    var average = count > 0 ? total / count : 0;
    var totalExpensesEl = document.getElementById('totalExpenses');
    var expenseCountEl = document.getElementById('expenseCount');
    var averageExpenseEl = document.getElementById('averageExpense');
    totalExpensesEl.textContent = "\u20B9 ".concat(total.toFixed(2));
    expenseCountEl.textContent = count.toString();
    averageExpenseEl.textContent = "\u20B9 ".concat(average.toFixed(2));
}
function saveExpenses() {
    localStorage.setItem('expenses', JSON.stringify(expenses));
}
function loadExpenses() {
    var saved = localStorage.getItem('expenses');
    expenses = saved ? JSON.parse(saved) : [];
}
