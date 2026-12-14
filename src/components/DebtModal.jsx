import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { getNowDateString } from '../constants/categories';

export default function DebtModal({ isOpen, onClose, onSave }) {
  const [type, setType] = useState('lend'); // 'lend' (cho vay) | 'borrow' (đi vay)
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getNowDateString());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setType('lend');
      setPerson('');
      setAmount('');
      setDate(getNowDateString());
      setNote('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!person.trim() || !num || num <= 0) return;

    onSave({
      id: `debt_${Date.now()}`,
      type,
      person: person.trim(),
      amount: num,
      date,
      note: note.trim(),
      settled: false
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Thêm khoản vay / nợ</h3>
          <button className="btn" onClick={onClose} style={{ padding: '6px' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="type-switch">
            <button
              type="button"
              className={`btn ${type === 'lend' ? 'btn-primary' : ''}`}
              onClick={() => setType('lend')}
            >
              Cho vay
            </button>
            <button
              type="button"
              className={`btn ${type === 'borrow' ? 'btn-danger' : ''}`}
              onClick={() => setType('borrow')}
            >
              Đi vay
            </button>
          </div>

          <div className="form-group">
            <label>Tên người liên quan</label>
            <input
              type="text"
              className="input"
              placeholder="Ví dụ: Anh Nam"
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="form-group">
            <label>Số tiền (VNĐ)</label>
            <input
              type="number"
              className="input"
              placeholder="Ví dụ: 500000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              min="1"
            />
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
              placeholder="Hẹn ngày trả..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '18px' }}>
            <button type="button" className="btn" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              Lưu khoản nợ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
