interface Expense {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
}

let expenses: Expense[] = [];

document.addEventListener('DOMContentLoaded', () => {
  loadExpenses();
  setupEventListeners();
  renderExpenses();
});

function setupEventListeners(): void {
  const addBtn = document.getElementById('addBtn') as HTMLButtonElement;
  const clearFormBtn = document.getElementById('clearFormBtn') as HTMLButtonElement;
  const deleteAllBtn = document.getElementById('deleteAllBtn') as HTMLButtonElement;
  const filterCategory = document.getElementById('filterCategory') as HTMLSelectElement;

  addBtn.addEventListener('click', addExpense);
  clearFormBtn.addEventListener('click', clearForm);
  deleteAllBtn.addEventListener('click', deleteAllExpenses);
  filterCategory.addEventListener('change', filterExpenses);

  const dateInput = document.getElementById('date') as HTMLInputElement;
  dateInput.valueAsDate = new Date();
}

function addExpense(): void {
  const amountInput = document.getElementById('amount') as HTMLInputElement;
  const categorySelect = document.getElementById('category') as HTMLSelectElement;
  const descriptionInput = document.getElementById('description') as HTMLInputElement;
  const dateInput = document.getElementById('date') as HTMLInputElement;

  const amount = parseFloat(amountInput.value);
  const category = categorySelect.value;
  const description = descriptionInput.value;
  const date = dateInput.value;

  if (!amount || amount <= 0 || !category || !description || !date) {
    alert('Please fill in all fields with valid data');
    return;
  }

  const expense: Expense = {
    id: Date.now().toString(),
    amount,
    category,
    description,
    date
  };

  expenses.push(expense);
  saveExpenses();
  renderExpenses();
  clearForm();
}

function clearForm(): void {
  (document.getElementById('amount') as HTMLInputElement).value = '';
  (document.getElementById('category') as HTMLSelectElement).value = '';
  (document.getElementById('description') as HTMLInputElement).value = '';
  const dateInput = document.getElementById('date') as HTMLInputElement;
  dateInput.valueAsDate = new Date();
}

function deleteAllExpenses(): void {
  if (confirm('Are you sure you want to delete all expenses?')) {
    expenses = [];
    saveExpenses();
    renderExpenses();
  }
}

function filterExpenses(): void {
  renderExpenses();
}

function renderExpenses(): void {
  const filterValue = (document.getElementById('filterCategory') as HTMLSelectElement).value;
  const filtered = filterValue ? expenses.filter(e => e.category === filterValue) : expenses;

  const expensesList = document.getElementById('expensesList') as HTMLDivElement;
  const deleteAllBtn = document.getElementById('deleteAllBtn') as HTMLButtonElement;

  if (filtered.length === 0) {
    expensesList.innerHTML = '<p class="empty-message">No expenses yet. Add one to get started!</p>';
    deleteAllBtn.style.display = 'none';
  } else {
    expensesList.innerHTML = filtered
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .map(expense => `
        <div class="expense-item">
          <div class="expense-info">
            <h4>${expense.description}</h4>
            <p class="expense-category">${expense.category}</p>
            <p class="expense-date">${new Date(expense.date).toLocaleDateString()}</p>
          </div>
          <div class="expense-amount">₹ ${expense.amount.toFixed(2)}</div>
          <button class="btn btn-delete" onclick="deleteExpense('${expense.id}')">Delete</button>
        </div>
      `).join('');
    deleteAllBtn.style.display = 'inline-block';
  }

  updateSummary(filtered);
}

function deleteExpense(id: string): void {
  expenses = expenses.filter(e => e.id !== id);
  saveExpenses();
  renderExpenses();
}

function updateSummary(filtered: Expense[]): void {
  const total = filtered.reduce((sum, e) => sum + e.amount, 0);
  const count = filtered.length;
  const average = count > 0 ? total / count : 0;

  const totalExpensesEl = document.getElementById('totalExpenses') as HTMLElement;
  const expenseCountEl = document.getElementById('expenseCount') as HTMLElement;
  const averageExpenseEl = document.getElementById('averageExpense') as HTMLElement;

  totalExpensesEl.textContent = `₹ ${total.toFixed(2)}`;
  expenseCountEl.textContent = count.toString();
  averageExpenseEl.textContent = `₹ ${average.toFixed(2)}`;
}

function saveExpenses(): void {
  localStorage.setItem('expenses', JSON.stringify(expenses));
}

function loadExpenses(): void {
  const saved = localStorage.getItem('expenses');
  expenses = saved ? JSON.parse(saved) : [];
}
