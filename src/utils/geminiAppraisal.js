export async function fetchRealtimeMarketReference(text) {
  const query = (text || '').toLowerCase();
  const contextLines = [];

  try {
    if (/vàng|gold|9999|sjc|pnj|doji|chỉ|lượng|cây/i.test(query)) {
      const resGold = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json');
      if (resGold.ok) {
        const dGold = await resGold.json();
        const xauVnd = dGold?.xau?.vnd;
        if (xauVnd && !isNaN(xauVnd)) {
          const spotChi = Math.round((xauVnd / 31.1034768) * 3.75);
          const vnEstimatedChi = Math.round(spotChi * 1.18);
          const vnEstimatedLuong = vnEstimatedChi * 10;
          contextLines.push(
            `- Giá vàng giao ngay quy đổi sàn thị trường hôm nay: khoảng ${vnEstimatedChi.toLocaleString('vi-VN')} VNĐ/chỉ (~${vnEstimatedLuong.toLocaleString('vi-VN')} VNĐ/lượng). Nếu người dùng không nói rõ khối lượng, hãy ước tính theo 1 chỉ.`
          );
        }
      }
    }

    const cryptoMap = [
      { key: 'btc', pattern: /btc|bitcoin/i, name: 'Bitcoin (BTC)' },
      { key: 'eth', pattern: /eth|ethereum/i, name: 'Ethereum (ETH)' },
      { key: 'sol', pattern: /sol|solana/i, name: 'Solana (SOL)' },
      { key: 'usdt', pattern: /usdt|tether/i, name: 'Tether (USDT)' },
      { key: 'bnb', pattern: /bnb|binance/i, name: 'Binance Coin (BNB)' }
    ];

    for (const c of cryptoMap) {
      if (c.pattern.test(query)) {
        const res = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${c.key}.json`);
        if (res.ok) {
          const d = await res.json();
          const rate = d?.[c.key]?.vnd;
          if (rate && !isNaN(rate)) {
            contextLines.push(`- Tỷ giá ${c.name} thị trường hôm nay: 1 ${c.key.toUpperCase()} = ${Math.round(rate).toLocaleString('vi-VN')} VNĐ.`);
          }
        }
      }
    }

    const fiatMap = [
      { key: 'usd', pattern: /usd|đô|dollar|\$/i, name: 'Đô la Mỹ (USD)' },
      { key: 'eur', pattern: /eur|euro|ơ-rô|€/i, name: 'Euro (EUR)' },
      { key: 'jpy', pattern: /jpy|yên|yen|man|sen|¥/i, name: 'Yên Nhật (JPY)' },
      { key: 'gbp', pattern: /gbp|bảng anh|£/i, name: 'Bảng Anh (GBP)' },
      { key: 'aud', pattern: /aud|đô úc/i, name: 'Đô la Úc (AUD)' },
      { key: 'cad', pattern: /cad|đô can/i, name: 'Đô la Canada (CAD)' },
      { key: 'sgd', pattern: /sgd|đô sing/i, name: 'Đô Singapore (SGD)' },
      { key: 'cny', pattern: /cny|tệ|nhân dân tệ/i, name: 'Nhân dân tệ (CNY)' },
      { key: 'krw', pattern: /krw|won|won hàn/i, name: 'Won Hàn Quốc (KRW)' },
      { key: 'thb', pattern: /thb|baht|bạt thái/i, name: 'Baht Thái (THB)' }
    ];

    for (const f of fiatMap) {
      if (f.pattern.test(query)) {
        const res = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${f.key}.json`);
        if (res.ok) {
          const d = await res.json();
          const rate = d?.[f.key]?.vnd;
          if (rate && !isNaN(rate)) {
            contextLines.push(`- Tỷ giá ${f.name} liên ngân hàng hôm nay: 1 ${f.key.toUpperCase()} = ${Math.round(rate).toLocaleString('vi-VN')} VNĐ.`);
          }
        }
      }
    }
  } catch (e) {
    console.warn('Lỗi cập nhật dữ liệu sàn thị trường realtime:', e.message);
  }

  if (contextLines.length === 0) return '';
  return `\n[DỮ LIỆU SÀN THỊ TRƯỜNG THỰC TẾ HÔM NAY]:\n${contextLines.join('\n')}\n(HÃY DÙNG DỮ LIỆU TỶ GIÁ THỰC TẾ NÀY ĐỂ QUY ĐỔI CHUẨN XÁC THEO SỐ LƯỢNG ĐƯỢC CUNG CẤP)`;
}

export async function callGeminiAppraisal(assetName, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
  const realtimeNow = new Date().toLocaleString('vi-VN');
  const marketContext = await fetchRealtimeMarketReference(assetName);

  const prompt = `Thời điểm thực tế hiện tại: ${realtimeNow}.
Bạn là chuyên gia thẩm định giá tài sản và đồ cũ tại thị trường Việt Nam (tính đến thời điểm ${realtimeNow}).
Hãy tra cứu (hoặc thẩm định) giá thị trường thực tế mới nhất tại Việt Nam cho: "${assetName}".${marketContext}

Quy tắc thẩm định bắt buộc:
- Nếu là Vàng, Ngoại tệ, Crypto: HÃY DÙNG DỮ LIỆU TỶ GIÁ THỊ TRƯỜNG THỰC TẾ Ở TRÊN để tính toán và quy đổi chính xác theo số lượng món đồ/tiền tệ.
- Nếu là xe máy, điện thoại, máy tính, đồ cũ: tra cứu/ước tính giá bán lại tham khảo hiện nay tại Việt Nam theo độ hao mòn và thị trường đồ cũ.
- Chỉ trả về duy nhất 1 JSON object hợp lệ:
{"price": 13000000, "note": "Ước tính theo thời giá hôm nay"}
Trong đó "price" là số nguyên VNĐ, "note" ngắn gọn dưới 35 từ.`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }]
    })
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error?.message || `Lỗi HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) throw new Error('AI không trả về kết quả');

  let parsed;
  try {
    parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Không phân tích được kết quả JSON từ AI');
    parsed = JSON.parse(match[0]);
  }

  return {
    price: Math.round(Number(parsed.price) || 0),
    note: String(parsed.note || 'Định giá bởi Gemini AI').trim()
  };
}
