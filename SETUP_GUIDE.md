# Expense Calculator with Database & Charts - Setup Guide

## Prerequisites
- **Node.js** (v14+) - [Download](https://nodejs.org)
- **MySQL Server** - [Download](https://dev.mysql.com/downloads/mysql/)

## Installation & Setup

### 1. Install Dependencies
All packages are already installed. If needed, run:
```bash
npm install
```

### 2. Start MySQL Server

#### On Windows:
- **Option A (MySQL installed as service):**
  ```powershell
  net start MySQL80
  ```
  
- **Option B (Manual start):**
  Find MySQL installation folder and run `mysqld.exe`

- **Option C (Using command line):**
  ```powershell
  "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe"
  ```

#### On Mac/Linux:
```bash
mysql.server start
```

### 3. Verify MySQL Connection
```powershell
mysql -u root -p
```
(Leave password blank or enter your MySQL password if you set one)

If MySQL won't connect, check:
- MySQL service is running
- `database.js` has correct credentials (default: user=root, password='')

### 4. Start the Node.js Server
```powershell
npm start
```

You should see:
```
Server running at http://localhost:3000
Database initialized successfully
```

### 5. Open in Browser
Go to: `http://localhost:3000/expense-calc-db.html`

## Features

✅ **Add/Remove Expenses** - Track spending with categories, descriptions, and dates
✅ **Doughnut Chart** - Visual breakdown of expenses by category
✅ **Weekly/Monthly Charts** - See spending trends over time
✅ **Summary Cards** - Total, count, and average expenses
✅ **Filter by Category** - View specific expense types
✅ **Persistent Storage** - All data saved in MySQL database
✅ **Responsive Design** - Works on desktop and mobile

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/add-expense` | Add new expense |
| GET | `/api/expenses` | Get all expenses (supports filtering) |
| DELETE | `/api/expense/:id` | Delete specific expense |
| DELETE | `/api/all-expenses` | Delete all expenses |
| GET | `/api/summary` | Get spending summary by category |
| GET | `/api/weekly-spending` | Get weekly spending data |
| GET | `/api/monthly-spending` | Get monthly spending data |

## File Structure

```
expense-calc-db.html       → Main HTML file with Chart.js
expense-calc-db.js         → Frontend JavaScript (API calls, charts)
expense-calc.css           → Styling (already includes chart styles)
server.js                  → Express backend server
database.js                → MySQL connection & initialization
package.json               → Dependencies configuration
```

## Troubleshooting

### "Cannot connect to database"
- Verify MySQL is running: `mysql -u root`
- Check credentials in `database.js`
- Default: user=`root`, password=`` (empty)

### "Port 3000 already in use"
```powershell
Get-NetTCPConnection -LocalPort 3000
Stop-Process -Id <PID> -Force
```

### Charts not showing
- Open browser DevTools (F12)
- Check Console for errors
- Ensure server is running (`http://localhost:3000`)

### CORS errors
- Make sure server is running before opening HTML
- Don't open HTML directly from file system, use `http://localhost:3000`

## To Build Desktop App (Electron)

Already have Electron installed. To create a desktop wrapper:

```powershell
npm install electron-builder --save-dev
```

Then create `main.js` (Electron entry point) and update `package.json` scripts.

---

**Enjoy tracking your expenses!** 💰
