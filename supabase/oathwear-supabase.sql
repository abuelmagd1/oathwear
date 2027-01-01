-- =====================================================================
-- OATHWEAR — Supabase SQL
-- الجزء 1 و 2 للفحص فقط (قراءة بس، مفيش أي تعديل على البيانات).
-- الجزء 3 معمول عليه تعليق؛ شيل علامات -- عشان تنفّذه.
-- =====================================================================
-- ملاحظة: الموقع دلوقتي ما بيجمعش إيميل في الـ Checkout، وبيخزّن '' في
-- orders.email (العمود NOT NULL ودالة place_order ما بتتحقق منه).
-- لازم نتأكد إن مفيش حاجة في قاعدة البيانات بتعتمد على إيميل الطلب.


-- ---------------------------------------------------------------------
-- 1) سياسات الأمان (RLS) على جدول الطلبات
--    السؤال: هل صفحة "My Orders" للعميل المسجّل بتعتمد على user_id ولا على email؟
--    لو أي سياسة (qual) فيها كلمة email ابعتلي النتيجة.
-- ---------------------------------------------------------------------
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'orders';


-- ---------------------------------------------------------------------
-- 2) الـ Triggers والدوال اللي ممكن تقرا email الطلب
-- ---------------------------------------------------------------------
select tgname as trigger_name,
       pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid = 'public.orders'::regclass
  and not tgisinternal;

select p.proname as function_name
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and p.prosrc ilike '%orders%'
  and p.prosrc ilike '%email%';


-- ---------------------------------------------------------------------
-- 3) (اختياري) إعطاء حسابك صلاحية أدمن
--    لو الاستعلام التاني رجّع 0 rows يبقى الإيميل ده مش مسجّل في الموقع:
--    اعمل حساب من صفحة /register الأول وبعدين شغّل الـ update.
-- ---------------------------------------------------------------------
-- update public.profiles
-- set is_admin = true
-- where id = (select id from auth.users where email = 'mahmoudneam40@gmail.com');

-- select p.id, u.email, p.is_admin
-- from public.profiles p
-- join auth.users u on u.id = p.id
-- where u.email = 'mahmoudneam40@gmail.com';
