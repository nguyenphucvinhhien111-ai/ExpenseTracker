export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Chưa cấu hình GEMINI_API_KEY trên Vercel' });
  }

  const { assetName, marketContext = '' } = req.body || {};
  if (!assetName) {
    return res.status(400).json({ error: 'Thiếu tên tài sản' });
  }

  const realtimeNow = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const prompt = `Thời điểm thực tế hiện tại: ${realtimeNow}.
Bạn là chuyên gia thẩm định giá tài sản và đồ cũ tại thị trường Việt Nam (tính đến thời điểm ${realtimeNow}).
Hãy tra cứu (hoặc thẩm định) giá thị trường thực tế mới nhất tại Việt Nam cho: "${assetName}".${marketContext}

Quy tắc thẩm định bắt buộc:
- Nếu là Vàng, Ngoại tệ, Crypto: HÃY DÙNG DỮ LIỆU TỶ GIÁ THỊ TRƯỜNG THỰC TẾ Ở TRÊN để tính toán và quy đổi chính xác theo số lượng món đồ/tiền tệ.
- Nếu là xe máy, điện thoại, máy tính, đồ cũ: tra cứu/ước tính giá bán lại tham khảo hiện nay tại Việt Nam theo độ hao mòn và thị trường đồ cũ.
- Chỉ trả về duy nhất 1 JSON object hợp lệ:
{"price": 13000000, "note": "Ước tính theo thời giá hôm nay"}
Trong đó "price" là số nguyên VNĐ, "note" ngắn gọn dưới 35 từ.`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }]
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: errData.error?.message || `Lỗi HTTP ${response.status}` });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      return res.status(500).json({ error: 'AI không trả về kết quả' });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (!match) {
        return res.status(500).json({ error: 'Không phân tích được kết quả JSON từ AI' });
      }
      parsed = JSON.parse(match[0]);
    }

    return res.status(200).json({
      price: Math.round(Number(parsed.price) || 0),
      note: String(parsed.note || 'Định giá bởi Gemini AI').trim()
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
