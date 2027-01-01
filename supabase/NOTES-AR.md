# إعدادات Supabase المطلوبة (بالترتيب)

## 0) هل التعديلات القديمة (Pixel + متابعة الطلب) محتاجة Supabase؟
لا. بتستخدم نفس الدوال الموجودة (`place_order` و`track_order`) بنفس المعاملات، ومفيش جداول أو أعمدة جديدة.

---

## 1) إزالة الإيميل من الـ Checkout
الموقع ما بقاش يطلب إيميل خالص، وبيخزّن `''` (نص فاضي) في `orders.email` لأن العمود `NOT NULL`. دالة `place_order` بتحطه زي ما هو من غير تحقق، فالطلب هيتسجّل عادي.
اللي لازم تتأكد منه: إن مفيش سياسة أمان (RLS) أو trigger بيعتمد على إيميل الطلب — خصوصاً صفحة "My Orders" للعميل المسجّل. شغّل الجزء 1 و2 من `oathwear-supabase.sql` وابعتلي النتيجة لو ظهر فيها `email`.
بعد الرفع جرّب طلب تجريبي، وتأكد إنه بيظهر عندك في الأدمن وفي صفحة التتبع.

---

## 2) (مؤجّل) إرسال Purchase من السيرفر بعد تأكيد الدفع (طلبات e-wallet / InstaPay)
**الوضع الحالي:** الإعداد الافتراضي إن كل الطلبات (كاش وتحويل) بتتحسب Purchase لحظة الطلب، والدالة دي مش مطلوبة دلوقتي. لما تبدأ إعلانات بأعداد طلبات حقيقية وتحب الدقة، نفّذ الخطوات تحت وبعدين غيّر الاختيار من صفحة `/admin/marketing` ← قسم Tracking settings (من غير ما ترفع الموقع تاني).

الكود: `supabase/functions/meta-capi-purchase/index.ts`
المنطق: لما تغيّر حالة طلب من `confirmed` إلى `processing` أو `shipped` أو `delivered` (وطريقة الدفع مش كاش). المطابقة بتتم برقم التليفون بس لأن مفيش إيميل يتبعت `Purchase` لفيسبوك. الطلبات الكاش بتتسجّل من المتصفح لحظة الطلب.
**افتراض مهم:** إنك بتحوّل الطلب لـ `processing` بعد ما تتأكد إن التحويل وصل. لو بتستخدم حالة تانية، عدّل `PAID_STATUSES` في أول الملف.

الخطوات:
1. Meta Events Manager ← اختار البيكسل ← Settings ← Conversions API ← **Generate access token** وانسخ التوكن.
2. من الـ terminal في مجلد المشروع:
```bash
supabase secrets set META_ACCESS_TOKEN="التوكن" WEBHOOK_SECRET="اكتب-نص-عشوائي-طويل"
supabase functions deploy meta-capi-purchase --no-verify-jwt
```
3. في لوحة Supabase اعمل Database Webhook (من Database ← Webhooks أو Integrations، حسب نسخة اللوحة):
   - Table: `orders`  |  Events: **Update** فقط
   - Type: HTTP Request  |  Method: POST
   - URL: `https://<project-ref>.supabase.co/functions/v1/meta-capi-purchase`
   - Header: `x-webhook-secret` = نفس قيمة `WEBHOOK_SECRET`
4. اختبار: في Events Manager ← Test events انسخ الكود (TEST12345 مثلاً) وشغّل
   `supabase secrets set META_TEST_EVENT_CODE=TEST12345`
   ثم اعمل طلب تحويل تجريبي وحوّله لـ processing؛ لازم يظهر Purchase في تاب Test events. بعد النجاح شيل الكود:
   `supabase secrets unset META_TEST_EVENT_CODE`

**قبل ما تكمّل الخطوة دي ما ترفعش الموقع بالإعداد الافتراضي**، لأن طلبات التحويل مش هتتحسب Purchase خالص لحد ما الدالة تشتغل. لو عايز ترفع الأول: في `src/lib/pixel.js` خلّي `PURCHASE_AFTER_PAYMENT_CONFIRMED = false` (كل الطلبات تتحسب لحظة الطلب)، وارجعها `true` بعد تشغيل الدالة.

---

## 3) (اختياري) إعطاء حسابك صلاحية أدمن
لو حسابك لسه مش أدمن، ده نفس اللي رسالة Access denied في الموقع بتقول عليه:
```sql
update public.profiles
set is_admin = true
where id = (select id from auth.users where email = 'mahmoudneam40@gmail.com');
```


---

## 4) صفحة Marketing في الأدمن (جديدة)
1. شغّل `oathwear-marketing-setup.sql` في SQL Editor مرة واحدة (بينشئ جدول `funnel_events` ودالة `funnel_summary`).
2. افتح `/admin/marketing` من القائمة الجانبية.
قبل تشغيل الـ SQL الصفحة بتشتغل (الزوار والطلبات والإيرادات) لكن خطوات "شاف منتج / أضاف للسلة / بدأ الدفع" هتفضل فاضية ومعاها تنبيه.
