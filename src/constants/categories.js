export const CATEGORIES = {
  expense: [
    { id: 'an-uong', name: 'Ăn uống', icon: '🍜', color: '#f59e0b' },
    { id: 'ca-phe', name: 'Cà phê & nước', icon: '☕', color: '#8b5cf6' },
    { id: 'di-cho', name: 'Đi chợ & đồ ăn', icon: '🛒', color: '#10b981' },
    { id: 'xang-xe', name: 'Xăng & đi lại', icon: '🛵', color: '#3b82f6' },
    { id: 'mua-sam', name: 'Mua sắm', icon: '🛍️', color: '#ec4899' },
    { id: 'nha-tro', name: 'Tiền trọ / Nhà', icon: '🏠', color: '#6366f1' },
    { id: 'hoa-don', name: 'Điện / Nước / Net', icon: '⚡', color: '#f97316' },
    { id: 'giai-tri', name: 'Giải trí', icon: '🎬', color: '#a855f7' },
    { id: 'suc-khoe', name: 'Thuốc men', icon: '💊', color: '#ef4444' },
    { id: 'chi-khac', name: 'Chi tiêu khác', icon: '📝', color: '#64748b' }
  ],
  income: [
    { id: 'luong', name: 'Tiền lương', icon: '💵', color: '#10b981' },
    { id: 'thuong', name: 'Thưởng & Tip', icon: '🎁', color: '#f59e0b' },
    { id: 'kinh-doanh', name: 'Bán hàng / KD', icon: '💼', color: '#3b82f6' },
    { id: 'duoc-tang', name: 'Được biếu / Tặng', icon: '🧧', color: '#ec4899' },
    { id: 'lai-dau-tu', name: 'Lãi & Tiết kiệm', icon: '📈', color: '#06b6d4' },
    { id: 'thu-khac', name: 'Thu nhập khác', icon: '✨', color: '#64748b' }
  ]
};

export function getCategoryInfo(type, categoryIdOrName, fallbackIcon) {
  const list = CATEGORIES[type] || CATEGORIES.expense;
  const found = list.find((c) => c.id === categoryIdOrName || c.name === categoryIdOrName);
  if (found) return found;
  if (categoryIdOrName) {
    return {
      id: String(categoryIdOrName),
      name: String(categoryIdOrName),
      icon: fallbackIcon || (type === 'income' ? '💵' : '💸'),
      color: '#64748b'
    };
  }
  return list[list.length - 1];
}

export function formatVND(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('vi-VN').format(Math.round(num)) + ' đ';
}

export function getNowDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
