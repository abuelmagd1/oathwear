-- =====================================================================
-- OATHWEAR — إعداد صفحة Marketing في الأدمن
-- شغّله مرة واحدة في Supabase SQL Editor (ظلّل الكل واضغط Run).
-- بينشئ: جدول funnel_events + سياساته + دالة funnel_summary.
-- مفيش تعديل على أي جدول موجود (orders / products / site_visits).
-- =====================================================================

-- 1) جدول خطوات الشراء (زيارة منتج / إضافة للسلة / بدء الدفع)
--    بيتخزّن فيه معرّف عشوائي للجلسة فقط — مفيش اسم ولا تليفون ولا إيميل.
create table if not exists public.funnel_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  session_id  text not null,
  event       text not null check (event in ('view_content', 'add_to_cart', 'initiate_checkout')),
  product_id  text,
  value       numeric(10,2)
);

create index if not exists funnel_events_created_at_idx on public.funnel_events (created_at);
create index if not exists funnel_events_event_idx      on public.funnel_events (event, created_at);

-- 2) الأمان (RLS): أي زائر يقدر يضيف صف، الأدمن بس هو اللي يقرا أو يمسح
alter table public.funnel_events enable row level security;

drop policy if exists "Anyone can log funnel events" on public.funnel_events;
create policy "Anyone can log funnel events"
  on public.funnel_events for insert
  with check (
    char_length(session_id) <= 64
    and (product_id is null or char_length(product_id) <= 100)
  );

drop policy if exists "Admins can read funnel events" on public.funnel_events;
create policy "Admins can read funnel events"
  on public.funnel_events for select
  using (public.is_admin());

drop policy if exists "Admins can delete funnel events" on public.funnel_events;
create policy "Admins can delete funnel events"
  on public.funnel_events for delete
  using (public.is_admin());

-- 3) دالة التلخيص اللي صفحة Marketing بتناديها (بتعدّ على السيرفر، فمتتأثرش بحد الـ 1000 صف)
create or replace function public.funnel_summary(p_start timestamptz, p_end timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;

  select jsonb_build_object(
    'stages', coalesce((
      select jsonb_object_agg(event, n)
      from (
        select event, count(distinct session_id) as n
        from public.funnel_events
        where created_at >= p_start and created_at < p_end
        group by event
      ) s
    ), '{}'::jsonb),
    'products', coalesce((
      select jsonb_agg(row_to_json(p))
      from (
        select product_id,
               count(distinct session_id) filter (where event = 'view_content') as views,
               count(distinct session_id) filter (where event = 'add_to_cart')  as carts
        from public.funnel_events
        where created_at >= p_start and created_at < p_end
          and product_id is not null
        group by product_id
        order by views desc
        limit 50
      ) p
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$function$;

-- 4) (اختياري) تنظيف الأحداث الأقدم من 6 شهور — شيل -- لتنفيذه عند الحاجة
-- delete from public.funnel_events where created_at < now() - interval '180 days';

-- للتأكد بعد التنفيذ (لازم ترجع صف واحد فيه stages و products):
-- select public.funnel_summary(now() - interval '7 days', now());
