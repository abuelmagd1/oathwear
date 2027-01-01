
 صفحة Marketing (جديدة):
 - src/pages/admin/AdminMarketing.jsx, src/layouts/AdminLayout.jsx, src/App.jsx (المسار /admin/marketing)
 - src/lib/funnel.js, src/lib/internalTraffic.js, src/lib/pixel.js
 - supabase/oathwear-marketing-setup.sql  (شغّله قبل فتح الصفحة)
 إصلاحات:
 - src/lib/statsUtils.js + AdminStatistics.jsx + AdminOrders.jsx: العملاء بقوا بيتعدّوا بالتليفون (الإيميل اتشال)، ونصوص كانت ظاهرة ؟؟ اتصلّحت

 تحسينات v7:
 - src/lib/phone.js (جديد): تنظيف التليفون (أرقام عربية، مسافات وشرط، +20 ← 0) ورسالة واضحة لو رقم الموبايل المصري ناقص أو زايد
 - src/pages/Checkout.jsx, src/pages/TrackOrder.jsx: استخدام التنظيف + بحث بالشكلين (الجديد والقديم) + رسالة مختلفة لو المشكلة في النت
 - src/pages/admin/AdminMarketing.jsx: قسم Tracking settings (إيقاف البيكسل / توقيت Purchase من غير رفع) + فترات "هذا الشهر" و"مخصّص"
 - src/lib/pixel.js, src/hooks/usePixelPageView.js: الإعدادات بتتقرا من site_settings (صف marketing)، وPageView ما بيتكررش ومش بيتعطّل لو الـ auth اتأخر
