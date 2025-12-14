const API_URL = 'http://localhost:3000/api';
let categoryChart = null;
let spendingCountChart = null;
let spendingChart = null;
let currentViewMode = 'weekly';
let currentPeriodStart = null; // 'yyyy-mm-dd'
let currentPeriodEnd = null;   // 'yyyy-mm-dd'

// Color mapping so same category gets same color across charts
let categoryColorMapAmount = {};
let categoryColorMapCount = {};
let editingExpenseId = null;
const DEFAULT_PALETTE_AMOUNT = [
  '#FF6384', '#FF9F40', '#FFCE56', '#9966FF', '#8E44AD', '#E67E22',
  '#4BC0C0', '#36A2EB', '#2ECC71', '#3498DB', '#E74C3C', '#1ABC9C'
];
const DEFAULT_PALETTE_COUNT = [
  '#2b2d42', '#8d99ae', '#ef233c', '#d90429', '#f77f00', '#fcbf49',
  '#a8dadc', '#457b9d', '#2a9d8f', '#264653', '#e76f51', '#e9c46a'
];
let _paletteIdxAmount = 0;
let _paletteIdxCount = 0;

function getColorsForLabels(type, labels) {
  const colors = [];
  labels.forEach((label) => {
    const key = String(label).split(' — ')[0].trim();
    if (type === 'amount') {
      if (!categoryColorMapAmount[key]) {
        categoryColorMapAmount[key] = DEFAULT_PALETTE_AMOUNT[_paletteIdxAmount % DEFAULT_PALETTE_AMOUNT.length];
        _paletteIdxAmount++;
      }
      colors.push(categoryColorMapAmount[key]);
    } else {
      if (!categoryColorMapCount[key]) {
        categoryColorMapCount[key] = DEFAULT_PALETTE_COUNT[_paletteIdxCount % DEFAULT_PALETTE_COUNT.length];
        _paletteIdxCount++;
      }
      colors.push(categoryColorMapCount[key]);
    }
  });
  return colors;
}

document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  setDefaultDate();
  loadPeriodFromLocalStorage();
  loadExpenses();
});
 

// helper to add Authorization header when token present. Accepts either full URL or path.
async function apiFetch(pathOrUrl, opts = {}) {
  let url = pathOrUrl;
  if (!/^https?:\/\//i.test(pathOrUrl)) {
    // relative path (may start with /)
    url = API_URL + (pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`);
  }
  const token = localStorage.getItem('token');
  const headers = Object.assign({}, opts.headers || {});
  if (!headers['Content-Type'] && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(url, Object.assign({}, opts, { headers }));
  if (res.status === 401) {
    // unauthorized — clear token and redirect to login
    try { localStorage.removeItem('token'); } catch (e) {}
    window.location.href = '/login.html';
    return res;
  }
  return res;
}

function setupEventListeners() {
  const addBtn = document.getElementById('addBtn');
  const clearFormBtn = document.getElementById('clearFormBtn');
  const deleteAllBtn = document.getElementById('deleteAllBtn');
  const filterCategory = document.getElementById('filterCategory');
  const viewWeekly = document.getElementById('viewWeekly');
  const viewMonthly = document.getElementById('viewMonthly');
  const applyPeriodBtn = document.getElementById('applyPeriodBtn');
  const startDateInput = document.getElementById('startDate');
  const endDateInput = document.getElementById('endDate');
  const clearPeriodBtn = document.getElementById('clearPeriodBtn');
  const appliedPeriodBadge = document.getElementById('appliedPeriodBadge');
  const badgeClearBtn = document.getElementById('badgeClearBtn');
  const cancelEditBtn = document.getElementById('cancelEditBtn');

  addBtn.addEventListener('click', addExpense);
  clearFormBtn.addEventListener('click', clearForm);
  deleteAllBtn.addEventListener('click', deleteAllExpenses);
  filterCategory.addEventListener('change', loadExpenses);
  viewWeekly.addEventListener('click', () => switchView('weekly'));
  viewMonthly.addEventListener('click', () => switchView('monthly'));
  applyPeriodBtn.addEventListener('click', () => applyPeriod());
  startDateInput.addEventListener('change', () => {});
  endDateInput.addEventListener('change', () => {});
  clearPeriodBtn.addEventListener('click', () => clearPeriod());
  if (badgeClearBtn) badgeClearBtn.addEventListener('click', () => clearPeriod());
  if (cancelEditBtn) cancelEditBtn.addEventListener('click', () => cancelEdit());
}

function setDefaultDate() {
  const dateInput = document.getElementById('date');
  dateInput.valueAsDate = new Date();
  // set sensible defaults for the start/end inputs (last 7 days)
  const startDate = document.getElementById('startDate');
  const endDate = document.getElementById('endDate');
  const today = new Date();
  const prev = new Date();
  prev.setDate(today.getDate() - 6);
  if (startDate) startDate.valueAsDate = prev;
  if (endDate) endDate.valueAsDate = today;
}

async function addExpense() {
  const amountInput = document.getElementById('amount');
  const categorySelect = document.getElementById('category');
  const descriptionInput = document.getElementById('description');
  const dateInput = document.getElementById('date');

  const amount = parseFloat(amountInput.value);
  const category = categorySelect.value;
  const description = descriptionInput.value;
  const date = dateInput.value;

  if (!amount || amount <= 0 || !category || !description || !date) {
    alert('Please fill in all fields with valid data');
    return;
  }

  try {
    let response;
    if (editingExpenseId) {
      // update existing expense
      response = await apiFetch(`/expense/${editingExpenseId}`, {
        method: 'PUT',
        body: JSON.stringify({ amount, category, description, date })
      });
    } else {
      response = await apiFetch('/add-expense', {
        method: 'POST',
        body: JSON.stringify({ amount, category, description, date })
      });
    }

    if (response.ok) {
      // reset editing state and form
      const wasEditing = Boolean(editingExpenseId);
      editingExpenseId = null;
      const addBtn = document.getElementById('addBtn');
      addBtn.textContent = 'Add Expense';
      addBtn.classList.remove('btn-save');
      const cancelBtn = document.getElementById('cancelEditBtn');
      if (cancelBtn) cancelBtn.style.display = 'none';
      clearForm();
      loadExpenses();
      alert(wasEditing ? 'Expense updated successfully!' : 'Expense added successfully!');
    } else {
      alert('Failed to add/update expense');
    }
  } catch (error) {
    console.error('Error adding expense:', error);
    alert('Error: ' + error.message);
  }
}

function clearForm() {
  document.getElementById('amount').value = '';
  document.getElementById('category').value = '';
  document.getElementById('description').value = '';
  setDefaultDate();
}

async function loadExpenses() {
  const filterCategory = document.getElementById('filterCategory').value;

  try {
    // Build URL with optional category and optional period start/end
    let url = `${API_URL}/expenses`;
    const params = [];
    if (filterCategory) params.push(`category=${encodeURIComponent(filterCategory)}`);
    if (currentPeriodStart && currentPeriodEnd) {
      params.push(`startDate=${currentPeriodStart}`);
      params.push(`endDate=${currentPeriodEnd}`);
    }
    if (params.length) url += `?${params.join('&')}`;

    const response = await apiFetch(url);
    const expenses = await response.json();

    renderExpenses(expenses);
    updateCharts(expenses);
    updateSummary(expenses);
  } catch (error) {
    console.error('Error loading expenses:', error);
  }
}

function renderExpenses(expenses) {
  const expensesList = document.getElementById('expensesList');
  const deleteAllBtn = document.getElementById('deleteAllBtn');

  if (expenses.length === 0) {
    expensesList.innerHTML = '<p class="empty-message">No expenses yet. Add one to get started!</p>';
    deleteAllBtn.style.display = 'none';
  } else {
    expensesList.innerHTML = expenses
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map(expense => `
        <div id="expense-${expense.id}" class="expense-item" data-amount="${parseFloat(expense.amount)}" data-category="${expense.category}" data-description="${escapeHtml(expense.description)}" data-date="${expense.date}">
          <div class="expense-info">
            <h4>${escapeHtml(expense.description)}</h4>
            <p class="expense-category">${getCategoryEmoji(expense.category)} ${expense.category}</p>
            <p class="expense-date">${new Date(expense.date).toLocaleDateString()}</p>
          </div>
          <div class="expense-amount">₹ ${parseFloat(expense.amount).toFixed(2)}</div>
          <div class="expense-actions">
            <button class="icon-btn btn-edit" title="Edit" onclick="editExpense(${expense.id})">✏️</button>
            <button class="icon-btn" title="Delete" onclick="deleteExpense(${expense.id})">🗑️</button>
          </div>
        </div>
      `).join('');
    deleteAllBtn.style.display = 'inline-block';
  }
}

async function deleteExpense(id) {
  if (confirm('Delete this expense?')) {
    try {
      const response = await apiFetch(`/expense/${id}`, { method: 'DELETE' });
      if (response.ok) {
        loadExpenses();
      }
    } catch (error) {
      console.error('Error deleting expense:', error);
    }
  }
}

async function deleteAllExpenses() {
  if (confirm('Are you sure you want to delete ALL expenses? This cannot be undone!')) {
    try {
      const response = await apiFetch('/all-expenses', { method: 'DELETE' });
      if (response.ok) {
        loadExpenses();
      }
    } catch (error) {
      console.error('Error deleting all expenses:', error);
    }
  }
}

// Helper to escape HTML when inserting text into innerHTML
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function editExpense(id) {
  const wrapper = document.getElementById(`expense-${id}`);
  if (!wrapper) return;
  editingExpenseId = id;
  const amount = wrapper.dataset.amount;
  const category = wrapper.dataset.category;
  const description = wrapper.dataset.description;
  const date = wrapper.dataset.date;

  document.getElementById('amount').value = amount;
  document.getElementById('category').value = category;
  document.getElementById('description').value = description;
  document.getElementById('date').value = date;

  const addBtn = document.getElementById('addBtn');
  addBtn.textContent = 'Save';
  addBtn.classList.add('btn-save');
  const cancelBtn = document.getElementById('cancelEditBtn');
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
}

function cancelEdit() {
  editingExpenseId = null;
  clearForm();
  const addBtn = document.getElementById('addBtn');
  addBtn.textContent = 'Add Expense';
  addBtn.classList.remove('btn-save');
  const cancelBtn = document.getElementById('cancelEditBtn');
  if (cancelBtn) cancelBtn.style.display = 'none';
}

function updateSummary(expenses) {
  const total = expenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);
  const count = expenses.length;
  const average = count > 0 ? total / count : 0;

  document.getElementById('totalExpenses').textContent = `₹ ${total.toFixed(2)}`;
  document.getElementById('expenseCount').textContent = count;
  document.getElementById('averageExpense').textContent = `₹ ${average.toFixed(2)}`;
}

function updateCharts(expenses) {
  updateCategoryChart(expenses);
  // category (amount) always reflects all loaded expenses
  // spending count doughnut should reflect selected period (week/month)
  updateSpendingCountChartPeriod();
  updateSpendingChart();
}

function updateCategoryChart(expenses) {
  const categoryData = {};

  expenses.forEach(expense => {
    if (!categoryData[expense.category]) {
      categoryData[expense.category] = 0;
    }
    categoryData[expense.category] += parseFloat(expense.amount);
  });

  const labels = Object.keys(categoryData);
  const data = Object.values(categoryData);

  const ctx = document.getElementById('categoryChart').getContext('2d');

  if (categoryChart) {
    categoryChart.destroy();
  }

  const labeled = labels.map((cat, i) => `${getCategoryEmoji(cat)} ${cat} — ₹ ${data[i].toFixed(2)}`);

  categoryChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labeled,
      datasets: [{
        label: 'Spending Amount (₹)',
        data: data,
        backgroundColor: getColorsForLabels('amount', labels.map(cat => getCategoryEmoji(cat) + ' ' + cat)),
        borderColor: '#fff',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          position: 'right'
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              const v = context.parsed !== undefined ? context.parsed : context.raw;
              return context.label + ': ₹ ' + (typeof v === 'number' ? v.toFixed(2) : v);
            }
          }
        }
      }
    }
  });
}

// Fetch expenses for the selected period (current week or current month)
// Compute start/end date for the period based on selected period date and currentViewMode
// computePeriodRange: if start/end provided, return them; else use currentPeriodStart/currentPeriodEnd
function computePeriodRange(start, end) {
  if (start && end) return { startDate: start, endDate: end };
  if (currentPeriodStart && currentPeriodEnd) return { startDate: currentPeriodStart, endDate: currentPeriodEnd };
  return null;
}

async function fetchExpensesForPeriod(startArg, endArg) {
  const range = computePeriodRange(startArg, endArg);
  if (!range) {
    // no period applied — return all expenses (respecting filterCategory if set)
    const filterCategory = document.getElementById('filterCategory')?.value;
    let urlAll = `${API_URL}/expenses`;
    if (filterCategory) urlAll += `?category=${encodeURIComponent(filterCategory)}`;
    try {
      const respAll = await apiFetch(urlAll);
      if (!respAll.ok) return [];
      return await respAll.json();
    } catch (err) {
      console.error('Error fetching all expenses:', err);
      return [];
    }
  }
  const { startDate, endDate } = range;
  // include category filter if present
  const filterCategory = document.getElementById('filterCategory')?.value;
  let url = `${API_URL}/expenses?startDate=${startDate}&endDate=${endDate}`;
  if (filterCategory) url += `&category=${encodeURIComponent(filterCategory)}`;
  try {
    const resp = await apiFetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    return data;
  } catch (err) {
    console.error('Error fetching period expenses:', err);
    return [];
  }
}

// Update doughnut chart showing number of transactions per category for the selected period
async function updateSpendingCountChartPeriod() {
  const expenses = await fetchExpensesForPeriod();

  const categoryCounts = {};
  expenses.forEach(expense => {
    if (!categoryCounts[expense.category]) categoryCounts[expense.category] = 0;
    categoryCounts[expense.category] += 1;
  });

  const labels = Object.keys(categoryCounts);
  const counts = Object.values(categoryCounts);

  const ctx = document.getElementById('spendingCountChart').getContext('2d');
  if (spendingCountChart) spendingCountChart.destroy();

  // include counts in labels for clearer legend
  const labeled = labels.map((cat, i) => `${getCategoryEmoji(cat)} ${cat} — ${counts[i]}`);
  const colors = getColorsForLabels('count', labeled);

  // if no data, render a single gray slice with 'No data' label so chart is visible
  if (labels.length === 0) {
    const noDataLabel = ['No data'];
    const noDataCounts = [1];
    const noColors = ['#e0e0e0'];
    if (spendingCountChart) spendingCountChart.destroy();
    spendingCountChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: noDataLabel,
        datasets: [{ label: 'Number of Transactions', data: noDataCounts, backgroundColor: noColors, borderColor: '#fff', borderWidth: 2 }]
      },
      options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'right' } } }
    });
    return;
  }

  spendingCountChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labeled,
      datasets: [{
        label: 'Number of Transactions',
        data: counts,
        backgroundColor: colors,
        borderColor: '#fff',
        borderWidth: 2
      }]
    },
    plugins: [{
      id: 'sliceLabel',
      afterDatasetsDraw(chart, args, options) {
        const ctx = chart.ctx;
        ctx.save();
        const dataset = chart.data.datasets[0];
        const meta = chart.getDatasetMeta(0);
        meta.data.forEach((arc, i) => {
          const val = dataset.data[i];
          if (val === null || val === undefined) return;
          const center = arc.getCenterPoint();
          // Reduce font size for very small arcs
          let fontSize = 14;
          ctx.font = `${fontSize}px sans-serif`;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          // If the arc is very small, place label outside (skip for now)
          ctx.fillText(String(val), center.x, center.y);
        });
        ctx.restore();
      }
    }],
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { position: 'right' },
        tooltip: {
          callbacks: {
            label: function(context) {
              return context.label + ': ' + context.parsed + ' transaction(s)';
            }
          }
        }
      }
    }
  });
}

// Update category amount doughnut for selected period
async function updateCategoryChartPeriod() {
  const expenses = await fetchExpensesForPeriod();

  const categoryData = {};
  expenses.forEach(expense => {
    if (!categoryData[expense.category]) categoryData[expense.category] = 0;
    categoryData[expense.category] += parseFloat(expense.amount);
  });

  const labels = Object.keys(categoryData);
  const data = Object.values(categoryData);

  const ctx = document.getElementById('categoryChart').getContext('2d');
  if (categoryChart) categoryChart.destroy();
  // add amount to labels for legend clarity
  const labeled = labels.map((cat, i) => `${getCategoryEmoji(cat)} ${cat} — ₹ ${data[i].toFixed(2)}`);
  // if no data, render a 'No data' slice so the chart is visible
  if (labels.length === 0) {
    const noLabel = ['No data'];
    const noVals = [1];
    categoryChart = new Chart(ctx, {
      type: 'doughnut',
      data: { labels: noLabel, datasets: [{ label: 'Spending Amount (₹)', data: noVals, backgroundColor: ['#e0e0e0'], borderColor: '#fff', borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'right' } } }
    });
    return;
  }

  const colors = getColorsForLabels('amount', labeled);

  categoryChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labeled,
      datasets: [{
        label: 'Spending Amount (₹)',
        data: data,
        backgroundColor: colors,
        borderColor: '#fff',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: { legend: { position: 'right' } }
    }
  });
}

async function updateSpendingChart() {
  try {
    let endpoint = currentViewMode === 'weekly' ? '/weekly-spending' : '/monthly-spending';
    // include applied period if present so server aggregates within that range
    let endpointUrl = API_URL + endpoint;
    if (currentPeriodStart && currentPeriodEnd) {
      endpointUrl += `?startDate=${currentPeriodStart}&endDate=${currentPeriodEnd}`;
    }
    const response = await apiFetch(endpointUrl);
    const data = await response.json();

    // Filter out empty entries and sort properly
    const filteredData = data.filter(item => item.total && parseFloat(item.total) > 0).sort((a, b) => {
      const yearDiff = parseInt(a.year) - parseInt(b.year);
      if (yearDiff !== 0) return yearDiff;
      if (currentViewMode === 'weekly') {
        return parseInt(a.week) - parseInt(b.week);
      } else {
        return parseInt(a.month) - parseInt(b.month);
      }
    });

    const labels = filteredData.map(item => {
      if (currentViewMode === 'weekly') {
        return `Week ${item.week}, ${item.year}`;
      } else {
        const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                       'July', 'August', 'September', 'October', 'November', 'December'];
        return `${months[parseInt(item.month) - 1]} ${item.year}`;
      }
    });

    const amounts = filteredData.map(item => parseFloat(item.total) || 0);

    const ctx = document.getElementById('spendingChart').getContext('2d');

    if (spendingChart) {
      spendingChart.destroy();
    }

    spendingChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        // primary bar dataset and a threshold line dataset (₹25,000)
        datasets: [{
          label: currentViewMode === 'weekly' ? 'Weekly Spending' : 'Monthly Spending',
          data: amounts,
          backgroundColor: '#667eea',
          borderColor: '#5568d3',
          borderWidth: 1,
          borderRadius: 5,
          maxBarThickness: 40,
          barPercentage: 0.7,
          categoryPercentage: 0.8
        }, {
          type: 'line',
          label: 'Threshold (₹25,000)',
          data: amounts.map(() => 25000),
          borderColor: '#e74c3c',
          borderWidth: 2,
          borderDash: [6, 6],
          pointRadius: 0,
          fill: false,
          order: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top'
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                const v = context.parsed && context.parsed.y !== undefined ? context.parsed.y : context.parsed || context.raw;
                return '₹ ' + (typeof v === 'number' ? v.toFixed(2) : v);
              }
            }
          }
        },
        scales: {
          x: {
            title: {
              display: true,
              text: currentViewMode === 'weekly' ? 'Week' : 'Month',
              color: '#333',
              font: { weight: '600' }
            }
          },
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Amount (₹)',
              color: '#333',
              font: { weight: '600' }
            },
            ticks: {
              callback: function(value) {
                return '₹ ' + value.toFixed(0);
              }
            }
          }
        }
      }
    });
  } catch (error) {
    console.error('Error updating spending chart:', error);
  }
}

// generate n distinct colors using HSL
function generateColors(n) {
  const colors = [];
  for (let i = 0; i < n; i++) {
    const hue = Math.round((360 / n) * i);
    colors.push(`hsl(${hue} 70% 55%)`);
  }
  return colors;
}

// Backwards-compatible: keep generateColors but prefer palette mapping

function switchView(mode) {
  currentViewMode = mode;
  
  document.getElementById('viewWeekly').classList.toggle('active', mode === 'weekly');
  document.getElementById('viewMonthly').classList.toggle('active', mode === 'monthly');
  // reload expenses and charts for the new view (list respects applied period)
  loadExpenses();
}

// Called when user clicks Apply on period picker
function applyPeriod() {
  const start = document.getElementById('startDate').value;
  const end = document.getElementById('endDate').value;
  if (!start || !end) {
    alert('Please select both start and end dates for the period');
    return;
  }
  if (new Date(start) > new Date(end)) {
    alert('Start date cannot be after end date');
    return;
  }
  currentPeriodStart = start;
  currentPeriodEnd = end;
  savePeriodToLocalStorage();
  showAppliedPeriodBadge(currentPeriodStart, currentPeriodEnd);
  // reload list and charts using the applied period
  loadExpenses();
}

function clearPeriod() {
  currentPeriodStart = null;
  currentPeriodEnd = null;
  const startInput = document.getElementById('startDate');
  const endInput = document.getElementById('endDate');
  if (startInput) startInput.value = '';
  if (endInput) endInput.value = '';
  removePeriodFromLocalStorage();
  hideAppliedPeriodBadge();
  loadExpenses();
}

function showAppliedPeriodBadge(startDate, endDate) {
  const badge = document.getElementById('appliedPeriodBadge');
  if (!badge) return;
  const rangeSpan = document.getElementById('appliedRange');
  const s = new Date(startDate).toLocaleDateString();
  const e = new Date(endDate).toLocaleDateString();
  if (rangeSpan) rangeSpan.textContent = `${s} — ${e}`;
  badge.style.display = 'inline-block';
}

function hideAppliedPeriodBadge() {
  const badge = document.getElementById('appliedPeriodBadge');
  if (!badge) return;
  const rangeSpan = document.getElementById('appliedRange');
  if (rangeSpan) rangeSpan.textContent = '';
  badge.style.display = 'none';
}

// Persist applied period to localStorage
function savePeriodToLocalStorage() {
  if (currentPeriodStart && currentPeriodEnd) {
    const obj = { start: currentPeriodStart, end: currentPeriodEnd };
    try {
      localStorage.setItem('appliedPeriod', JSON.stringify(obj));
    } catch (e) {
      console.warn('Could not save period to localStorage', e);
    }
  }
}

function removePeriodFromLocalStorage() {
  try {
    localStorage.removeItem('appliedPeriod');
  } catch (e) {
    console.warn('Could not remove period from localStorage', e);
  }
}

function loadPeriodFromLocalStorage() {
  try {
    const raw = localStorage.getItem('appliedPeriod');
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && obj.start && obj.end) {
      currentPeriodStart = obj.start;
      currentPeriodEnd = obj.end;
      const startInput = document.getElementById('startDate');
      const endInput = document.getElementById('endDate');
      if (startInput) startInput.value = currentPeriodStart;
      if (endInput) endInput.value = currentPeriodEnd;
      showAppliedPeriodBadge(currentPeriodStart, currentPeriodEnd);
    }
  } catch (e) {
    console.warn('Could not load period from localStorage', e);
  }
}

function getCategoryEmoji(category) {
  const emojis = {
    'Food': '🍔',
    'Transport': '🚗',
    'Entertainment': '🎬',
    'Utilities': '💡',
    'Shopping': '🛍️',
    'Health': '🏥',
    'Other': '📌'
  };
  return emojis[category] || '📌';
}
