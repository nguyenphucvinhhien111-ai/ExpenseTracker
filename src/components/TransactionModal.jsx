import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { CATEGORIES, getNowDateString } from '../constants/categories';

export default function TransactionModal({ isOpen, onClose, onSave, editingTx }) {
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('an-uong');
  const [date, setDate] = useState(getNowDateString());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (editingTx) {
      setType(editingTx.type || 'expense');
      setAmount(String(editingTx.amount || ''));
      setCategory(editingTx.category || (editingTx.type === 'income' ? 'luong' : 'an-uong'));
      setDate(editingTx.date || getNowDateString());
      setNote(editingTx.note || '');
    } else {
      setType('expense');
      setAmount('');
      setCategory('an-uong');
      setDate(getNowDateString());
      setNote('');
    }
  }, [editingTx, isOpen]);

  if (!isOpen) return null;

  const handleTypeChange = (newType) => {
    setType(newType);
    const defaultCat = CATEGORIES[newType][0].id;
    setCategory(defaultCat);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const numericAmount = Number(String(amount).replace(/[^\d]/g, ''));
    if (!numericAmount || numericAmount <= 0) return;

    onSave({
      id: editingTx?.id || `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      amount: numericAmount,
      category,
      date,
      note: note.trim(),
      createdAt: editingTx?.createdAt || Date.now()
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{editingTx ? 'Sửa giao dịch' : 'Thêm giao dịch mới'}</h3>
          <button className="btn" onClick={onClose} style={{ padding: '6px' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="type-switch">
            <button
              type="button"
              className={`btn ${type === 'expense' ? 'btn-danger' : ''}`}
              onClick={() => handleTypeChange('expense')}
            >
              Chi tiêu
            </button>
            <button
              type="button"
              className={`btn ${type === 'income' ? 'btn-primary' : ''}`}
              style={type === 'income' ? { background: 'var(--income)', borderColor: 'var(--income)' } : {}}
              onClick={() => handleTypeChange('income')}
            >
              Thu nhập
            </button>
          </div>

          <div className="form-group">
            <label>Số tiền (VNĐ)</label>
            <input
              type="number"
              className="input"
              placeholder="Ví dụ: 50000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              min="1"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label>Danh mục</label>
            <div className="cat-grid">
              {CATEGORIES[type].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-chip ${category === cat.id ? 'selected' : ''}`}
                  onClick={() => setCategory(cat.id)}
                >
                  <span>{cat.icon}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cat.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label>Ngày</label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Ghi chú</label>
            <input
              type="text"
              className="input"
              placeholder="Nhập ghi chú (không bắt buộc)..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '18px' }}>
            <button type="button" className="btn" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              {editingTx ? 'Cập nhật' : 'Lưu giao dịch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
