import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { doc, onSnapshot, setDoc, getDoc, getDocFromServer, serverTimestamp } from 'firebase/firestore';
import {
  LayoutDashboard,
  PieChart,
  HandCoins,
  Briefcase,
  Settings,
  Plus,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  LogIn,
  LogOut,
  CheckCircle2,
  Cloud,
  Wallet,
  TrendingUp,
  TrendingDown,
  Scale,
  PiggyBank
} from 'lucide-react';
import { auth, googleProvider, db } from './firebase';
import {
  CATEGORIES,
  getCategoryInfo,
  formatVND,
  getCurrentYearMonth
} from './constants/categories';
import logoImg from './assets/logo_expense_tracker.jpeg';
import bgImg from './assets/expensetracker.jpeg';
import TransactionModal from './components/TransactionModal';
import DebtModal from './components/DebtModal';
import ChartsDashboard from './components/ChartsDashboard';
import { callGeminiAppraisal } from './utils/geminiAppraisal';

const STORAGE_KEY = 'expense_tracker_web_data_v1';
const VALID_TABS = ['home', 'stats', 'debts', 'assets', 'settings'];

function getTabFromPath() {
  const slug = window.location.pathname.replace(/^\/+|\/+$/g, '');
  return VALID_TABS.includes(slug) ? slug : 'home';
}

export default function App() {
  const [activeTab, setActiveTabState] = useState(getTabFromPath);

  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    const nextPath = tab === 'home' ? '/' : `/${tab}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  useEffect(() => {
    const onPopState = () => setActiveTabState(getTabFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [transactions, setTransactions] = useState([]);
  const [debts, setDebts] = useState([]);
  const [assets, setAssets] = useState([]);
  const [initialBalance, setInitialBalance] = useState(0);
  const [initialBalanceInput, setInitialBalanceInput] = useState('0');

  const [isBalanceHidden, setIsBalanceHidden] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [expandedStatCat, setExpandedStatCat] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('Chưa đăng nhập');
  const [isOnlineSync, setIsOnlineSync] = useState(false);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('expense_theme') || 'trust');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('expense_theme', theme);
  }, [theme]);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtFilter, setDebtFilter] = useState('active'); // 'active' | 'settled' | 'all'
  const [recordModal, setRecordModal] = useState(null); // { debtId, person, type: 'lend' | 'repay' }
  const [recordAmount, setRecordAmount] = useState('');
  const [recordNote, setRecordNote] = useState('');
  const [expandedDebtId, setExpandedDebtId] = useState(null);

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetPrice, setAssetPrice] = useState('');
  const [assetIcon, setAssetIcon] = useState('🏍️');
  const [appraisingId, setAppraisingId] = useState(null);

  // Auth form state
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState('login');

  const isInitialSnapshot = useRef(true);
  const latestDataRef = useRef({ transactions: [], debts: [], assets: [], initialBalance: 0 });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  // Load local data on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setTransactions(Array.isArray(parsed.transactions) ? parsed.transactions : []);
        setDebts(Array.isArray(parsed.debts) ? parsed.debts : []);
        setAssets(Array.isArray(parsed.assets) ? parsed.assets : []);
        const initBal = Number(parsed.initialBalance) || 0;
        setInitialBalance(initBal);
        setInitialBalanceInput(String(initBal));
      }
    } catch {
      // ignore parse errors
    }
  }, []);

  // Keep latestDataRef updated & save locally
  useEffect(() => {
    latestDataRef.current = { transactions, debts, assets, initialBalance };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(latestDataRef.current));
    } catch {
      // ignore storage quota
    }
  }, [transactions, debts, assets, initialBalance]);

  const syncToCloud = async (nextData = latestDataRef.current, targetUser = user) => {
    if (!targetUser) return;
    try {
      setSyncStatus('Đang lưu mây...');
      const docRef = doc(db, 'users', targetUser.uid);
      await setDoc(
        docRef,
        {
          email: targetUser.email,
          initialBalance: nextData.initialBalance,
          transactions: nextData.transactions,
          debts: nextData.debts,
          assets: nextData.assets,
          updatedAt: serverTimestamp(),
          appVersion: '2.0.0-react'
        },
        { merge: true }
      );
      setSyncStatus('🟢 Đã đồng bộ');
      setIsOnlineSync(true);
    } catch (err) {
      console.error('Lỗi đồng bộ:', err);
      setSyncStatus('Lỗi đồng bộ');
      setIsOnlineSync(false);
    }
  };

  // Firebase Auth & Realtime Firestore Listener
  useEffect(() => {
    let unsubscribeSnapshot = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      setUser(currentUser);
      if (!currentUser) {
        setSyncStatus('Chưa đăng nhập');
        setIsOnlineSync(false);
        return;
      }

      setSyncStatus('Đang kết nối...');
      isInitialSnapshot.current = true;
      const docRef = doc(db, 'users', currentUser.uid);

      unsubscribeSnapshot = onSnapshot(
        docRef,
        async (docSnap) => {
          const initial = isInitialSnapshot.current;
          isInitialSnapshot.current = false;

          if (!initial && docSnap.metadata.hasPendingWrites) return;

          if (docSnap.exists()) {
            const data = docSnap.data();
            const cloudTx = Array.isArray(data.transactions) ? data.transactions : [];
            const cloudDebts = Array.isArray(data.debts) ? data.debts : [];
            const cloudAssets = Array.isArray(data.assets) ? data.assets : [];
            const cloudBalance = typeof data.initialBalance === 'number' ? data.initialBalance : 0;

            if (initial && latestDataRef.current.transactions.length > 0 && cloudTx.length === 0) {
              await syncToCloud(latestDataRef.current, currentUser);
            } else {
              setTransactions(cloudTx);
              setDebts(cloudDebts);
              setAssets(cloudAssets);
              setInitialBalance(cloudBalance);
              setInitialBalanceInput(String(cloudBalance));
            }
          } else if (initial) {
            await syncToCloud(latestDataRef.current, currentUser);
          }

          setSyncStatus('🟢 Đã đồng bộ');
          setIsOnlineSync(true);
        },
        (err) => {
          console.error('Lỗi realtime:', err);
          setSyncStatus('Lỗi đồng bộ');
          setIsOnlineSync(false);
          if (err.code === 'permission-denied') {
            showToast('❌ Firestore bị chặn quyền! Kiểm tra Security Rules.');
          }
        }
      );
    });

    const refreshOnResume = async () => {
      if (document.visibilityState === 'hidden' || !auth.currentUser) return;
      try {
        const snap = await getDocFromServer(doc(db, 'users', auth.currentUser.uid));
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.transactions)) setTransactions(data.transactions);
          if (Array.isArray(data.debts)) setDebts(data.debts);
          if (Array.isArray(data.assets)) setAssets(data.assets);
          if (typeof data.initialBalance === 'number') {
            setInitialBalance(data.initialBalance);
            setInitialBalanceInput(String(data.initialBalance));
          }
        }
      } catch {
        // ignore network errors on resume
      }
    };
    document.addEventListener('visibilitychange', refreshOnResume);
    window.addEventListener('focus', refreshOnResume);

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      document.removeEventListener('visibilitychange', refreshOnResume);
      window.removeEventListener('focus', refreshOnResume);
    };
  }, []);

  // Derived calculations
  const totalDebtRemaining = useMemo(() => {
    return debts.reduce((sum, d) => {
      const hasRecords = Array.isArray(d.records);
      const lent = hasRecords
        ? d.records.filter((r) => r.type === 'lend').reduce((s, r) => s + (Number(r.amount) || 0), 0)
        : Number(d.amount) || 0;
      const repaid = hasRecords
        ? d.records.filter((r) => r.type === 'repay').reduce((s, r) => s + (Number(r.amount) || 0), 0)
        : d.settled ? lent : 0;
      return sum + Math.max(0, lent - repaid);
    }, 0);
  }, [debts]);

  const totalAssetsValue = useMemo(() => {
    return assets.reduce((sum, a) => sum + (Number(a.price ?? a.estimatedValue ?? a.purchasePrice) || 0), 0);
  }, [assets]);

  const totalBalance = useMemo(() => {
    return transactions.reduce((acc, tx) => {
      return tx.type === 'income' ? acc + Number(tx.amount) : acc - Number(tx.amount);
    }, Number(initialBalance) || 0) - totalDebtRemaining;
  }, [transactions, initialBalance, totalDebtRemaining]);

  const netWorth = useMemo(() => {
    return totalBalance + totalAssetsValue + totalDebtRemaining;
  }, [totalBalance, totalAssetsValue, totalDebtRemaining]);

  const monthlyTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (!tx.date) return false;
        if (dateStart || dateEnd) {
          if (dateStart && tx.date < dateStart) return false;
          if (dateEnd && tx.date > dateEnd) return false;
          return true;
        }
        return !selectedMonth || tx.date.startsWith(selectedMonth);
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  }, [transactions, selectedMonth, dateStart, dateEnd]);

  const monthlyIncome = useMemo(
    () => monthlyTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0),
    [monthlyTransactions]
  );

  const monthlyExpense = useMemo(
    () => monthlyTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0),
    [monthlyTransactions]
  );

  const filteredTransactions = useMemo(() => {
    return monthlyTransactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const cat = getCategoryInfo(tx.type, tx.category).name.toLowerCase();
        const note = (tx.note || '').toLowerCase();
        return cat.includes(q) || note.includes(q);
      }
      return true;
    });
  }, [monthlyTransactions, filterType, searchQuery]);

  const groupedTransactions = useMemo(() => {
    const groups = {};
    filteredTransactions.forEach((tx) => {
      const d = tx.date || 'Không rõ ngày';
      if (!groups[d]) groups[d] = { date: d, items: [], income: 0, expense: 0 };
      groups[d].items.push(tx);
      if (tx.type === 'income') groups[d].income += Number(tx.amount) || 0;
      else groups[d].expense += Number(tx.amount) || 0;
    });
    return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredTransactions]);



  // Handlers
  const handleSaveTx = (tx) => {
    const exists = transactions.some((t) => t.id === tx.id);
    const nextTx = exists
      ? transactions.map((t) => (t.id === tx.id ? tx : t))
      : [tx, ...transactions];
    setTransactions(nextTx);
    syncToCloud({ ...latestDataRef.current, transactions: nextTx });
    showToast(exists ? '✅ Đã cập nhật giao dịch' : '✅ Đã thêm giao dịch');
  };

  const handleDeleteTx = (id) => {
    const nextTx = transactions.filter((t) => t.id !== id);
    setTransactions(nextTx);
    syncToCloud({ ...latestDataRef.current, transactions: nextTx });
    showToast('🗑️ Đã xóa giao dịch');
  };

  const handleSaveDebt = (debt) => {
    const formattedDebt = {
      id: debt.id,
      person: debt.person,
      records: [
        {
          id: `rec_${Date.now()}`,
          type: debt.type === 'borrow' ? 'repay' : 'lend',
          amount: debt.amount,
          date: debt.date,
          note: debt.note
        }
      ]
    };
    const nextDebts = [formattedDebt, ...debts];
    setDebts(nextDebts);
    syncToCloud({ ...latestDataRef.current, debts: nextDebts });
    showToast('✅ Đã thêm khoản vay/nợ');
  };

  const handleAddDebtRecord = (e) => {
    e.preventDefault();
    if (!recordModal) return;
    const amt = Number(recordAmount);
    if (!amt || amt <= 0) return;

    const newRec = {
      id: `rec_${Date.now()}`,
      type: recordModal.type,
      amount: amt,
      date: new Date().toISOString().slice(0, 10),
      note: recordNote.trim()
    };

    const nextDebts = debts.map((d) => {
      if (d.id !== recordModal.debtId) return d;
      const existingRecords = Array.isArray(d.records)
        ? d.records
        : d.amount
          ? [{ id: `rec_init_${d.id}`, type: 'lend', amount: Number(d.amount), date: d.date || '' }]
          : [];
      return { ...d, records: [...existingRecords, newRec] };
    });

    setDebts(nextDebts);
    syncToCloud({ ...latestDataRef.current, debts: nextDebts });
    setRecordModal(null);
    setRecordAmount('');
    setRecordNote('');
    showToast(recordModal.type === 'lend' ? '✅ Đã ghi nhận cho vay thêm' : '✅ Đã ghi nhận trả nợ');
  };

  const handleDeleteDebt = (id) => {
    const nextDebts = debts.filter((d) => d.id !== id);
    setDebts(nextDebts);
    syncToCloud({ ...latestDataRef.current, debts: nextDebts });
  };

  const handleDeleteDebtRecord = (debtId, recId) => {
    const nextDebts = debts.map((d) => {
      if (d.id !== debtId || !Array.isArray(d.records)) return d;
      return { ...d, records: d.records.filter((r) => r.id !== recId) };
    });
    setDebts(nextDebts);
    syncToCloud({ ...latestDataRef.current, debts: nextDebts });
    showToast('🗑️ Đã xóa lịch sử ghi nhận');
  };

  const handleSaveAsset = (e) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    const newAsset = {
      id: `asset_${Date.now()}`,
      name: assetName.trim(),
      icon: assetIcon,
      purchasePrice: Number(assetPrice) || 0,
      estimatedValue: Number(assetPrice) || 0,
      updatedAt: Date.now()
    };
    const nextAssets = [newAsset, ...assets];
    setAssets(nextAssets);
    syncToCloud({ ...latestDataRef.current, assets: nextAssets });
    setAssetModalOpen(false);
    setAssetName('');
    setAssetPrice('');
    showToast('✅ Đã thêm tài sản');
  };

  const handleDeleteAsset = (id) => {
    const nextAssets = assets.filter((a) => a.id !== id);
    setAssets(nextAssets);
    syncToCloud({ ...latestDataRef.current, assets: nextAssets });
    showToast('🗑️ Đã xóa tài sản');
  };

  const handleAppraiseAsset = async (asset) => {
    setAppraisingId(asset.id);
    try {
      const { price, note } = await callGeminiAppraisal(asset.name);
      if (price > 0) {
        const nextAssets = assets.map((a) =>
          a.id === asset.id ? { ...a, price, estimatedValue: price, note, updatedAt: Date.now() } : a
        );
        setAssets(nextAssets);
        syncToCloud({ ...latestDataRef.current, assets: nextAssets });
        showToast(`🤖 AI định giá "${asset.name}": ${formatVND(price)}`);
      } else {
        showToast('⚠️ AI không trả về mức giá hợp lệ');
      }
    } catch (err) {
      showToast('❌ Lỗi gọi Gemini AI: ' + err.message);
    } finally {
      setAppraisingId(null);
    }
  };

  const handleRestoreFromCloud = async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (!snap.exists()) {
        showToast('⚠️ Chưa có dữ liệu trên mây');
        return;
      }
      const data = snap.data();
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setDebts(Array.isArray(data.debts) ? data.debts : []);
      setAssets(Array.isArray(data.assets) ? data.assets : []);
      setInitialBalance(typeof data.initialBalance === 'number' ? data.initialBalance : 0);
      showToast('☁️ Đã khôi phục dữ liệu từ đám mây!');
    } catch (err) {
      showToast('❌ Lỗi khôi phục: ' + err.message);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('✅ Đăng nhập thành công!');
    } catch (err) {
      showToast('❌ Lỗi đăng nhập Google: ' + err.message);
    }
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, authEmail, authPassword);
      } else {
        await createUserWithEmailAndPassword(auth, authEmail, authPassword);
      }
      showToast('✅ Đăng nhập thành công!');
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    showToast('Đã đăng xuất');
  };

  const maskMoney = (val) => (isBalanceHidden ? '••••••••' : formatVND(val));

  const navItems = [
    { id: 'home', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'stats', label: 'Thống kê', icon: PieChart },
    { id: 'debts', label: 'Vay & Nợ', icon: HandCoins },
    { id: 'assets', label: 'Tài sản', icon: Briefcase },
    { id: 'settings', label: 'Cài đặt & Mây', icon: Settings }
  ];

  const bgOverlay =
    theme === 'cyberpunk'
      ? 'rgba(9, 4, 18, 0.84)'
      : theme === 'cyber'
        ? 'rgba(5, 7, 14, 0.84)'
        : theme === 'cinematic'
          ? 'rgba(6, 8, 13, 0.82)'
          : theme === 'organic'
            ? 'rgba(251, 251, 250, 0.84)'
            : 'rgba(244, 245, 247, 0.82)';

  return (
    <div
      className="app-shell"
      style={{
        backgroundImage: `linear-gradient(${bgOverlay}, ${bgOverlay}), url(${bgImg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon" style={{ overflow: 'hidden', padding: 0 }}>
            <img
              src={logoImg}
              alt="Logo"
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.38)' }}
            />
          </div>
          <div>
            <div className="brand-title">Sổ Thu Chi</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className={`sync-pill ${isOnlineSync ? 'online' : ''}`}>
            <Cloud size={14} />
            <span>{syncStatus}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <header className="topbar">
          <div>
            <h1 className="page-title">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <div className="topbar-actions">
            <input
              type="month"
              className="input"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            />
            <button
              className="btn"
              onClick={() => setIsBalanceHidden((v) => !v)}
              title={isBalanceHidden ? 'Hiện số dư' : 'Ẩn số dư'}
            >
              {isBalanceHidden ? <EyeOff size={17} /> : <Eye size={17} />}
              <span>{isBalanceHidden ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
            >
              <Plus size={18} />
              <span>Thêm giao dịch</span>
            </button>
          </div>
        </header>

        {/* HOME / TRANSACTIONS */}
        {activeTab === 'home' && (
          <>
            <section className="stats-grid compact-mobile" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginBottom: '16px' }}>
              <div className="card">
                <div className="stat-label">
                  <span>Số dư hiện tại (đã trừ nợ)</span>
                  <Wallet size={18} style={{ color: 'var(--primary)' }} />
                </div>
                <div className="stat-value" style={{ fontSize: '1.85rem' }}>{maskMoney(totalBalance)}</div>
              </div>
              <div className="card">
                <div className="stat-label">
                  <span>Tài sản ròng (Net Worth)</span>
                  <Scale size={18} style={{ color: 'var(--primary)' }} />
                </div>
                <div className="stat-value" style={{ fontSize: '1.85rem', color: 'var(--primary)' }}>{maskMoney(netWorth)}</div>
              </div>
            </section>

            <section className="stats-grid compact-mobile" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="card">
                <div className="stat-label">
                  <span>Thu nhập tháng {selectedMonth}</span>
                  <TrendingUp size={17} className="text-income" />
                </div>
                <div className="stat-value text-income">+{maskMoney(monthlyIncome)}</div>
              </div>
              <div className="card">
                <div className="stat-label">
                  <span>Chi tiêu tháng {selectedMonth}</span>
                  <TrendingDown size={17} className="text-expense" />
                </div>
                <div className="stat-value text-expense">-{maskMoney(monthlyExpense)}</div>
              </div>
              <div className="card">
                <div className="stat-label">
                  <span>Còn lại tháng {selectedMonth}</span>
                  <PiggyBank
                    size={17}
                    className={monthlyIncome - monthlyExpense >= 0 ? 'text-income' : 'text-expense'}
                  />
                </div>
                <div className={`stat-value ${monthlyIncome - monthlyExpense >= 0 ? 'text-income' : 'text-expense'}`}>
                  {monthlyIncome - monthlyExpense >= 0 ? '+' : ''}
                  {maskMoney(monthlyIncome - monthlyExpense)}
                </div>
              </div>
              <div className="card">
                <div className="stat-label">
                  <span>Đang cho vay (Nợ)</span>
                  <HandCoins size={17} style={{ color: 'var(--warning)' }} />
                </div>
                <div className="stat-value" style={{ color: 'var(--warning)' }}>{maskMoney(totalDebtRemaining)}</div>
              </div>
            </section>

            <section className="card">
              <div className="filters-bar">
                <input
                  type="text"
                  className="input search-input"
                  placeholder="Tìm theo danh mục hoặc ghi chú..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <input
                  type="date"
                  className="input"
                  title="Từ ngày"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                />
                <input
                  type="date"
                  className="input"
                  title="Đến ngày"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                />
                {(dateStart || dateEnd) && (
                  <button
                    className="btn"
                    onClick={() => {
                      setDateStart('');
                      setDateEnd('');
                    }}
                  >
                    Xóa lọc ngày
                  </button>
                )}
                <select
                  className="input"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                >
                  <option value="all">Tất cả loại</option>
                  <option value="expense">Chỉ chi tiêu</option>
                  <option value="income">Chỉ thu nhập</option>
                </select>
              </div>

              <div className="tx-table-wrap">
                {filteredTransactions.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', padding: '24px 0', textAlign: 'center' }}>
                    Chưa có giao dịch nào trong tháng này.
                  </p>
                ) : (
                  <table className="tx-table">
                    <thead>
                      <tr>
                        <th>Ngày</th>
                        <th>Danh mục</th>
                        <th>Ghi chú</th>
                        <th>Số tiền</th>
                        <th style={{ textAlign: 'right' }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupedTransactions.map((group) => (
                        <React.Fragment key={group.date}>
                          <tr style={{ background: 'rgba(99, 102, 241, 0.08)' }}>
                            <td colSpan={3} style={{ fontWeight: 700, fontSize: '0.85rem', color: '#818cf8' }}>
                              📅 {group.date} ({group.items.length} giao dịch)
                            </td>
                            <td colSpan={2} style={{ textAlign: 'right', fontSize: '0.82rem' }}>
                              {group.income > 0 && (
                                <span className="text-income" style={{ marginRight: '10px' }}>
                                  +{maskMoney(group.income)}
                                </span>
                              )}
                              {group.expense > 0 && (
                                <span className="text-expense">-{maskMoney(group.expense)}</span>
                              )}
                            </td>
                          </tr>
                          {group.items.map((tx) => {
                            const cat = getCategoryInfo(tx.type, tx.categoryId || tx.category, tx.categoryIcon);
                            return (
                              <tr key={tx.id}>
                                <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{tx.date}</td>
                                <td>
                                  <span className="cat-badge">
                                    <span>{cat.icon}</span>
                                    <span>{cat.name}</span>
                                  </span>
                                </td>
                                <td style={{ color: 'var(--text-muted)' }}>{tx.note || '—'}</td>
                                <td className={tx.type === 'income' ? 'text-income' : 'text-expense'} style={{ fontWeight: 600 }}>
                                  {tx.type === 'income' ? '+' : '-'}
                                  {maskMoney(tx.amount)}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    className="btn"
                                    style={{ padding: '6px 8px', marginRight: '6px' }}
                                    onClick={() => {
                                      setEditingTx(tx);
                                      setTxModalOpen(true);
                                    }}
                                    title="Sửa"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    className="btn btn-danger"
                                    style={{ padding: '6px 8px' }}
                                    onClick={() => handleDeleteTx(tx.id)}
                                    title="Xóa"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}

        {/* STATS */}
        {activeTab === 'stats' && (
          <ChartsDashboard transactions={monthlyTransactions} isBalanceHidden={isBalanceHidden} />
        )}
        {activeTab === 'stats' && (
          <>
            <section className="stats-grid" style={{ marginBottom: '20px' }}>
              <div className="card">
                <div className="stat-label">Tổng chi tiêu ({selectedMonth})</div>
                <div className="stat-value text-expense">{maskMoney(monthlyExpense)}</div>
              </div>
              <div className="card">
                <div className="stat-label">Tổng thu nhập ({selectedMonth})</div>
                <div className="stat-value text-income">+{maskMoney(monthlyIncome)}</div>
              </div>
              <div className="card">
                <div className="stat-label">Tỷ lệ tiết kiệm</div>
                <div
                  className="stat-value"
                  style={{
                    color:
                      monthlyIncome > 0 && monthlyIncome - monthlyExpense >= 0
                        ? 'var(--income)'
                        : 'var(--expense)'
                  }}
                >
                  {isBalanceHidden
                    ? '••%'
                    : `${monthlyIncome > 0 ? Math.round(((monthlyIncome - monthlyExpense) / monthlyIncome) * 100) : 0}%`}
                </div>
              </div>
            </section>

            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
              {['expense', 'income'].map((type) => {
                const totalForType = type === 'income' ? monthlyIncome : monthlyExpense;
                const map = {};
                monthlyTransactions
                  .filter((t) => t.type === type)
                  .forEach((t) => {
                    const cat = getCategoryInfo(type, t.categoryId || t.category, t.categoryIcon);
                    map[cat.id] = (map[cat.id] || 0) + (Number(t.amount) || 0);
                  });
              const items = Object.entries(map)
                .map(([catId, total]) => ({
                  ...getCategoryInfo(type, catId),
                  total,
                  percent: totalForType > 0 ? Math.round((total / totalForType) * 100) : 0
                }))
                .sort((a, b) => b.total - a.total);

              return (
                <section key={type} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3>{type === 'expense' ? 'Cơ cấu chi tiêu' : 'Cơ cấu thu nhập'}</h3>
                    <strong className={type === 'expense' ? 'text-expense' : 'text-income'}>
                      {maskMoney(totalForType)}
                    </strong>
                  </div>
                  {items.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)' }}>
                      Chưa có dữ liệu {type === 'expense' ? 'chi tiêu' : 'thu nhập'} trong tháng {selectedMonth}.
                    </p>
                  ) : (
                    <div className="breakdown-list">
                      {items.map((item) => {
                        const key = `${type}:${item.id}`;
                        const isExpanded = expandedStatCat === key;
                        const catTxs = isExpanded
                          ? monthlyTransactions.filter(
                              (t) => t.type === type && getCategoryInfo(type, t.categoryId || t.category, t.categoryIcon).id === item.id
                            )
                          : [];

                        return (
                          <div key={item.id}>
                            <div
                              style={{ cursor: 'pointer' }}
                              onClick={() => setExpandedStatCat((prev) => (prev === key ? null : key))}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem' }}>
                                <span>
                                  {item.icon} {item.name}{' '}
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    {isExpanded ? '▲' : '▼'}
                                  </span>
                                </span>
                                <span>
                                  <strong>{maskMoney(item.total)}</strong> ({item.percent}%)
                                </span>
                              </div>
                              <div className="progress-track">
                                <div
                                  className="progress-fill"
                                  style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                                />
                              </div>
                            </div>

                            {isExpanded && (
                              <div
                                style={{
                                  marginTop: '8px',
                                  padding: '8px 12px',
                                  background: 'var(--bg-app)',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-color)'
                                }}
                              >
                                {catTxs.map((tx) => (
                                  <div
                                    key={tx.id}
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      fontSize: '0.84rem',
                                      padding: '4px 0',
                                      borderBottom: '1px solid var(--border-color)'
                                    }}
                                  >
                                    <span style={{ color: 'var(--text-muted)' }}>
                                      {tx.date} {tx.note ? `• ${tx.note}` : ''}
                                    </span>
                                    <strong className={type === 'income' ? 'text-income' : 'text-expense'}>
                                      {maskMoney(tx.amount)}
                                    </strong>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
            </div>
          </>
        )}

        {/* DEBTS */}
        {activeTab === 'debts' && (() => {
          let grandLent = 0;
          let grandRepaid = 0;
          let activeCount = 0;
          let settledCount = 0;

          const summaries = debts.map((d) => {
            const hasRecords = Array.isArray(d.records);
            const lent = hasRecords
              ? d.records.filter((r) => r.type === 'lend').reduce((s, r) => s + (Number(r.amount) || 0), 0)
              : Number(d.amount) || 0;
            const repaid = hasRecords
              ? d.records.filter((r) => r.type === 'repay').reduce((s, r) => s + (Number(r.amount) || 0), 0)
              : d.settled ? lent : 0;
            const remaining = Math.max(0, lent - repaid);
            const isSettled = remaining === 0 && lent > 0;
            grandLent += lent;
            grandRepaid += repaid;
            if (isSettled) settledCount++;
            else if (lent > 0) activeCount++;
            return { ...d, lent, repaid, remaining, isSettled };
          });

          const grandRemaining = Math.max(0, grandLent - grandRepaid);
          const filteredDebts = summaries.filter((d) => {
            if (debtFilter === 'active') return !d.isSettled;
            if (debtFilter === 'settled') return d.isSettled;
            return true;
          });

          return (
            <>
              <section className="stats-grid compact-mobile">
                <div className="card">
                  <div className="stat-label">Tổng còn nợ</div>
                  <div className="stat-value text-expense">{maskMoney(grandRemaining)}</div>
                </div>
                <div className="card">
                  <div className="stat-label">Đã thu về</div>
                  <div className="stat-value text-income">{maskMoney(grandRepaid)}</div>
                </div>
                <div className="card">
                  <div className="stat-label">Đang theo dõi</div>
                  <div className="stat-value">{activeCount} người</div>
                </div>
              </section>

              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className={`btn ${debtFilter === 'active' ? 'btn-primary' : ''}`} onClick={() => setDebtFilter('active')}>
                      Đang nợ ({activeCount})
                    </button>
                    <button className={`btn ${debtFilter === 'settled' ? 'btn-primary' : ''}`} onClick={() => setDebtFilter('settled')}>
                      Đã tất toán ({settledCount})
                    </button>
                    <button className={`btn ${debtFilter === 'all' ? 'btn-primary' : ''}`} onClick={() => setDebtFilter('all')}>
                      Tất cả ({summaries.length})
                    </button>
                  </div>
                  <button className="btn btn-primary" onClick={() => setDebtModalOpen(true)}>
                    <Plus size={16} /> Thêm người nợ
                  </button>
                </div>

                {filteredDebts.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', padding: '20px 0', textAlign: 'center' }}>
                    {debtFilter === 'active' ? 'Không có ai đang nợ tiền bạn 🎉' : 'Chưa có khoản nợ nào trong mục này.'}
                  </p>
                ) : (
                  <div className="tx-table-wrap">
                    <table className="tx-table">
                      <thead>
                        <tr>
                          <th>Người</th>
                          <th className="hide-mobile">Đã cho vay</th>
                          <th className="hide-mobile">Đã trả</th>
                          <th>Còn lại</th>
                          <th style={{ textAlign: 'right' }}>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDebts.map((d) => (
                          <React.Fragment key={d.id}>
                            <tr
                              style={{ opacity: d.isSettled ? 0.6 : 1, cursor: 'pointer' }}
                              onClick={() => setExpandedDebtId((prev) => (prev === d.id ? null : d.id))}
                            >
                              <td style={{ fontWeight: 600 }}>
                                {d.person || d.name || '—'}{' '}
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  ({Array.isArray(d.records) ? d.records.length : 1} lần)
                                </span>
                              </td>
                              <td className="hide-mobile">{maskMoney(d.lent)}</td>
                              <td className="text-income hide-mobile">{maskMoney(d.repaid)}</td>
                              <td className={d.remaining > 0 ? 'text-expense' : 'text-income'} style={{ fontWeight: 600 }}>
                                {maskMoney(d.remaining)}
                              </td>
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                                <button
                                  className="btn"
                                  style={{ padding: '6px 10px', marginRight: '6px', fontSize: '0.8rem' }}
                                  onClick={() => setRecordModal({ debtId: d.id, person: d.person || d.name, type: 'lend' })}
                                >
                                  + Cho vay
                                </button>
                                <button
                                  className="btn btn-primary"
                                  style={{ padding: '6px 10px', marginRight: '6px', fontSize: '0.8rem', background: 'var(--income)', borderColor: 'var(--income)' }}
                                  onClick={() => setRecordModal({ debtId: d.id, person: d.person || d.name, type: 'repay' })}
                                >
                                  + Trả nợ
                                </button>
                                <button
                                  className="btn btn-danger"
                                  style={{ padding: '6px 8px' }}
                                  onClick={() => handleDeleteDebt(d.id)}
                                  title="Xóa"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                            {expandedDebtId === d.id && Array.isArray(d.records) && (
                              <tr>
                                <td colSpan={5} style={{ background: 'var(--bg-app)', padding: '12px 18px' }}>
                                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                                    Lịch sử giao dịch với {d.person || d.name}:
                                  </div>
                                  {d.records.map((rec, idx) => (
                                    <div
                                      key={rec.id || idx}
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '6px 0',
                                        borderBottom: '1px solid var(--border-color)',
                                        fontSize: '0.86rem'
                                      }}
                                    >
                                      <span>
                                        {rec.type === 'lend' ? '🔴 Cho vay' : '🟢 Trả nợ'} • {rec.date || '—'}{' '}
                                        {rec.note ? `(${rec.note})` : ''}
                                      </span>
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <strong>{maskMoney(rec.amount)}</strong>
                                        {rec.id && (
                                          <button
                                            className="btn btn-danger"
                                            style={{ padding: '3px 6px' }}
                                            onClick={() => handleDeleteDebtRecord(d.id, rec.id)}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          );
        })()}

        {/* ASSETS */}
        {activeTab === 'assets' && (
          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3>Tài sản sở hữu</h3>
              <button className="btn btn-primary" onClick={() => setAssetModalOpen(true)}>
                <Plus size={16} /> Thêm tài sản
              </button>
            </div>
            {assets.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>
                Chưa có tài sản nào được đồng bộ từ tài khoản của bạn.
              </p>
            ) : (
              <div className="stats-grid compact-mobile">
                {assets.map((a) => (
                  <div key={a.id} className="card" style={{ background: 'var(--bg-app)' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '6px' }}>
                      {a.icon || '💼'} {a.name}
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--income)', marginBottom: '6px' }}>
                      {maskMoney(a.price ?? a.estimatedValue ?? a.purchasePrice ?? 0)}
                    </div>
                    {a.note && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                        {a.note}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '6px 8px' }}
                        onClick={() => handleAppraiseAsset(a)}
                        disabled={appraisingId === a.id}
                      >
                        {appraisingId === a.id ? 'Đang định giá...' : '🤖 Định giá AI'}
                      </button>
                      <button
                        className="btn btn-danger"
                        style={{ padding: '6px 8px' }}
                        onClick={() => handleDeleteAsset(a.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SETTINGS & CLOUD */}
        {activeTab === 'settings' && (
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
            <section className="card">
              <h3 style={{ marginBottom: '14px' }}>Tài khoản & Đồng bộ Firebase</h3>
              {user ? (
                <div>
                  <p style={{ marginBottom: '8px' }}>
                    Đang đăng nhập: <strong>{user.email || user.displayName}</strong>
                  </p>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                    Trạng thái: {syncStatus} (Tự động đồng bộ realtime)
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button className="btn" onClick={() => syncToCloud()}>
                      ☁️ Tải lên mây
                    </button>
                    <button className="btn" onClick={handleRestoreFromCloud}>
                      ⬇️ Tải về từ mây
                    </button>
                    <button className="btn btn-danger" onClick={handleLogout}>
                      <LogOut size={16} /> Đăng xuất
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <button
                    className="btn btn-primary"
                    style={{ width: '100%', marginBottom: '16px' }}
                    onClick={handleGoogleLogin}
                  >
                    <LogIn size={16} /> Đăng nhập nhanh với Google
                  </button>

                  <form onSubmit={handleEmailAuth}>
                    <div className="form-group">
                      <label>Email</label>
                      <input
                        type="email"
                        className="input"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Mật khẩu</label>
                      <input
                        type="password"
                        className="input"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                        {authMode === 'login' ? 'Đăng nhập' : 'Đăng ký'}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
                      >
                        {authMode === 'login' ? 'Tạo tài khoản' : 'Đã có TK'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>

            <section className="card">
              <h3 style={{ marginBottom: '14px' }}>Số dư ban đầu</h3>
              <div className="form-group">
                <label>Số dư gốc (VNĐ)</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="number"
                    className="input"
                    style={{ flex: 1 }}
                    value={initialBalanceInput}
                    onChange={(e) => setInitialBalanceInput(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      const val = Number(initialBalanceInput) || 0;
                      setInitialBalance(val);
                      syncToCloud({ ...latestDataRef.current, initialBalance: val });
                      showToast('✅ Đã lưu số dư ban đầu');
                    }}
                  >
                    Lưu số dư
                  </button>
                </div>
              </div>
            </section>

            <section className="card">
              <h3 style={{ marginBottom: '14px' }}>Giao diện (Theme)</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'trust', label: 'Royal' },
                  { id: 'organic', label: 'Teal' },
                  { id: 'cinematic', label: 'Dark' },
                  { id: 'cyber', label: 'Cyber' },
                  { id: 'cyberpunk', label: 'Punk' }
                ].map((t) => (
                  <button
                    key={t.id}
                    className={`btn ${theme === t.id ? 'btn-primary' : ''}`}
                    onClick={() => setTheme(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <TransactionModal
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSave={handleSaveTx}
        editingTx={editingTx}
      />

      <DebtModal
        isOpen={debtModalOpen}
        onClose={() => setDebtModalOpen(false)}
        onSave={handleSaveDebt}
      />

      {recordModal && (
        <div className="modal-backdrop" onClick={() => setRecordModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {recordModal.type === 'lend' ? 'Cho vay thêm: ' : 'Ghi nhận trả nợ: '}
                {recordModal.person}
              </h3>
            </div>
            <form onSubmit={handleAddDebtRecord}>
              <div className="form-group">
                <label>Số tiền (VNĐ)</label>
                <input
                  type="number"
                  className="input"
                  value={recordAmount}
                  onChange={(e) => setRecordAmount(e.target.value)}
                  required
                  min="1"
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Ghi chú</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Không bắt buộc..."
                  value={recordNote}
                  onChange={(e) => setRecordNote(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setRecordModal(null)}>
                  Hủy
                </button>
                <button type="submit" className="btn btn-primary">
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assetModalOpen && (
        <div className="modal-backdrop" onClick={() => setAssetModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Thêm tài sản mới</h3>
            </div>
            <form onSubmit={handleSaveAsset}>
              <div className="form-group">
                <label>Biểu tượng</label>
                <select className="input" value={assetIcon} onChange={(e) => setAssetIcon(e.target.value)}>
                  <option value="🏍️">🏍️ Xe máy</option>
                  <option value="🚗">🚗 Ô tô</option>
                  <option value="📱">📱 Điện thoại</option>
                  <option value="💻">💻 Laptop</option>
                  <option value="🏠">🏠 Nhà đất</option>
                  <option value="🪙">🪙 Vàng / Đầu tư</option>
                </select>
              </div>
              <div className="form-group">
                <label>Tên tài sản</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ví dụ: iPhone 15 Pro Max"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Giá trị ước tính / Giá mua (VNĐ)</label>
                <input
                  type="number"
                  className="input"
                  value={assetPrice}
                  onChange={(e) => setAssetPrice(e.target.value)}
                  required
                  min="0"
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setAssetModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn btn-primary">
                  Lưu tài sản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
