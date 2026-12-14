import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { getCategoryInfo, formatVND } from '../constants/categories';

export default function ChartsDashboard({ transactions, isBalanceHidden }) {
  const dailyData = useMemo(() => {
    const map = {};
    transactions.forEach((tx) => {
      const day = tx.date ? tx.date.slice(8, 10) : '??';
      if (!map[day]) map[day] = { day: `Ngày ${day}`, income: 0, expense: 0 };
      if (tx.type === 'income') map[day].income += Number(tx.amount) || 0;
      else map[day].expense += Number(tx.amount) || 0;
    });
    return Object.values(map).sort((a, b) => a.day.localeCompare(b.day));
  }, [transactions]);

  const expensePieData = useMemo(() => {
    const map = {};
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const cat = getCategoryInfo('expense', t.category);
        if (!map[cat.id]) map[cat.id] = { name: `${cat.icon} ${cat.name}`, value: 0, color: cat.color };
        map[cat.id].value += Number(t.amount) || 0;
      });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }, [transactions]);

  const formatTooltip = (value) => (isBalanceHidden ? '••••••••' : formatVND(value));

  return (
    <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', marginBottom: '20px' }}>
      <section className="card">
        <h3 style={{ marginBottom: '14px' }}>Biểu đồ Thu / Chi theo ngày</h3>
        {dailyData.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>Chưa có dữ liệu để vẽ biểu đồ.</p>
        ) : (
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${v / 1000}k`)} />
                <Tooltip formatter={formatTooltip} contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px' }} />
                <Legend />
                <Bar dataKey="income" name="Thu nhập" fill="var(--income)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name="Chi tiêu" fill="var(--expense)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="card">
        <h3 style={{ marginBottom: '14px' }}>Biểu đồ tròn Chi tiêu</h3>
        {expensePieData.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>Chưa có dữ liệu chi tiêu.</p>
        ) : (
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={expensePieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={3}
                >
                  {expensePieData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={formatTooltip} contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px' }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
