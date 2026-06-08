// ============================================================
// SY-MARKET — WEBHOOK для Tilda Store
// Деплоить на Vercel: файл api/webhook.js
// ============================================================

const { createClient } = require('@supabase/supabase-js');

// ← ВСТАВЬ СВОИ КЛЮЧИ (используй service_role key, не anon!)
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

module.exports = async function handler(req, res) {

  // Разрешаем только POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    var data = req.body;

    // Данные которые присылает Tilda Store
    var email = data.Email || data.email || '';
    var name  = data.Name  || data.name  || '';
    var phone = data.Phone || data.phone || '';

    // Парсим товары из заказа Tilda Store
    var items = [];
    if (data.payment && data.payment.products) {
      items = data.payment.products.map(function(p) {
        return {
          name: p.name,
          qty:  p.quantity,
          price: p.price
        };
      });
    }

    // Сумма заказа
    var total = 0;
    if (data.payment && data.payment.amount) {
      total = parseFloat(data.payment.amount);
    }

    // Адрес доставки
    var address = data.Address || data.address || '';

    // Ищем пользователя в Supabase по email
    var userRes = await sb
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();

    var userId = null;
    if (userRes.data) {
      userId = userRes.data.id;
    }

    // Записываем заказ в Supabase
    var orderRes = await sb.from('orders').insert({
      user_id:          userId,      // null если не зарегистрирован
      user_email:       email,
      user_name:        name,
      user_phone:       phone,
      items:            items,
      total_amount:     total,
      delivery_address: address,
      status:           'new'
    });

    if (orderRes.error) {
      console.error('Supabase error:', orderRes.error);
      return res.status(500).json({ error: orderRes.error.message });
    }

    // Если пользователь зарегистрирован — начисляем бонусы (5%)
    if (userId && total > 0) {
      var bonus = Math.floor(total * 0.05);
      await sb.rpc('increment_bonus', {
        user_id_input: userId,
        bonus_input: bonus
      });
    }

    return res.status(200).json({ success: true });

  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: err.message });
  }
};
